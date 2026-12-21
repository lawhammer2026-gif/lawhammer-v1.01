import 'dotenv/config';
import {
  db,
  initDatabase,
  newId,
  revokeAllRecoveryCodes,
  getActiveRecoveryCodeCount,
  recordAuditLog,
} from '../server/db/database';
import {
  decryptSecretWithMeta,
  generateRecoveryCodes,
  hashRecoveryCode,
  hasDedicatedMfaEncryptionKey,
  getTotpWindowSteps,
} from '../server/security/crypto';

const SUPER_ADMIN_USERNAME = 'abraz_superadmin';

function parseArgs(argv: string[]) {
  return {
    diagnose: argv.includes('--diagnose') || argv.length === 0,
    generateCodes: argv.includes('--generate-recovery-codes'),
    confirmOwner: argv.includes('--confirm-owner'),
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  initDatabase();

  const profile = db
    .prepare(
      `SELECT p.id, p.username, p.email, p.is_active, p.mfa_enabled, p.mfa_type,
              p.mfa_secret_encrypted, p.mfa_key_version, p.mfa_failed_attempts,
              p.mfa_locked_until, p.last_login_at, p.last_successful_login_at,
              p.updated_at, ur.role
       FROM profiles p
       LEFT JOIN user_roles ur ON ur.profile_id = p.id
       WHERE p.username = ? AND p.deleted_at IS NULL
       LIMIT 1`
    )
    .get(SUPER_ADMIN_USERNAME) as any;

  const superAdminCount = (
    db.prepare("SELECT COUNT(*) as c FROM user_roles WHERE role = 'SUPER_ADMIN'").get() as any
  ).c;

  console.log('=== LAW HAMMER — SUPER_ADMIN MFA Safe Diagnostics ===');
  console.log('Server UTC Time      :', new Date().toISOString());
  console.log('TOTP Config          :', `SHA1 / 6 digits / 30s / window=±${getTotpWindowSteps() * 30}s`);
  console.log('MFA_ENCRYPTION_KEY   :', hasDedicatedMfaEncryptionKey() ? 'SET (>=16 chars)' : 'NOT SET (using fallback)');
  console.log('SESSION_SECRET       :', process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16 ? 'SET (>=16 chars)' : 'NOT SET (using data/.instance-key)');
  console.log('RECOVERY_SECRET      :', process.env.SUPER_ADMIN_RECOVERY_SECRET && process.env.SUPER_ADMIN_RECOVERY_SECRET.trim().length >= 24 ? 'SET (>=24 chars)' : 'NOT SET');
  console.log('SUPER_ADMIN Rows     :', superAdminCount);

  if (!profile) {
    console.log('Account Status       : NOT FOUND in this SQLite database (data/lawhammer.db).');
    console.log('Action               : No modifications made.');
    process.exit(0);
  }

  let decryptStatus = 'NO_SECRET_STORED';
  if (profile.mfa_secret_encrypted) {
    try {
      const meta = decryptSecretWithMeta(profile.mfa_secret_encrypted);
      decryptStatus = `OK (keySource=${meta.keySource}, needsReencrypt=${meta.needsReencrypt})`;
    } catch {
      decryptStatus = 'FAILED_KEY_MISMATCH (encryption key changed or .instance-key lost on redeploy)';
    }
  }

  console.log('Account ID           :', profile.id);
  console.log('Username             :', profile.username);
  console.log('Email                :', profile.email || '(not set)');
  console.log('Role                 :', profile.role || '(missing)');
  console.log('Active               :', Boolean(profile.is_active));
  console.log('MFA Enabled          :', Boolean(profile.mfa_enabled));
  console.log('MFA Type / Key Ver   :', `${profile.mfa_type || 'totp'} / ${profile.mfa_key_version || 'legacy'}`);
  console.log('MFA Decrypt Check    :', decryptStatus);
  console.log('MFA Failed Attempts  :', profile.mfa_failed_attempts || 0);
  console.log('MFA Locked Until     :', profile.mfa_locked_until || 'none');
  console.log('Recovery Codes Left  :', getActiveRecoveryCodeCount(profile.id));
  console.log('Last Successful Login:', profile.last_successful_login_at || profile.last_login_at || 'never');

  if (args.generateCodes) {
    if (!args.confirmOwner) {
      console.error('\nREFUSED: Pass --confirm-owner to issue fresh single-use recovery codes.');
      process.exit(1);
    }

    const now = new Date().toISOString();
    revokeAllRecoveryCodes(profile.id);
    const plainCodes = generateRecoveryCodes(10);
    const insert = db.prepare(
      `INSERT INTO mfa_recovery_codes (id, profile_id, code_hash, salt, created_at)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const code of plainCodes) {
      const { salt, hash } = hashRecoveryCode(code);
      insert.run(newId(), profile.id, hash, salt, now);
    }

    recordAuditLog({
      actorProfileId: profile.id,
      actorUsername: profile.username,
      actorRole: profile.role || 'SUPER_ADMIN',
      action: 'CLI_RECOVERY_CODES_ISSUED',
      entityType: 'mfa_recovery_codes',
      entityId: profile.id,
      ipAddress: 'local-ssh-cli',
      outcome: 'success',
    });

    console.log('\n=== NEW SINGLE-USE RECOVERY CODES (DISPLAYED ONCE ONLY) ===');
    console.log('Previous unused recovery codes have been revoked.');
    console.log('Use one of these codes + your password in /team-login -> Recovery Mode to re-enroll Authenticator:');
    for (const code of plainCodes) {
      console.log('  ' + code);
    }
    console.log('===========================================================\n');
  }
}

main();
