import type { NextFunction, Request, Response } from 'express';
import { verifySessionToken } from './crypto';
import { getSessionById, getProfileById, getRoleByProfileId, recordAuditLog } from '../db/database';

export type AppRole = 'SUPER_ADMIN' | 'DIRECTOR' | 'ADMIN' | 'LAWYER' | 'ACCOUNTANT' | 'EDITOR';

export interface AuthenticatedUser {
  sessionId: string;
  profileId: string;
  username: string;
  fullName: string;
  role: AppRole;
  canPublishDirectly: boolean;
  mustChangePassword: boolean;
  mfaEnabled: boolean;
  mfaVerified: boolean;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

// Sliding-window in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(maxRequests: number, windowMs: number, keyPrefix: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: 'تم تجاوز الحد المسموح به للطلبات مؤقتاً. يرجى المحاولة لاحقاً.',
      });
    }

    bucket.count += 1;
    return next();
  };
}

export function sanitizeText(value: unknown, maxLength = 4000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '‹' : '›'))
    .trim()
    .slice(0, maxLength);
}

export function isSafeHttpOrLocalUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة.' });
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'انتهت صلاحية الجلسة أو أنها غير صالحة.' });
  }

  const session = getSessionById(payload.jti);
  if (!session || session.revoked_at || new Date(session.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'تم إبطال الجلسة أو انتهت صلاحيتها.' });
  }

  const profile = getProfileById(payload.sub);
  if (!profile || !profile.is_active || profile.deleted_at) {
    return res.status(401).json({ error: 'الحساب معطل أو غير موجود.' });
  }

  const role = getRoleByProfileId(profile.id) as AppRole | null;
  if (!role) {
    return res.status(403).json({ error: 'لم يتم تعيين صلاحيات صالحة لهذا الحساب.' });
  }

  // Enforce strict SUPER_ADMIN exclusivity: only abraz_superadmin can ever hold SUPER_ADMIN
  if (role === 'SUPER_ADMIN' && profile.username !== 'abraz_superadmin') {
    recordAuditLog({
      actorProfileId: profile.id,
      actorUsername: profile.username,
      actorRole: role,
      action: 'SECURITY_ROLE_ANOMALY',
      entityType: 'user_roles',
      entityId: profile.id,
      ipAddress: req.ip,
      outcome: 'denied',
      details: { reason: 'Non-ABRAZ account attempted SUPER_ADMIN access' },
    });
    return res.status(403).json({ error: 'صلاحيات السوبر أدمن محصورة بحساب ABRAZ فقط.' });
  }

  // If SUPER_ADMIN or MFA-enabled admin has MFA enabled, require MFA verification on session (except during MFA verify/change-password endpoints)
  const isMfaVerifyEndpoint =
    req.originalUrl.startsWith('/api/auth/mfa/verify') ||
    req.originalUrl.startsWith('/api/auth/mfa/verify-recovery-code') ||
    req.originalUrl.startsWith('/api/auth/change-password');
  if ((role === 'SUPER_ADMIN' || role === 'ADMIN') && profile.mfa_enabled && !payload.mfaVerified && !isMfaVerifyEndpoint) {
    return res.status(403).json({ error: 'يتطلب إتمام التحقق الثنائي (MFA).', mfaRequired: true });
  }

  req.authUser = {
    sessionId: session.id,
    profileId: profile.id,
    username: profile.username,
    fullName: profile.full_name,
    role,
    canPublishDirectly: Boolean(profile.can_publish_directly),
    mustChangePassword: Boolean(profile.must_change_password),
    mfaEnabled: Boolean(profile.mfa_enabled),
    mfaVerified: payload.mfaVerified,
  };

  return next();
}

export function requireRoles(...allowedRoles: AppRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'المصادقة مطلوبة.' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      recordAuditLog({
        actorProfileId: req.authUser.profileId,
        actorUsername: req.authUser.username,
        actorRole: req.authUser.role,
        action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
        entityType: 'route',
        entityId: req.originalUrl,
        ipAddress: req.ip,
        outcome: 'denied',
        details: { requiredRoles: allowedRoles },
      });
      return res.status(403).json({ error: 'ليست لديك الصلاحية الكافية لتنفيذ هذا الإجراء.' });
    }
    return next();
  };
}
