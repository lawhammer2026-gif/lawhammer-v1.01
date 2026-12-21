import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import {
  db,
  newId,
  getProfileByUsername,
  getProfileById,
  getRoleByProfileId,
  createSession,
  markSessionMfaVerified,
  revokeSession,
  revokeOtherProfileSessions,
  revokeAllProfileSessions,
  getActiveRecoveryCodeCount,
  revokeAllRecoveryCodes,
  recordAuditLog,
  createNotification,
} from '../db/database';
import {
  hashPassword,
  verifyPassword,
  validateStrongPassword,
  generateTotpSecret,
  encryptSecret,
  decryptSecretWithMeta,
  hasDedicatedMfaEncryptionKey,
  getTotpWindowSteps,
  verifyTotpCodeDetailed,
  normalizeTotpInput,
  buildOtpAuthUri,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyRecoveryCodeHash,
  hashOpaqueToken,
  generateOpaqueToken,
  parseDeviceLabel,
  signSessionToken,
  constantTimeCompare,
} from '../security/crypto';
import { createRateLimiter, requireAuth, sanitizeText } from '../security/middleware';
import { dispatchSecurityAlertEmail } from '../services/emailService';

const router = Router();
const authLimiter = createRateLimiter(15, 15 * 60 * 1000, 'auth');
const mfaLimiter = createRateLimiter(10, 15 * 60 * 1000, 'mfa');
const recoveryLimiter = createRateLimiter(5, 15 * 60 * 1000, 'recovery');

const SUPER_ADMIN_USERNAME = 'abraz_superadmin';
const MAX_MFA_FAILURES = 5;
const MFA_LOCKOUT_MS = 15 * 60 * 1000;
const RECOVERY_TOKEN_TTL_MS = 15 * 60 * 1000;

function hasSuperAdmin(): boolean {
  const row = db
    .prepare(
      `SELECT p.id FROM profiles p
       JOIN user_roles ur ON ur.profile_id = p.id
       WHERE ur.role = 'SUPER_ADMIN' AND p.deleted_at IS NULL LIMIT 1`
    )
    .get();
  return Boolean(row);
}

function storeFreshRecoveryCodes(profileId: string, count = 10): string[] {
  revokeAllRecoveryCodes(profileId);
  const plainCodes = generateRecoveryCodes(count);
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO mfa_recovery_codes (id, profile_id, code_hash, salt, created_at)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const code of plainCodes) {
    const { salt, hash } = hashRecoveryCode(code);
    insert.run(newId(), profileId, hash, salt, now);
  }
  return plainCodes;
}

function consumeMatchingRecoveryCode(profileId: string, candidate: string): boolean {
  const rows = db
    .prepare(
      `SELECT id, code_hash, salt FROM mfa_recovery_codes
       WHERE profile_id = ? AND used_at IS NULL AND revoked_at IS NULL`
    )
    .all(profileId) as Array<{ id: string; code_hash: string; salt: string }>;

  for (const row of rows) {
    if (verifyRecoveryCodeHash(candidate, row.salt, row.code_hash)) {
      const result = db
        .prepare('UPDATE mfa_recovery_codes SET used_at = ? WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL')
        .run(new Date().toISOString(), row.id);
      return Number(result.changes) === 1;
    }
  }
  return false;
}

async function buildMfaEnrollmentPayload(username: string, secret: string) {
  const otpAuthUri = buildOtpAuthUri(username, secret);
  const qrCodeDataUrl = await QRCode.toDataURL(otpAuthUri, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#111318', light: '#FFFFFF' },
  });
  return {
    otpAuthUri,
    qrCodeDataUrl,
    manualEntryKey: secret,
    issuer: 'LAW HAMMER (ABRAZ)',
    account: username,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
  };
}

function recordMfaFailure(profile: any, role: string, ip: string | undefined, reason: string) {
  const attempts = (profile.mfa_failed_attempts || 0) + 1;
  const lockedUntil = attempts >= MAX_MFA_FAILURES ? new Date(Date.now() + MFA_LOCKOUT_MS).toISOString() : null;
  db.prepare(
    'UPDATE profiles SET mfa_failed_attempts = ?, mfa_locked_until = ?, updated_at = ? WHERE id = ?'
  ).run(attempts, lockedUntil, new Date().toISOString(), profile.id);

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: role,
    action: 'MFA_FAILED',
    entityType: 'auth',
    ipAddress: ip,
    outcome: 'denied',
    details: { reason, attempts, locked: Boolean(lockedUntil) },
  });
  return { attempts, locked: Boolean(lockedUntil) };
}

function isRecoverySecretConfigured(): boolean {
  const val = process.env.SUPER_ADMIN_RECOVERY_SECRET?.trim() || '';
  return val.length >= 24;
}

function getValidRecoveryChallenge(rawToken: string) {
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = hashOpaqueToken(rawToken);
  const row = db
    .prepare(
      `SELECT * FROM mfa_recovery_challenges
       WHERE token_hash = ? AND consumed_at IS NULL LIMIT 1`
    )
    .get(tokenHash) as any;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  return row;
}

function verifyCurrentTotpForProfile(profile: any, code: string): { ok: boolean; error?: string; code?: string; matchedStep?: number | null } {
  if (!profile.mfa_enabled || !profile.mfa_secret_encrypted) {
    return { ok: true };
  }
  let decrypted;
  try {
    decrypted = decryptSecretWithMeta(profile.mfa_secret_encrypted);
  } catch {
    return {
      ok: false,
      code: 'MFA_KEY_MISMATCH',
      error: 'تعذر فك تشفير مفتاح المصادقة الحالي بسبب تغيّر مفتاح التشفير في الخادم.',
    };
  }
  const check = verifyTotpCodeDetailed(decrypted.secret, code, {
    lastUsedStep: profile.mfa_last_totp_step,
  });
  if (!check.valid) {
    return {
      ok: false,
      code: check.reason === 'replayed' ? 'MFA_REPLAYED' : 'MFA_INVALID',
      error:
        check.reason === 'replayed'
          ? 'تم استخدام هذا الرمز مسبقاً. انتظر الرمز التالي من التطبيق.'
          : 'رمز التحقق الثنائي (TOTP) غير صحيح.',
    };
  }
  return { ok: true, matchedStep: check.matchedStep };
}

