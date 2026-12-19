import { Router } from 'express';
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
  revokeAllProfileSessions,
  recordAuditLog,
} from '../db/database';
import {
  hashPassword,
  verifyPassword,
  validateStrongPassword,
  generateTotpSecret,
  encryptSecret,
  decryptSecret,
  verifyTotpCode,
  buildOtpAuthUri,
  signSessionToken,
  constantTimeCompare,
} from '../security/crypto';
import { createRateLimiter, requireAuth, sanitizeText } from '../security/middleware';

const router = Router();
const authLimiter = createRateLimiter(15, 15 * 60 * 1000, 'auth');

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

router.get('/bootstrap-status', (_req, res) => {
  const initialized = hasSuperAdmin();
  res.json({
    needsBootstrap: !initialized,
    requiresBootstrapSecret: Boolean(process.env.ABRAZ_BOOTSTRAP_SECRET?.trim()),
    superAdminUsername: 'abraz_superadmin',
  });
});

const bootstrapSchema = z.object({
  password: z.string().min(10).max(128),
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional().or(z.literal('')),
  bootstrapSecret: z.string().optional(),
});

router.post('/bootstrap-superadmin', authLimiter, (req, res) => {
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
        actorUsername: 'abraz_superadmin',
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

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO profiles (id, username, full_name, email, password_hash, must_change_password, mfa_enabled, mfa_secret_encrypted, is_active, can_publish_directly, created_at, updated_at)
       VALUES (?, 'abraz_superadmin', ?, ?, ?, 0, 1, ?, 1, 1, ?, ?)`
    ).run(profileId, fullName, parsed.data.email || null, passwordHash, encryptedTotp, now, now);

    db.prepare(
      `INSERT INTO user_roles (id, profile_id, role, assigned_by, created_at, updated_at)
       VALUES (?, ?, 'SUPER_ADMIN', ?, ?, ?)`
    ).run(newId(), profileId, profileId, now, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'تعذر إتمام إعداد حساب السوبر أدمن.' });
  }

  recordAuditLog({
    actorProfileId: profileId,
    actorUsername: 'abraz_superadmin',
    actorRole: 'SUPER_ADMIN',
    action: 'SUPER_ADMIN_BOOTSTRAP',
    entityType: 'profiles',
    entityId: profileId,
    ipAddress: req.ip,
    outcome: 'success',
  });

  return res.status(201).json({
    message: 'تم إنشاء حساب السوبر أدمن الحصري (abraz_superadmin) وتفعيل MFA بنجاح.',
    username: 'abraz_superadmin',
    mfaSecret: totpSecret,
    otpAuthUri: buildOtpAuthUri('abraz_superadmin', totpSecret),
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
  db.prepare(
    'UPDATE profiles SET failed_login_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?'
  ).run(now, now, profile.id);

  const sessionId = newId();
  const expiresAtMs = Date.now() + 8 * 60 * 60 * 1000; // 8 hours
  const mfaRequired = Boolean(profile.mfa_enabled);

  createSession({
    id: sessionId,
    profileId: profile.id,
    ipAddress: req.ip,
    userAgent: sanitizeText(req.headers['user-agent'] || '', 250),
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

router.post('/mfa/verify', authLimiter, requireAuth, (req, res) => {
  const code = sanitizeText(req.body?.code || '', 12);
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile || !profile.mfa_secret_encrypted) {
    return res.status(400).json({ error: 'التحقق الثنائي غير مفعل لهذا الحساب.' });
  }

  let secret: string;
  try {
    secret = decryptSecret(profile.mfa_secret_encrypted);
  } catch {
    return res.status(500).json({ error: 'تعذر التحقق من مفتاح MFA.' });
  }

  if (!verifyTotpCode(secret, code)) {
    recordAuditLog({
      actorProfileId: profile.id,
      actorUsername: profile.username,
      actorRole: req.authUser!.role,
      action: 'MFA_FAILED',
      entityType: 'auth',
      ipAddress: req.ip,
      outcome: 'denied',
    });
    return res.status(401).json({ error: 'رمز التحقق الثنائي (TOTP) غير صحيح أو منتهي الصلاحية.' });
  }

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

router.post('/mfa/setup', requireAuth, (req, res) => {
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile) return res.status(404).json({ error: 'الحساب غير موجود.' });
  const secret = generateTotpSecret();
  db.prepare('UPDATE profiles SET mfa_secret_encrypted = ?, mfa_enabled = 1, updated_at = ? WHERE id = ?').run(
    encryptSecret(secret),
    new Date().toISOString(),
    profile.id
  );
  recordAuditLog({
    actorProfileId: profile.id,
    actorUsername: profile.username,
    actorRole: req.authUser!.role,
    action: 'MFA_CONFIGURED',
    entityType: 'profiles',
    entityId: profile.id,
    ipAddress: req.ip,
    outcome: 'success',
  });
  return res.json({
    mfaSecret: secret,
    otpAuthUri: buildOtpAuthUri(profile.username, secret),
  });
});

router.post('/change-password', requireAuth, (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const profile = getProfileById(req.authUser!.profileId);
  if (!profile || !profile.password_hash || !verifyPassword(currentPassword, profile.password_hash)) {
    return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
  }
  const check = validateStrongPassword(newPassword);
  if (!check.valid) return res.status(400).json({ error: check.message });

  db.prepare('UPDATE profiles SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?').run(
    hashPassword(newPassword),
    new Date().toISOString(),
    profile.id
  );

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

  return res.json({ message: 'تم تحديث كلمة المرور بنجاح.' });
});

router.get('/me', requireAuth, (req, res) => {
  const teamMember = db
    .prepare('SELECT id, slug, full_name, job_title, photo_url, bio, qualifications, specializations FROM team_members WHERE profile_id = ? AND deleted_at IS NULL')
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
  return res.json({ message: 'تم إبطال جميع الجلسات النشطة.' });
});

export default router;
