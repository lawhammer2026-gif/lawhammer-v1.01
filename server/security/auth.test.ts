import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  hashPassword,
  verifyPassword,
  validateStrongPassword,
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  verifyTotpCodeDetailed,
  signSessionToken,
  verifySessionToken,
  encryptSecret,
  decryptSecret,
  decryptSecretWithMeta,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCodeHash,
  normalizeTotpInput,
} from './crypto';

test('scrypt password hashing verifies matching password and rejects wrong one', () => {
  const hash = hashPassword('Abraz@Legal2026!');
  assert.equal(verifyPassword('Abraz@Legal2026!', hash), true);
  assert.equal(verifyPassword('WrongPass123!', hash), false);
});

test('strong password policy enforces complexity rules', () => {
  assert.equal(validateStrongPassword('weak').valid, false);
  assert.equal(validateStrongPassword('lowercaseonly1!').valid, false);
  assert.equal(validateStrongPassword('AbrazLegal2026!').valid, true);
});

test('AES-256-GCM round-trips TOTP secret with dedicated v2 key and legacy fallback', () => {
  const origMfaKey = process.env.MFA_ENCRYPTION_KEY;
  const origPrevKey = process.env.MFA_PREVIOUS_ENCRYPTION_KEY;
  const origSession = process.env.SESSION_SECRET;

  try {
    // Encrypt legacy secret with SESSION_SECRET only
    delete process.env.MFA_ENCRYPTION_KEY;
    delete process.env.MFA_PREVIOUS_ENCRYPTION_KEY;
    process.env.SESSION_SECRET = 'legacy-session-secret-key-2026-test';
    const secret = generateTotpSecret();
    const legacyCipher = encryptSecret(secret);
    assert.equal(legacyCipher.startsWith('v2:'), false);
    assert.equal(decryptSecret(legacyCipher), secret);

    // Upgrade to dedicated MFA_ENCRYPTION_KEY: legacy payload still decrypts and flags needsReencrypt
    process.env.MFA_ENCRYPTION_KEY = 'dedicated-mfa-encryption-key-2026-v2';
    const meta = decryptSecretWithMeta(legacyCipher);
    assert.equal(meta.secret, secret);
    assert.equal(meta.needsReencrypt, true);

    // New ciphertext uses v2: prefix
    const v2Cipher = encryptSecret(secret);
    assert.equal(v2Cipher.startsWith('v2:'), true);
    assert.equal(decryptSecretWithMeta(v2Cipher).needsReencrypt, false);

    // Rotating MFA_ENCRYPTION_KEY with MFA_PREVIOUS_ENCRYPTION_KEY keeps decryption working
    process.env.MFA_PREVIOUS_ENCRYPTION_KEY = 'dedicated-mfa-encryption-key-2026-v2';
    process.env.MFA_ENCRYPTION_KEY = 'rotated-mfa-encryption-key-2027-v3!!';
    assert.equal(decryptSecret(v2Cipher), secret);

    // Losing keys throws MFA_KEY_MISMATCH
    delete process.env.MFA_PREVIOUS_ENCRYPTION_KEY;
    delete process.env.SESSION_SECRET;
    assert.throws(() => decryptSecret(v2Cipher), /MFA_KEY_MISMATCH/);
  } finally {
    if (origMfaKey === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = origMfaKey;
    if (origPrevKey === undefined) delete process.env.MFA_PREVIOUS_ENCRYPTION_KEY;
    else process.env.MFA_PREVIOUS_ENCRYPTION_KEY = origPrevKey;
    if (origSession === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = origSession;
  }
});

test('TOTP RFC 6238 handles paste whitespace, drift window, and blocks replay attacks', () => {
  const secret = generateTotpSecret();
  const baseMs = 1_760_000_000_000;
  const currentStep = Math.floor(baseMs / 1000 / 30);
  const currentCode = generateTotpCode(secret, baseMs);
  const prevCode = generateTotpCode(secret, baseMs - 30_000);
  const driftedCode60s = generateTotpCode(secret, baseMs - 60_000);

  // Paste with spaces & live window check
  assert.equal(normalizeTotpInput(`${currentCode.slice(0, 3)} ${currentCode.slice(3)}`), currentCode);
  const liveCode = generateTotpCode(secret, Date.now());
  assert.equal(verifyTotpCode(secret, liveCode), true);

  // Valid current code
  const ok = verifyTotpCodeDetailed(secret, currentCode, { timestampMs: baseMs, windowSteps: 1 });
  assert.equal(ok.valid, true);
  assert.equal(ok.matchedStep, currentStep);
  assert.equal(ok.driftSeconds, 0);

  // Reject replay of same step
  const replay = verifyTotpCodeDetailed(secret, currentCode, {
    timestampMs: baseMs,
    windowSteps: 1,
    lastUsedStep: currentStep,
  });
  assert.equal(replay.valid, false);
  assert.equal(replay.replayed, true);
  assert.equal(replay.reason, 'replayed');

  // Accept ±30s drift on default window=1, reject -60s unless window=2
  assert.equal(verifyTotpCodeDetailed(secret, prevCode, { timestampMs: baseMs, windowSteps: 1 }).valid, true);
  assert.equal(verifyTotpCodeDetailed(secret, driftedCode60s, { timestampMs: baseMs, windowSteps: 1 }).valid, false);
  assert.equal(verifyTotpCodeDetailed(secret, driftedCode60s, { timestampMs: baseMs, windowSteps: 2 }).valid, true);

  // Reject invalid code
  assert.equal(verifyTotpCodeDetailed(secret, '000000', { timestampMs: baseMs }).valid, false);
});

test('single-use recovery codes are unique, formatted, and scrypt-hashed', () => {
  const codes = generateRecoveryCodes(10);
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  const sample = codes[0];
  assert.match(sample, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const { salt, hash } = hashRecoveryCode(sample);
  assert.notEqual(hash, sample);
  assert.equal(verifyRecoveryCodeHash(sample, salt, hash), true);
  assert.equal(verifyRecoveryCodeHash(sample.toLowerCase().replace(/-/g, ' '), salt, hash), true);
  assert.equal(verifyRecoveryCodeHash('AAAA-BBBB-CCCC', salt, hash), false);
});

test('signed session token validates and rejects tampering', () => {
  const token = signSessionToken({
    jti: 'sess-1',
    sub: 'prof-1',
    username: 'abraz_superadmin',
    role: 'SUPER_ADMIN',
    mfaVerified: true,
    exp: Date.now() + 60_000,
  });
  const verified = verifySessionToken(token);
  assert.equal(verified?.username, 'abraz_superadmin');
  assert.equal(verifySessionToken(token + 'tamper'), null);
});

test('End-to-end auth, recovery mode, RBAC protection, last SUPER_ADMIN trigger, and secret redaction', async () => {
  const origMfaKey = process.env.MFA_ENCRYPTION_KEY;
  const origRecSecret = process.env.SUPER_ADMIN_RECOVERY_SECRET;
  const origSession = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = 'test-e2e-session-secret-key-2026!!';
  process.env.MFA_ENCRYPTION_KEY = 'test-e2e-mfa-encryption-key-2026!!';
  process.env.SUPER_ADMIN_RECOVERY_SECRET = 'test-super-admin-recovery-secret-2026-long!';

  const { db, initDatabase, newId } = await import('../db/database');
  const { default: authRoutes } = await import('../routes/authRoutes');
  initDatabase();

  // Check if real abraz_superadmin already exists — skip mutating live records if so
  const existing = db.prepare("SELECT id FROM profiles WHERE username = 'abraz_superadmin'").get();
  if (existing) {
    return;
  }

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/auth`;

  const createdIds: string[] = [];

  try {
    // 1. Bootstrap abraz_superadmin (returns QR + 10 recovery codes)
    const bootRes = await fetch(`${baseUrl}/bootstrap-superadmin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: 'SuperStrong@2026!',
        email: 'security-test@lawhammer.legal',
      }),
    });
    assert.equal(bootRes.status, 201);
    const boot = await bootRes.json() as any;
    assert.equal(boot.username, 'abraz_superadmin');
    assert.ok(boot.qrCodeDataUrl.startsWith('data:image/png;base64,'));
    assert.equal(boot.recoveryCodes.length, 10);

    const saRow = db.prepare("SELECT id, email FROM profiles WHERE username = 'abraz_superadmin'").get() as any;
    createdIds.push(saRow.id);

    // Confirm recovery codes are NEVER stored in plaintext in DB
    const storedCodes = db.prepare('SELECT code_hash FROM mfa_recovery_codes WHERE profile_id = ?').all(saRow.id) as any[];
    assert.equal(storedCodes.length, 10);
    assert.equal(storedCodes.some((r) => r.code_hash === boot.recoveryCodes[0]), false);

    // 2. Normal login requires MFA
    const loginRes = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'abraz_superadmin', password: 'SuperStrong@2026!' }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json() as any;
    assert.equal(loginData.mfaRequired, true);

    // 3. Reject wrong MFA code
    const badMfa = await fetch(`${baseUrl}/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginData.token}` },
      body: JSON.stringify({ code: '111111' }),
    });
    assert.equal(badMfa.status, 401);

    // 4. Accept valid MFA code & verify replay blocked
    const goodCode = generateTotpCode(boot.mfaSecret);
    const goodMfa = await fetch(`${baseUrl}/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginData.token}` },
      body: JSON.stringify({ code: goodCode }),
    });
    assert.equal(goodMfa.status, 200);
    const fullAuth = await goodMfa.json() as any;
    assert.equal(fullAuth.mfaVerified, true);

    const replayMfa = await fetch(`${baseUrl}/mfa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginData.token}` },
      body: JSON.stringify({ code: goodCode }),
    });
    assert.equal(replayMfa.status, 401);
    assert.equal(((await replayMfa.json()) as any).code, 'MFA_REPLAYED');

    // 5. Security overview NEVER exposes MFA secret, password hash, or recovery hashes
    const secRes = await fetch(`${baseUrl}/security/overview`, {
      headers: { Authorization: `Bearer ${fullAuth.token}` },
    });
    assert.equal(secRes.status, 200);
    const secText = await secRes.text();
    assert.equal(secText.includes(boot.mfaSecret), false);
    assert.equal(secText.includes(boot.recoveryCodes[0]), false);
    assert.equal(secText.includes('password_hash'), false);
    assert.equal(secText.includes('code_hash'), false);

    // 6. Add regular ADMIN/LAWYER user & verify they can log in AND are blocked from Recovery Mode
    const lawyerId = newId();
    const now = new Date().toISOString();
    createdIds.push(lawyerId);
    db.prepare(
      `INSERT INTO profiles (id, username, full_name, password_hash, is_active, mfa_enabled, created_at, updated_at)
       VALUES (?, 'test_lawyer_mfa', 'Test Lawyer', ?, 1, 0, ?, ?)`
    ).run(lawyerId, hashPassword('Lawyer@Strong2026!'), now, now);
    db.prepare(
      `INSERT INTO user_roles (id, profile_id, role, created_at, updated_at)
       VALUES (?, ?, 'LAWYER', ?, ?)`
    ).run(newId(), lawyerId, now, now);

    const lawyerLogin = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'test_lawyer_mfa', password: 'Lawyer@Strong2026!' }),
    });
    assert.equal(lawyerLogin.status, 200);

    const lawyerRecAttempt = await fetch(`${baseUrl}/recovery/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'test_lawyer_mfa',
        password: 'Lawyer@Strong2026!',
        recoverySecret: process.env.SUPER_ADMIN_RECOVERY_SECRET,
      }),
    });
    assert.equal(lawyerRecAttempt.status, 403);

    // 7. SQLite triggers enforce last SUPER_ADMIN protection & exclusivity
    assert.throws(() => {
      db.prepare("UPDATE user_roles SET role = 'ADMIN' WHERE profile_id = ?").run(saRow.id);
    }, /CANNOT_DEMOTE_LAST_SUPER_ADMIN/);
    assert.throws(() => {
      db.prepare("DELETE FROM user_roles WHERE profile_id = ?").run(saRow.id);
    }, /CANNOT_DELETE_LAST_SUPER_ADMIN/);
    assert.throws(() => {
      db.prepare("UPDATE user_roles SET role = 'SUPER_ADMIN' WHERE profile_id = ?").run(lawyerId);
    }, /SUPER_ADMIN_EXCLUSIVE_TO_ABRAZ/);

    // 8. SUPER_ADMIN Recovery Mode via single-use recovery code:
    //    enroll -> verify new code -> old sessions revoked -> ID/email/role preserved -> old recovery code burned
    const recInit = await fetch(`${baseUrl}/recovery/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'abraz_superadmin',
        password: 'SuperStrong@2026!',
        recoveryCode: boot.recoveryCodes[0],
      }),
    });
    assert.equal(recInit.status, 200);
    const { recoveryToken } = await recInit.json() as any;

    const recEnroll = await fetch(`${baseUrl}/recovery/enroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryToken }),
    });
    assert.equal(recEnroll.status, 200);
    const recEnrollData = await recEnroll.json() as any;
    assert.ok(recEnrollData.qrCodeDataUrl.startsWith('data:image/png;base64,'));

    // Reject wrong code during recovery complete
    const badComplete = await fetch(`${baseUrl}/recovery/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryToken, code: '000000' }),
    });
    assert.equal(badComplete.status, 401);

    // Complete with valid new TOTP code
    const newCode = generateTotpCode(recEnrollData.manualEntryKey);
    const goodComplete = await fetch(`${baseUrl}/recovery/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recoveryToken, code: newCode }),
    });
    assert.equal(goodComplete.status, 200);
    const completeData = await goodComplete.json() as any;
    assert.equal(completeData.recoveryCodes.length, 10);

    // Previous session token must now be revoked!
    const oldSessionCheck = await fetch(`${baseUrl}/security/overview`, {
      headers: { Authorization: `Bearer ${fullAuth.token}` },
    });
    assert.equal(oldSessionCheck.status, 401);

    // Account ID, email, and SUPER_ADMIN role preserved unchanged!
    const saAfter = db
      .prepare('SELECT p.id, p.username, p.email, ur.role FROM profiles p JOIN user_roles ur ON ur.profile_id = p.id WHERE p.id = ?')
      .get(saRow.id) as any;
    assert.equal(saAfter.id, saRow.id);
    assert.equal(saAfter.username, 'abraz_superadmin');
    assert.equal(saAfter.email, 'security-test@lawhammer.legal');
    assert.equal(saAfter.role, 'SUPER_ADMIN');
  } finally {
    server.close();
    // Clean up temporary test records safely (disable trigger temporarily inside test cleanup only)
    db.exec('DROP TRIGGER IF EXISTS trg_prevent_delete_last_super_admin;');
    for (const id of createdIds) {
      db.prepare('DELETE FROM mfa_recovery_challenges WHERE profile_id = ?').run(id);
      db.prepare('DELETE FROM mfa_recovery_codes WHERE profile_id = ?').run(id);
      db.prepare('DELETE FROM user_sessions WHERE profile_id = ?').run(id);
      db.prepare('DELETE FROM user_roles WHERE profile_id = ?').run(id);
      db.prepare('DELETE FROM profiles WHERE id = ?').run(id);
    }
    db.prepare("DELETE FROM audit_logs WHERE actor_username IN ('abraz_superadmin', 'test_lawyer_mfa')").run();
    db.prepare("DELETE FROM email_logs WHERE related_entity_id = 'abraz_superadmin'").run();
    db.prepare("DELETE FROM notifications WHERE recipient_profile_id IN (?, ?)").run(createdIds[0] || '', createdIds[1] || '');
    // Re-create trigger cleanly
    initDatabase();

    if (origMfaKey === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = origMfaKey;
    if (origRecSecret === undefined) delete process.env.SUPER_ADMIN_RECOVERY_SECRET;
    else process.env.SUPER_ADMIN_RECOVERY_SECRET = origRecSecret;
    if (origSession === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = origSession;
  }
});