function computeEncryptionHealth(profile: any): 'dedicated_v2' | 'legacy_session_key' | 'missing_or_corrupt' | 'not_configured' {
  if (!profile.mfa_secret_encrypted) return 'not_configured';
  try {
    const res = decryptSecretWithMeta(profile.mfa_secret_encrypted);
    return res.keySource === 'dedicated_v2' ? 'dedicated_v2' : 'legacy_session_key';
  } catch {
    return 'missing_or_corrupt';
  }
}

router.get('/bootstrap-status', (_req, res) => {
  const initialized = hasSuperAdmin();
  res.json({
    needsBootstrap: !initialized,
    requiresBootstrapSecret: Boolean(process.env.ABRAZ_BOOTSTRAP_SECRET?.trim()),
    superAdminUsername: SUPER_ADMIN_USERNAME,
  });
});

const bootstrapSchema = z.object({
  password: z.string().min(10).max(128),
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional().or(z.literal('')),
  bootstrapSecret: z.string().optional(),
});

router.post('/bootstrap-superadmin', authLimiter, async (req, res) => {
  if (hasSuperAdmin()) {
    return res.status(409).json({ error: 'تم إعداد حساب السوبر أدمن مسبقاً ولا يمكن تكرار العملية.' });
  }

  const parsed = bootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'البيانات المدخلة غير صالحة.' });
  }

  const envSecret = process.env.ABRAZ_BOOTSTRAP_SECRET?.trim();
  if (envSecret) {
    const provided = parsed.data.bootstrapSecret?.trim() || '';
    if (!provided || !constantTimeCompare(provided, envSecret)) {
      recordAuditLog({
        actorUsername: SUPER_ADMIN_USERNAME,
        actorRole: 'ANONYMOUS',
        action: 'SUPER_ADMIN_BOOTSTRAP_DENIED',
        entityType: 'profiles',
        ipAddress: req.ip,
        outcome: 'denied',
        details: { reason: 'Invalid bootstrap secret' },
      });
      return res.status(403).json({ error: 'رمز التهيئة الأمني (Bootstrap Secret) غير صحيح.' });
    }
  }

  const pwCheck = validateStrongPassword(parsed.data.password);
  if (!pwCheck.valid) {
    return res.status(400).json({ error: pwCheck.message });
  }

  const now = new Date().toISOString();
  const profileId = newId();
  const totpSecret = generateTotpSecret();
  const encryptedTotp = encryptSecret(totpSecret);
  const passwordHash = hashPassword(parsed.data.password);
  const fullName = sanitizeText(parsed.data.fullName || 'ABRAZ – الأبرز (Super Admin)', 120);
  let recoveryCodes: string[] = [];

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO profiles (id, username, full_name, email, password_hash, must_change_password, mfa_enabled, mfa_type, mfa_secret_encrypted, mfa_key_version, is_active, can_publish_directly, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, 1, 'totp', ?, ?, 1, 1, ?, ?)`
    ).run(
      profileId,
      SUPER_ADMIN_USERNAME,
      fullName,
      parsed.data.email || null,
      passwordHash,
      encryptedTotp,
      hasDedicatedMfaEncryptionKey() ? 'v2' : 'legacy',
      now,
      now
    );

    db.prepare(
      `INSERT INTO user_roles (id, profile_id, role, assigned_by, created_at, updated_at)
       VALUES (?, ?, 'SUPER_ADMIN', ?, ?, ?)`
    ).run(newId(), profileId, profileId, now, now);

    recoveryCodes = storeFreshRecoveryCodes(profileId, 10);
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'تعذر إتمام إعداد حساب السوبر أدمن.' });
  }

  recordAuditLog({
    actorProfileId: profileId,
    actorUsername: SUPER_ADMIN_USERNAME,
    actorRole: 'SUPER_ADMIN',
    action: 'SUPER_ADMIN_BOOTSTRAP',
    entityType: 'profiles',
    entityId: profileId,
    ipAddress: req.ip,
    outcome: 'success',
  });

  const enrollment = await buildMfaEnrollmentPayload(SUPER_ADMIN_USERNAME, totpSecret);

  return res.status(201).json({
    message: 'تم إنشاء حساب السوبر أدمن الحصري (abraz_superadmin) وتفعيل MFA وإنشاء رموز الاسترداد بنجاح.',
    username: SUPER_ADMIN_USERNAME,
    mfaSecret: totpSecret,
    otpAuthUri: enrollment.otpAuthUri,
    qrCodeDataUrl: enrollment.qrCodeDataUrl,
    recoveryCodes,
  });
});

const loginSchema = z.object({
  username: z.string().min(2).max(80),
  password: z.string().min(1).max(128),
});

router.post('/login', authLimiter, (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
  }

  const username = sanitizeText(parsed.data.username, 80).toLowerCase();
  const profile = getProfileByUsername(username);

  if (!profile) {
    recordAuditLog({
      actorUsername: username,
      actorRole: 'UNKNOWN',
      action: 'LOGIN_FAILED',
      entityType: 'auth',
      ipAddress: req.ip,
      outcome: 'denied',
      details: { reason: 'User not found' },
    });
    return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
  }

  if (!profile.is_active) {
    return res.status(403).json({ error: 'هذا الحساب معطل حالياً. يرجى مراجعة الإدارة.' });
  }

  if (profile.locked_until && new Date(profile.locked_until).getTime() > Date.now()) {
    return res.status(423).json({ error: 'تم قفل الحساب مؤقتاً بسبب محاولات دخول متكررة. حاول بعد 15 دقيقة.' });
  }

  if (!profile.password_hash || !verifyPassword(parsed.data.password, profile.password_hash)) {
    const attempts = (profile.failed_login_attempts || 0) + 1;
    const lockedUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    db.prepare('UPDATE profiles SET failed_login_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?').run(
      attempts,
      lockedUntil,
      new Date().toISOString(),
      profile.id
    );
    recordAuditLog({
      actorProfileId: profile.id,
      actorUsername: profile.username,
      actorRole: getRoleByProfileId(profile.id) || 'UNKNOWN',
      action: 'LOGIN_FAILED',
      entityType: 'auth',
      ipAddress: req.ip,
      outcome: 'denied',
      details: { attempts },
    });
    return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
  }

  const role = getRoleByProfileId(profile.id) || 'EDITOR';
  const now = new Date().toISOString();
  const mfaRequired = Boolean(profile.mfa_enabled);

  if (mfaRequired && profile.mfa_locked_until && new Date(profile.mfa_locked_until).getTime() > Date.now()) {
    return res.status(423).json({
      error: 'تم قفل التحقق الثنائي مؤقتاً بسبب محاولات غير صحيحة متكررة. يرجى المحاولة بعد 15 دقيقة أو استخدام وضع الاستعادة.',
      code: 'MFA_LOCKED',
    });
  }

  // Only update last_successful_login_at when authentication is completely satisfied (after MFA if enabled)
  if (mfaRequired) {
    db.prepare(
      'UPDATE profiles SET failed_login_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?'
    ).run(now, profile.id);
  } else {
    db.prepare(
      'UPDATE profiles SET failed_login_attempts = 0, locked_until = NULL, last_login_at = ?, last_successful_login_at = ?, updated_at = ? WHERE id = ?'
    ).run(now, now, now, profile.id);
  }

  const sessionId = newId();
  const expiresAtMs = Date.now() + 8 * 60 * 60 * 1000;
  const userAgent = sanitizeText(req.headers['user-agent'] || '', 250);

  createSession({
    id: sessionId,
    profileId: profile.id,
    ipAddress: req.ip,
    userAgent,
    deviceLabel: parseDeviceLabel(userAgent),
    mfaVerified: !mfaRequired,
    expiresAt: new Date(expiresAtMs).toISOString(),
  });

  const token = signSessionToken({
    jti: sessionId,
    sub: profile.id,
    username: profile.username,
    role,
    mfaVerified: !mfaRequired,
    exp: expiresAtMs,
  });

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: role,
    action: mfaRequired ? 'LOGIN_MFA_CHALLENGE' : 'LOGIN_SUCCESS',
    entityType: 'auth',
    ipAddress: req.ip,
    outcome: 'success',
  });

  return res.json({
    token,
    mfaRequired,
    mfaType: profile.mfa_type || 'totp',
    recoveryAvailable: profile.username === SUPER_ADMIN_USERNAME && role === 'SUPER_ADMIN',
    hasRecoveryCodes: mfaRequired ? getActiveRecoveryCodeCount(profile.id) > 0 : false,
    mustChangePassword: Boolean(profile.must_change_password),
    user: {
      id: profile.id,
      username: profile.username,
      fullName: profile.full_name,
      role,
      canPublishDirectly: Boolean(profile.can_publish_directly),
      mfaEnabled: Boolean(profile.mfa_enabled),
    },
  });
});

router.post('/mfa/verify', mfaLimiter, requireAuth, (req, res) => {
  const code = normalizeTotpInput(sanitizeText(req.body?.code || '', 20));
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile || !profile.mfa_secret_encrypted) {
    return res.status(400).json({ error: 'التحقق الثنائي غير مفعل لهذا الحساب.' });
  }

  if (profile.mfa_locked_until && new Date(profile.mfa_locked_until).getTime() > Date.now()) {
    return res.status(423).json({
      error: 'تم قفل التحقق الثنائي مؤقتاً بسبب محاولات خاطئة متكررة. حاول بعد 15 دقيقة.',
      code: 'MFA_LOCKED',
    });
  }

  let decrypted;
  try {
    decrypted = decryptSecretWithMeta(profile.mfa_secret_encrypted);
  } catch {
    recordAuditLog({
      actorProfileId: profile.id,
      actorUsername: profile.username,
      actorRole: req.authUser!.role,
      action: 'MFA_DECRYPT_KEY_MISMATCH',
      entityType: 'auth',
      ipAddress: req.ip,
      outcome: 'error',
      details: { dedicatedKeySet: hasDedicatedMfaEncryptionKey() },
    });
    return res.status(503).json({
      error:
        'تعذر فك تشفير مفتاح المصادقة الثنائية في الخادم (تغيّر مفتاح التشفير بعد إعادة النشر). يرجى استخدام وضع استعادة SUPER_ADMIN أو ضبط MFA_ENCRYPTION_KEY السابق.',
      code: 'MFA_KEY_MISMATCH',
    });
  }

  const check = verifyTotpCodeDetailed(decrypted.secret, code, {
    lastUsedStep: profile.mfa_last_totp_step,
  });

  if (!check.valid) {
    const failure = recordMfaFailure(profile, req.authUser!.role, req.ip, check.reason);
    if (check.reason === 'replayed') {
      return res.status(401).json({
        error: 'تم استخدام هذا الرمز مسبقاً. انتظر ظهور الرمز التالي (كل 30 ثانية) ثم أعد المحاولة.',
        code: 'MFA_REPLAYED',
        locked: failure.locked,
      });
    }
    if (check.reason === 'invalid_format') {
      return res.status(400).json({
        error: 'يجب إدخال رمز مكون من 6 أرقام فقط.',
        code: 'MFA_INVALID_FORMAT',
      });
    }
    return res.status(401).json({
      error: failure.locked
        ? 'تم قفل التحقق الثنائي لمدة 15 دقيقة بسبب تكرار المحاولات غير الصحيحة.'
        : 'رمز التحقق الثنائي (TOTP) غير صحيح أو منتهي الصلاحية. تحقق من مزامنة وقت الهاتف والخادم.',
      code: failure.locked ? 'MFA_LOCKED' : 'MFA_INVALID',
      locked: failure.locked,
    });
  }

  const now = new Date().toISOString();
  const upgradedCipher = decrypted.needsReencrypt ? encryptSecret(decrypted.secret) : profile.mfa_secret_encrypted;
  const keyVersion = hasDedicatedMfaEncryptionKey() ? 'v2' : 'legacy';

  db.prepare(
    `UPDATE profiles
     SET mfa_secret_encrypted = ?, mfa_key_version = ?, mfa_failed_attempts = 0, mfa_locked_until = NULL,
         mfa_last_success_at = ?, mfa_last_totp_step = ?, last_login_at = ?, last_successful_login_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(upgradedCipher, keyVersion, now, check.matchedStep, now, now, now, profile.id);

  markSessionMfaVerified(req.authUser!.sessionId);
  const expiresAtMs = Date.now() + 8 * 60 * 60 * 1000;
  const fullToken = signSessionToken({
    jti: req.authUser!.sessionId,
    sub: profile.id,
    username: profile.username,
    role: req.authUser!.role,
    mfaVerified: true,
    exp: expiresAtMs,
  });

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: req.authUser!.role,
    action: 'MFA_VERIFIED',
    entityType: 'auth',
    ipAddress: req.ip,
    outcome: 'success',
    details: {
      driftSeconds: check.driftSeconds,
      reencryptedToV2: decrypted.needsReencrypt,
      keySource: decrypted.keySource,
    },
  });

  return res.json({
    token: fullToken,
    mfaVerified: true,
    user: {
      id: profile.id,
      username: profile.username,
      fullName: profile.full_name,
      role: req.authUser!.role,
      canPublishDirectly: Boolean(profile.can_publish_directly),
      mustChangePassword: Boolean(profile.must_change_password),
      mfaEnabled: true,
    },
  });
});

router.post('/mfa/verify-recovery-code', recoveryLimiter, requireAuth, async (req, res) => {
  const rawCode = sanitizeText(req.body?.recoveryCode || '', 32);
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile) return res.status(404).json({ error: 'الحساب غير موجود.' });

  if (profile.mfa_locked_until && new Date(profile.mfa_locked_until).getTime() > Date.now()) {
    return res.status(423).json({ error: 'الحساب مقفل مؤقتاً للتحقق الثنائي. حاول بعد 15 دقيقة.' });
  }

  const ok = consumeMatchingRecoveryCode(profile.id, rawCode);
  if (!ok) {
    recordMfaFailure(profile, req.authUser!.role, req.ip, 'invalid_recovery_code');
    return res.status(401).json({ error: 'رمز الاسترداد غير صحيح أو تم استخدامه مسبقاً.' });
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE profiles SET mfa_failed_attempts = 0, mfa_locked_until = NULL, mfa_last_success_at = ?, last_login_at = ?, last_successful_login_at = ?, updated_at = ? WHERE id = ?`
  ).run(now, now, now, now, profile.id);

  markSessionMfaVerified(req.authUser!.sessionId);
  const expiresAtMs = Date.now() + 8 * 60 * 60 * 1000;
  const fullToken = signSessionToken({
    jti: req.authUser!.sessionId,
    sub: profile.id,
    username: profile.username,
    role: req.authUser!.role,
    mfaVerified: true,
    exp: expiresAtMs,
  });

  const remainingCodes = getActiveRecoveryCodeCount(profile.id);
  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: req.authUser!.role,
    action: 'MFA_RECOVERY_CODE_USED',
    entityType: 'auth',
    ipAddress: req.ip,
    outcome: 'success',
    details: { remainingCodes },
  });

  void dispatchSecurityAlertEmail({
    recipientEmail: profile.email,
    username: profile.username,
    eventTitleAr: 'تم تسجيل الدخول باستخدام رمز استرداد أحادي الاستخدام',
    eventSummaryAr: `تم استخدام أحد رموز الاسترداد لتجاوز تطبيق المصادقة مؤقتاً. الرموز المتبقية: ${remainingCodes}. يُنصح بإعادة تسجيل تطبيق Authenticator فوراً من صفحة الأمان والمصادقة.`,
    ipAddress: req.ip,
    occurredAt: now,
  });

  return res.json({
    token: fullToken,
    mfaVerified: true,
    remainingRecoveryCodes: remainingCodes,
    user: {
      id: profile.id,
      username: profile.username,
      fullName: profile.full_name,
      role: req.authUser!.role,
      canPublishDirectly: Boolean(profile.can_publish_directly),
      mustChangePassword: Boolean(profile.must_change_password),
      mfaEnabled: Boolean(profile.mfa_enabled),
    },
  });
});

// Safe staged MFA setup: never overwrites active secret until verified!
router.post('/mfa/setup', requireAuth, async (req, res) => {
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile) return res.status(404).json({ error: 'الحساب غير موجود.' });

  const secret = generateTotpSecret();
  db.prepare('UPDATE profiles SET mfa_pending_secret_encrypted = ?, updated_at = ? WHERE id = ?').run(
    encryptSecret(secret),
    new Date().toISOString(),
    profile.id
  );

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: req.authUser!.role,
    action: 'MFA_SETUP_STAGED',
    entityType: 'profiles',
    entityId: profile.id,
    ipAddress: req.ip,
    outcome: 'success',
  });

  const enrollment = await buildMfaEnrollmentPayload(profile.username, secret);
  return res.json(enrollment);
});

router.post('/mfa/confirm-setup', mfaLimiter, requireAuth, async (req, res) => {
  const code = normalizeTotpInput(sanitizeText(req.body?.code || '', 20));
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile || !profile.mfa_pending_secret_encrypted) {
    return res.status(400).json({ error: 'لا يوجد إعداد مصادقة ثنائية قيد الانتظار.' });
  }

  let pendingSecret: string;
  try {
    pendingSecret = decryptSecretWithMeta(profile.mfa_pending_secret_encrypted).secret;
  } catch {
    return res.status(500).json({ error: 'تعذر قراءة مفتاح الإعداد المؤقت. أعد بدء التفعيل.' });
  }

  const check = verifyTotpCodeDetailed(pendingSecret, code);
  if (!check.valid) {
    recordMfaFailure(profile, req.authUser!.role, req.ip, 'confirm_setup_invalid');
    return res.status(401).json({ error: 'رمز التحقق غير صحيح. يرجى التأكد من مزامنة وقت الجهاز وإدخال الرمز الجديد.' });
  }

  const now = new Date().toISOString();
  let recoveryCodes: string[] = [];
  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE profiles
       SET mfa_secret_encrypted = ?, mfa_pending_secret_encrypted = NULL, mfa_enabled = 1, mfa_type = 'totp',
           mfa_key_version = ?, mfa_verified_at = ?, mfa_last_success_at = ?, mfa_last_totp_step = ?,
           mfa_failed_attempts = 0, mfa_locked_until = NULL, updated_at = ?
       WHERE id = ?`
    ).run(
      encryptSecret(pendingSecret),
      hasDedicatedMfaEncryptionKey() ? 'v2' : 'legacy',
      now,
      now,
      check.matchedStep,
      now,
      profile.id
    );
    recoveryCodes = storeFreshRecoveryCodes(profile.id, 10);
    revokeOtherProfileSessions(profile.id, req.authUser!.sessionId);
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'تعذر اعتماد عامل المصادقة الجديد.' });
  }

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: req.authUser!.role,
    action: 'MFA_REENROLLED',
    entityType: 'profiles',
    entityId: profile.id,
    ipAddress: req.ip,
    outcome: 'success',
  });

  createNotification({
    recipientProfileId: profile.id,
    title: 'تم إعادة تسجيل المصادقة الثنائية (MFA)',
    message: `تم التحقق من عامل TOTP الجديد وإبطال الجلسات الأخرى وتجديد رموز الاسترداد لحساب ${profile.username}.`,
    category: 'security',
    relatedEntityId: profile.id,
  });

  void dispatchSecurityAlertEmail({
    recipientEmail: profile.email,
    username: profile.username,
    eventTitleAr: 'تم إعادة تسجيل المصادقة الثنائية بنجاح',
    eventSummaryAr: 'تم التحقق من تطبيق المصادقة الجديد وإصدار 10 رموز استرداد جديدة وإبطال الجلسات السابقة الأخرى.',
    ipAddress: req.ip,
    occurredAt: now,
  });

  return res.json({
    ok: true,
    recoveryCodes,
    message: 'تم اعتماد تطبيق المصادقة الجديد بنجاح. احفظ رموز الاسترداد في مكان آمن — لن تُعرض مجدداً.',
  });
});

// =============================================================================
// SUPER_ADMIN SECURE RECOVERY MODE (abraz_superadmin ONLY, never email alone)
// =============================================================================
const recoveryInitiateSchema = z.object({
  username: z.string().min(2).max(80),
  password: z.string().min(1).max(128),
  recoveryCode: z.string().max(40).optional(),
  recoverySecret: z.string().max(256).optional(),
});

router.post('/recovery/initiate', recoveryLimiter, (req, res) => {
  const parsed = recoveryInitiateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'بيانات الاستعادة غير مكتملة.' });
  }

  const username = sanitizeText(parsed.data.username, 80).toLowerCase();
  const profile = getProfileByUsername(username);
  const role = profile ? getRoleByProfileId(profile.id) : null;

  // Strictly block non-SUPER_ADMIN accounts (ADMIN, DIRECTOR, LAWYER, EDITOR, ACCOUNTANT, unknown)
  if (!profile || profile.username !== SUPER_ADMIN_USERNAME || role !== 'SUPER_ADMIN') {
    recordAuditLog({
      actorProfileId: profile?.id ?? null,
      actorUsername: username,
      actorRole: role || 'UNKNOWN',
      action: 'SUPER_ADMIN_RECOVERY_DENIED',
      entityType: 'auth',
      ipAddress: req.ip,
      outcome: 'denied',
      details: { reason: 'Non-SUPER_ADMIN account attempted recovery mode' },
    });
    return res.status(403).json({
      error: 'وضع الاستعادة محصور حصراً بحساب SUPER_ADMIN المعتمد ولا يُتاح لأي حساب آخر.',
    });
  }

  if (!profile.is_active) {
    return res.status(403).json({ error: 'حساب السوبر أدمن غير نشط حالياً.' });
  }

  // Must always prove password knowledge first (never email alone!)
  if (!profile.password_hash || !verifyPassword(parsed.data.password, profile.password_hash)) {
    recordAuditLog({
      actorProfileId: profile.id,
      actorUsername: profile.username,
      actorRole: role,
      action: 'SUPER_ADMIN_RECOVERY_DENIED',
      entityType: 'auth',
      ipAddress: req.ip,
      outcome: 'denied',
      details: { reason: 'Invalid password' },
    });
    return res.status(401).json({ error: 'كلمة المرور غير صحيحة.' });
  }

  const providedCode = sanitizeText(parsed.data.recoveryCode || '', 40);
  const providedSecret = String(parsed.data.recoverySecret || '').trim();

  let verifiedMethod: 'recovery_code' | 'admin_recovery_secret' | null = null;

  if (providedCode) {
    if (consumeMatchingRecoveryCode(profile.id, providedCode)) {
      verifiedMethod = 'recovery_code';
    }
  } else if (providedSecret && isRecoverySecretConfigured()) {
    const expectedSecret = process.env.SUPER_ADMIN_RECOVERY_SECRET!.trim();
    if (constantTimeCompare(providedSecret, expectedSecret)) {
      verifiedMethod = 'admin_recovery_secret';
    }
  }

  if (!verifiedMethod) {
    recordAuditLog({
      actorProfileId: profile.id,
      actorUsername: profile.username,
      actorRole: role,
      action: 'SUPER_ADMIN_RECOVERY_DENIED',
      entityType: 'auth',
      ipAddress: req.ip,
      outcome: 'denied',
      details: {
        reason: 'Missing or invalid independent recovery proof',
        serverRecoverySecretConfigured: isRecoverySecretConfigured(),
      },
    });
    return res.status(403).json({
      error: isRecoverySecretConfigured()
        ? 'يتطلب إثبات ملكية مستقل: أدخل رمز استرداد أحادي الاستخدام صحيح أو رمز SUPER_ADMIN_RECOVERY_SECRET.'
        : 'يتطلب إثبات ملكية مستقل: أدخل رمز استرداد أحادي الاستخدام صحيح. (ملاحظة: يمكن تفعيل SUPER_ADMIN_RECOVERY_SECRET في متغيرات الخادم أو استخدام أداة SSH لاستخراج رموز استرداد جديدة.)',
    });
  }

  // Invalidate any stale unconsumed recovery challenges for this account
  db.prepare(
    'UPDATE mfa_recovery_challenges SET consumed_at = ? WHERE profile_id = ? AND consumed_at IS NULL'
  ).run(new Date().toISOString(), profile.id);

  const rawToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + RECOVERY_TOKEN_TTL_MS).toISOString();
  db.prepare(
    `INSERT INTO mfa_recovery_challenges (id, profile_id, token_hash, method, ip_address, user_agent, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    profile.id,
    hashOpaqueToken(rawToken),
    verifiedMethod,
    req.ip ?? null,
    sanitizeText(req.headers['user-agent'] || '', 250),
    expiresAt,
    new Date().toISOString()
  );

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: role,
    action: 'SUPER_ADMIN_RECOVERY_INITIATED',
    entityType: 'auth',
    ipAddress: req.ip,
    outcome: 'success',
    details: { method: verifiedMethod },
  });

  return res.json({
    recoveryToken: rawToken,
    method: verifiedMethod,
    expiresAt,
    message: 'تم التحقق من ملكية الحساب بنجاح. يمكنك الآن مسح رمز QR الجديد لإعادة تسجيل تطبيق المصادقة.',
  });
});

router.post('/recovery/enroll', recoveryLimiter, async (req, res) => {
  const rawToken = String(req.body?.recoveryToken || '');
  const challenge = getValidRecoveryChallenge(rawToken);
  if (!challenge) {
    return res.status(401).json({ error: 'جلسة الاستعادة غير صالحة أو منتهية الصلاحية.' });
  }

  const profile = getProfileById(challenge.profile_id);
  const role = profile ? getRoleByProfileId(profile.id) : null;
  if (!profile || profile.username !== SUPER_ADMIN_USERNAME || role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'تعذر التحقق من صلاحية الحساب.' });
  }

  const secret = generateTotpSecret();
  db.prepare('UPDATE profiles SET mfa_pending_secret_encrypted = ?, updated_at = ? WHERE id = ?').run(
    encryptSecret(secret),
    new Date().toISOString(),
    profile.id
  );

  const enrollment = await buildMfaEnrollmentPayload(profile.username, secret);

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: role,
    action: 'SUPER_ADMIN_RECOVERY_QR_ISSUED',
    entityType: 'profiles',
    entityId: profile.id,
    ipAddress: req.ip,
    outcome: 'success',
  });

  return res.json({
    ...enrollment,
    expiresAt: challenge.expires_at,
  });
});

router.post('/recovery/complete', recoveryLimiter, async (req, res) => {
  const rawToken = String(req.body?.recoveryToken || '');
  const code = normalizeTotpInput(sanitizeText(req.body?.code || '', 20));
  const challenge = getValidRecoveryChallenge(rawToken);
  if (!challenge) {
    return res.status(401).json({ error: 'جلسة الاستعادة غير صالحة أو منتهية الصلاحية.' });
  }

  const profile = getProfileById(challenge.profile_id);
  const role = profile ? getRoleByProfileId(profile.id) : null;
  if (!profile || profile.username !== SUPER_ADMIN_USERNAME || role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'تعذر التحقق من صلاحية الحساب.' });
  }

  if (!profile.mfa_pending_secret_encrypted) {
    return res.status(400).json({ error: 'لم يتم إنشاء رمز QR جديد بعد. ابدأ خطوة مسح الرمز أولاً.' });
  }

  let pendingSecret: string;
  try {
    pendingSecret = decryptSecretWithMeta(profile.mfa_pending_secret_encrypted).secret;
  } catch {
    return res.status(500).json({ error: 'تعذر قراءة مفتاح المصادقة الجديد المؤقت.' });
  }

  const check = verifyTotpCodeDetailed(pendingSecret, code);
  if (!check.valid) {
    recordAuditLog({
      actorProfileId: profile.id,
      actorUsername: profile.username,
      actorRole: role,
      action: 'SUPER_ADMIN_RECOVERY_CODE_MISMATCH',
      entityType: 'auth',
      ipAddress: req.ip,
      outcome: 'denied',
    });
    return res.status(401).json({
      error: 'الرمز المدخل من التطبيق الجديد غير صحيح. تأكد من مزامنة وقت الهاتف ومسح أحدث رمز QR.',
    });
  }

  const now = new Date().toISOString();
  let newRecoveryCodes: string[] = [];

  db.exec('BEGIN');
  try {
    const consumeRes = db
      .prepare('UPDATE mfa_recovery_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL')
      .run(now, challenge.id);
    if (Number(consumeRes.changes) !== 1) {
      db.exec('ROLLBACK');
      return res.status(409).json({ error: 'تم استخدام جلسة الاستعادة مسبقاً.' });
    }

    db.prepare(
      `UPDATE profiles
       SET mfa_secret_encrypted = ?, mfa_pending_secret_encrypted = NULL, mfa_enabled = 1, mfa_type = 'totp',
           mfa_key_version = ?, mfa_verified_at = ?, mfa_last_success_at = ?, mfa_last_totp_step = ?,
           mfa_failed_attempts = 0, mfa_locked_until = NULL, failed_login_attempts = 0, locked_until = NULL,
           updated_at = ?
       WHERE id = ?`
    ).run(
      encryptSecret(pendingSecret),
      hasDedicatedMfaEncryptionKey() ? 'v2' : 'legacy',
      now,
      now,
      check.matchedStep,
      now,
      profile.id
    );

    // Revoke ALL prior sessions and rotate ALL recovery codes
    revokeAllProfileSessions(profile.id);
    newRecoveryCodes = storeFreshRecoveryCodes(profile.id, 10);

    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'تعذر إتمام إعادة تسجيل المصادقة الثنائية.' });
  }

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: role,
    action: 'SUPER_ADMIN_MFA_REENROLLED',
    entityType: 'profiles',
    entityId: profile.id,
    ipAddress: req.ip,
    outcome: 'success',
    details: { method: challenge.method, sessionsRevoked: true, recoveryCodesRotated: true },
  });

  createNotification({
    recipientProfileId: profile.id,
    title: 'إشعار أمني: تمت استعادة وإعادة تسجيل MFA لحساب SUPER_ADMIN',
    message: `تم التحقق من عامل المصادقة الجديد عبر وضع الاستعادة (${challenge.method})، وتم إبطال جميع الجلسات القديمة وتجديد رموز الاسترداد.`,
    category: 'security',
    relatedEntityId: profile.id,
  });

  void dispatchSecurityAlertEmail({
    recipientEmail: profile.email,
    username: profile.username,
    eventTitleAr: 'تمت إعادة تسجيل المصادقة الثنائية لحساب SUPER_ADMIN',
    eventSummaryAr:
      'تم إتمام وضع الاستعادة الآمن لحساب السوبر أدمن بنجاح، وإبطال جميع الجلسات السابقة، وتوليد 10 رموز استرداد جديدة أحادية الاستخدام.',
    ipAddress: req.ip,
    occurredAt: now,
  });

  return res.json({
    ok: true,
    username: profile.username,
    recoveryCodes: newRecoveryCodes,
    message: 'تمت إعادة تسجيل المصادقة الثنائية بنجاح وإبطال الجلسات القديمة. احفظ رموز الاسترداد الجديدة الآن (تُعرض مرة واحدة فقط).',
  });
});

// =============================================================================
// SECURITY & AUTHENTICATION PANEL (Authenticated Owner — NEVER leaks secrets)
// =============================================================================
router.get('/security/overview', requireAuth, (req, res) => {
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile) return res.status(404).json({ error: 'الحساب غير موجود.' });

  const nowIso = new Date().toISOString();
  const activeSessions = (
    db
      .prepare(
        `SELECT id, ip_address, user_agent, device_label, mfa_verified, last_seen_at, expires_at, created_at
         FROM user_sessions
         WHERE profile_id = ? AND revoked_at IS NULL AND expires_at > ?
         ORDER BY created_at DESC`
      )
      .all(profile.id, nowIso) as any[]
  ).map((s) => ({
    id: s.id,
    ipAddress: s.ip_address,
    deviceLabel: s.device_label || parseDeviceLabel(s.user_agent || ''),
    mfaVerified: Boolean(s.mfa_verified),
    lastSeenAt: s.last_seen_at || s.created_at,
    expiresAt: s.expires_at,
    createdAt: s.created_at,
    isCurrent: s.id === req.authUser!.sessionId,
  }));

  const recentLoginEvents = db
    .prepare(
      `SELECT id, action, outcome, ip_address, details, created_at
       FROM audit_logs
       WHERE (actor_profile_id = ? OR actor_username = ?)
         AND action IN ('LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGIN_MFA_CHALLENGE', 'MFA_VERIFIED', 'MFA_RECOVERY_CODE_USED', 'LOGOUT', 'SESSION_REVOKED', 'OTHER_SESSIONS_REVOKED', 'PASSWORD_CHANGED', 'MFA_REENROLLED', 'SUPER_ADMIN_MFA_REENROLLED', 'RECOVERY_CODES_REGENERATED')
       ORDER BY created_at DESC LIMIT 25`
    )
    .all(profile.id, profile.username) as any[];

  const recentMfaFailures = db
    .prepare(
      `SELECT id, action, ip_address, details, created_at
       FROM audit_logs
       WHERE (actor_profile_id = ? OR actor_username = ?)
         AND action IN ('MFA_FAILED', 'MFA_DECRYPT_KEY_MISMATCH', 'SUPER_ADMIN_RECOVERY_DENIED', 'SUPER_ADMIN_RECOVERY_CODE_MISMATCH')
       ORDER BY created_at DESC LIMIT 20`
    )
    .all(profile.id, profile.username) as any[];

  return res.json({
    account: {
      id: profile.id,
      username: profile.username,
      fullName: profile.full_name,
      email: profile.email || null,
      role: req.authUser!.role,
    },
    mfa: {
      enabled: Boolean(profile.mfa_enabled),
      type: profile.mfa_type || 'totp',
      verifiedAt: profile.mfa_verified_at || null,
      lastSuccessAt: profile.mfa_last_success_at || null,
      lastSuccessfulLoginAt: profile.last_successful_login_at || profile.last_login_at || null,
      recoveryCodesRemaining: getActiveRecoveryCodeCount(profile.id),
      encryptionHealth: computeEncryptionHealth(profile),
      dedicatedKeyConfigured: hasDedicatedMfaEncryptionKey(),
      serverRecoverySecretConfigured: isRecoverySecretConfigured(),
      lockedUntil: profile.mfa_locked_until || null,
    },
    totpConfig: {
      algorithm: 'SHA1',
      digits: 6,
      periodSeconds: 30,
      windowSteps: getTotpWindowSteps(),
      serverTimeUtc: new Date().toISOString(),
    },
    activeSessions,
    recentLoginEvents: recentLoginEvents.map((e) => ({
      id: e.id,
      action: e.action,
      outcome: e.outcome,
      ipAddress: e.ip_address,
      createdAt: e.created_at,
    })),
    recentMfaFailures: recentMfaFailures.map((e) => ({
      id: e.id,
      action: e.action,
      ipAddress: e.ip_address,
      createdAt: e.created_at,
    })),
  });
});

router.delete('/security/sessions/:sessionId', requireAuth, (req, res) => {
  const sessionId = sanitizeText(req.params.sessionId, 80);
  const session = db
    .prepare('SELECT id, profile_id FROM user_sessions WHERE id = ? AND revoked_at IS NULL')
    .get(sessionId) as { id: string; profile_id: string } | undefined;

  if (!session || session.profile_id !== req.authUser!.profileId) {
    return res.status(404).json({ error: 'الجلسة غير موجودة أو تم إنهاؤها مسبقاً.' });
  }

  revokeSession(session.id);
  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'SESSION_REVOKED',
    entityType: 'user_sessions',
    entityId: session.id,
    ipAddress: req.ip,
    outcome: 'success',
  });
  return res.json({ ok: true, revokedCurrent: session.id === req.authUser!.sessionId });
});

router.post('/security/sessions/revoke-others', requireAuth, (req, res) => {
  revokeOtherProfileSessions(req.authUser!.profileId, req.authUser!.sessionId);
  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'OTHER_SESSIONS_REVOKED',
    entityType: 'user_sessions',
    ipAddress: req.ip,
    outcome: 'success',
  });
  return res.json({ ok: true, message: 'تم إنهاء جميع الجلسات الأخرى بنجاح.' });
});

router.post('/security/recovery-codes/regenerate', mfaLimiter, requireAuth, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const totpCode = normalizeTotpInput(sanitizeText(req.body?.totpCode || '', 20));
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile || !profile.password_hash || !verifyPassword(currentPassword, profile.password_hash)) {
    return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
  }

  const mfaCheck = verifyCurrentTotpForProfile(profile, totpCode);
  if (!mfaCheck.ok) {
    recordMfaFailure(profile, req.authUser!.role, req.ip, 'regen_recovery_codes');
    return res.status(401).json({ error: mfaCheck.error, code: mfaCheck.code });
  }

  const now = new Date().toISOString();
  const codes = storeFreshRecoveryCodes(profile.id, 10);
  if (typeof mfaCheck.matchedStep === 'number') {
    db.prepare('UPDATE profiles SET mfa_last_totp_step = ?, updated_at = ? WHERE id = ?').run(
      mfaCheck.matchedStep,
      now,
      profile.id
    );
  }

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: req.authUser!.role,
    action: 'RECOVERY_CODES_REGENERATED',
    entityType: 'mfa_recovery_codes',
    entityId: profile.id,
    ipAddress: req.ip,
    outcome: 'success',
  });

  void dispatchSecurityAlertEmail({
    recipientEmail: profile.email,
    username: profile.username,
    eventTitleAr: 'تم توليد رموز استرداد جديدة',
    eventSummaryAr: 'تم إلغاء رموز الاسترداد السابقة وإصدار 10 رموز جديدة أحادية الاستخدام.',
    ipAddress: req.ip,
    occurredAt: now,
  });

  return res.json({
    ok: true,
    recoveryCodes: codes,
    message: 'تم توليد 10 رموز استرداد جديدة. احفظها في مكان آمن الآن — لن تُعرض مرة أخرى.',
  });
});

router.post('/security/mfa/start-reenroll', mfaLimiter, requireAuth, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const totpCode = normalizeTotpInput(sanitizeText(req.body?.totpCode || '', 20));
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile || !profile.password_hash || !verifyPassword(currentPassword, profile.password_hash)) {
    return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
  }

  // Require current TOTP when existing secret is healthy & decryptable
  const health = computeEncryptionHealth(profile);
  if (profile.mfa_enabled && (health === 'dedicated_v2' || health === 'legacy_session_key')) {
    const mfaCheck = verifyCurrentTotpForProfile(profile, totpCode);
    if (!mfaCheck.ok) {
      recordMfaFailure(profile, req.authUser!.role, req.ip, 'start_reenroll');
      return res.status(401).json({ error: mfaCheck.error, code: mfaCheck.code });
    }
  }

  const secret = generateTotpSecret();
  db.prepare('UPDATE profiles SET mfa_pending_secret_encrypted = ?, updated_at = ? WHERE id = ?').run(
    encryptSecret(secret),
    new Date().toISOString(),
    profile.id
  );

  const enrollment = await buildMfaEnrollmentPayload(profile.username, secret);
  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: req.authUser!.role,
    action: 'MFA_REENROLL_STARTED',
    entityType: 'profiles',
    entityId: profile.id,
    ipAddress: req.ip,
    outcome: 'success',
  });

  return res.json(enrollment);
});

router.post('/change-password', mfaLimiter, requireAuth, (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const totpCode = normalizeTotpInput(sanitizeText(req.body?.totpCode || '', 20));
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile || !profile.password_hash || !verifyPassword(currentPassword, profile.password_hash)) {
    return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
  }

  // If MFA is already verified on this session or user is not forced to change password, verify TOTP when supplied or enabled on full session
  if (!profile.must_change_password && profile.mfa_enabled && totpCode) {
    const mfaCheck = verifyCurrentTotpForProfile(profile, totpCode);
    if (!mfaCheck.ok) {
      return res.status(401).json({ error: mfaCheck.error, code: mfaCheck.code });
    }
  }

  const check = validateStrongPassword(newPassword);
  if (!check.valid) return res.status(400).json({ error: check.message });

  const now = new Date().toISOString();
  db.prepare('UPDATE profiles SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?').run(
    hashPassword(newPassword),
    now,
    profile.id
  );
  revokeOtherProfileSessions(profile.id, req.authUser!.sessionId);

  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: req.authUser!.role,
    action: 'PASSWORD_CHANGED',
    entityType: 'profiles',
    entityId: profile.id,
    ipAddress: req.ip,
    outcome: 'success',
  });

  void dispatchSecurityAlertEmail({
    recipientEmail: profile.email,
    username: profile.username,
    eventTitleAr: 'تم تغيير كلمة مرور الحساب',
    eventSummaryAr: 'تم تحديث كلمة المرور بنجاح وإنهاء الجلسات النشطة الأخرى.',
    ipAddress: req.ip,
    occurredAt: now,
  });

  return res.json({ message: 'تم تحديث كلمة المرور بنجاح وإنهاء الجلسات الأخرى.' });
});

router.get('/me', requireAuth, (req, res) => {
  const teamMember = db
    .prepare(
      'SELECT id, slug, full_name, job_title, photo_url, bio, qualifications, specializations FROM team_members WHERE profile_id = ? AND deleted_at IS NULL'
    )
    .get(req.authUser!.profileId) as any;

  return res.json({
    user: req.authUser,
    teamMember: teamMember
      ? {
          ...teamMember,
          qualifications: JSON.parse(teamMember.qualifications || '[]'),
          specializations: JSON.parse(teamMember.specializations || '[]'),
        }
      : null,
  });
});

router.post('/logout', requireAuth, (req, res) => {
  revokeSession(req.authUser!.sessionId);
  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'LOGOUT',
    entityType: 'auth',
    ipAddress: req.ip,
    outcome: 'success',
  });
  return res.json({ message: 'تم تسجيل الخروج بنجاح.' });
});

router.post('/revoke-all', requireAuth, (req, res) => {
  revokeAllProfileSessions(req.authUser!.profileId);
  recordAuditLog({
    actorProfileId: req.authUser!.profileId,
    actorUsername: req.authUser!.username,
    actorRole: req.authUser!.role,
    action: 'OTHER_SESSIONS_REVOKED',
    entityType: 'user_sessions',
    ipAddress: req.ip,
    outcome: 'success',
    details: { includeCurrent: true },
  });
  return res.json({ message: 'تم إبطال جميع الجلسات النشطة.' });
});

export default router;
