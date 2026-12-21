import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let cachedFallbackSecret: string | null = null;

function getOrCreateLocalInstanceSecret(): string {
  if (cachedFallbackSecret) return cachedFallbackSecret;
  const dataDir = path.resolve(process.cwd(), 'data');
  const keyFile = path.join(dataDir, '.instance-key');
  try {
    if (fs.existsSync(keyFile)) {
      const existing = fs.readFileSync(keyFile, 'utf8').trim();
      if (existing.length >= 32) {
        cachedFallbackSecret = existing;
        return existing;
      }
    }
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(keyFile, generated, { mode: 0o600 });
    cachedFallbackSecret = generated;
    return generated;
  } catch {
    cachedFallbackSecret = crypto.randomBytes(32).toString('hex');
    return cachedFallbackSecret;
  }
}

function getSigningSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : getOrCreateLocalInstanceSecret();
}

function getEncryptionKeyFromSecret(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

export function getTotpWindowSteps(): number {
  const raw = Number(process.env.TOTP_WINDOW_STEPS);
  if (!Number.isFinite(raw)) return 1;
  return Math.max(0, Math.min(2, Math.floor(raw)));
}

export function hasDedicatedMfaEncryptionKey(): boolean {
  return Boolean(process.env.MFA_ENCRYPTION_KEY && process.env.MFA_ENCRYPTION_KEY.trim().length >= 16);
}

function getMfaEncryptionKeyCandidates(): Array<{ source: 'dedicated_v2' | 'previous_mfa_key' | 'session_secret' | 'previous_session_secret' | 'local_instance_key'; key: Buffer }> {
  const candidates: Array<{ source: 'dedicated_v2' | 'previous_mfa_key' | 'session_secret' | 'previous_session_secret' | 'local_instance_key'; key: Buffer }> = [];
  const seen = new Set<string>();

  const push = (
    source: 'dedicated_v2' | 'previous_mfa_key' | 'session_secret' | 'previous_session_secret' | 'local_instance_key',
    secret?: string
  ) => {
    const trimmed = secret?.trim();
    if (!trimmed || trimmed.length < 16) return;
    if (seen.has(trimmed)) return;
    seen.add(trimmed);
    candidates.push({ source, key: getEncryptionKeyFromSecret(trimmed) });
  };

  push('dedicated_v2', process.env.MFA_ENCRYPTION_KEY);
  push('previous_mfa_key', process.env.MFA_PREVIOUS_ENCRYPTION_KEY);
  push('session_secret', process.env.SESSION_SECRET);
  push('previous_session_secret', process.env.PREVIOUS_SESSION_SECRET);
  push('local_instance_key', getOrCreateLocalInstanceSecret());
  return candidates;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, nStr, rStr, pStr, salt, expectedHex] = parts;
  const N = Number(nStr);
  const r = Number(rStr);
  const p = Number(pStr);
  if (!salt || !expectedHex || !Number.isFinite(N)) return false;
  const derived = crypto.scryptSync(password, salt, 64, { N, r, p });
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function validateStrongPassword(password: string): { valid: boolean; message?: string } {
  if (typeof password !== 'string' || password.length < 10) {
    return { valid: false, message: 'يجب أن تتكون كلمة المرور من 10 أحرف على الأقل.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: 'يجب أن تحتوي كلمة المرور على حرف إنجليزي كبير واحد على الأقل.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: 'يجب أن تحتوي كلمة المرور على حرف إنجليزي صغير واحد على الأقل.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: 'يجب أن تحتوي كلمة المرور على رقم واحد على الأقل.' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, message: 'يجب أن تحتوي كلمة المرور على رمز خاص واحد على الأقل (!@#$...).' };
  }
  return { valid: true };
}

// AES-256-GCM encryption for TOTP secrets at rest with dedicated key separation & v2 envelope
export function encryptSecret(plainText: string): string {
  const primary = hasDedicatedMfaEncryptionKey()
    ? getEncryptionKeyFromSecret(process.env.MFA_ENCRYPTION_KEY!.trim())
    : getEncryptionKeyFromSecret(getSigningSecret());
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', primary, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
  return hasDedicatedMfaEncryptionKey() ? `v2:${payload}` : payload;
}

export interface DecryptResult {
  secret: string;
  keySource: 'dedicated_v2' | 'previous_mfa_key' | 'session_secret' | 'previous_session_secret' | 'local_instance_key';
  needsReencrypt: boolean;
}

export function decryptSecretWithMeta(payload: string): DecryptResult {
  const isV2 = payload.startsWith('v2:');
  const raw = isV2 ? payload.slice(3) : payload;
  const [ivHex, tagHex, dataHex] = raw.split('.');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('INVALID_ENCRYPTED_PAYLOAD');
  }
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const data = Buffer.from(dataHex, 'hex');
  const dedicatedActive = hasDedicatedMfaEncryptionKey();

  for (const candidate of getMfaEncryptionKeyCandidates()) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', candidate.key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
      const needsReencrypt = dedicatedActive && (candidate.source !== 'dedicated_v2' || !isV2);
      return { secret: decrypted, keySource: candidate.source, needsReencrypt };
    } catch {
      // Try next configured rotation / legacy key candidate
    }
  }
  throw new Error('MFA_KEY_MISMATCH');
}

export function decryptSecret(payload: string): string {
  return decryptSecretWithMeta(payload).secret;
}

// RFC 4648 Base32 & RFC 6238 TOTP Implementation (no external native deps)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function normalizeTotpInput(token: string): string {
  return String(token || '').replace(/[\s\-_]+/g, '');
}

export function generateTotpCode(base32Secret: string, timestampMs = Date.now(), stepSeconds = 30): string {
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const key = decodeBase32(base32Secret);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(codeInt % 1_000_000).padStart(6, '0');
}

export interface TotpVerificationResult {
  valid: boolean;
  matchedStep: number | null;
  driftSeconds: number | null;
  replayed: boolean;
  reason: 'ok' | 'invalid_format' | 'replayed' | 'mismatch';
}

export function verifyTotpCodeDetailed(
  base32Secret: string,
  token: string,
  options?: { windowSteps?: number; timestampMs?: number; lastUsedStep?: number | null; stepSeconds?: number }
): TotpVerificationResult {
  const normalized = normalizeTotpInput(token);
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, matchedStep: null, driftSeconds: null, replayed: false, reason: 'invalid_format' };
  }

  const stepSeconds = options?.stepSeconds ?? 30;
  const windowSteps = Math.max(0, Math.min(2, options?.windowSteps ?? getTotpWindowSteps()));
  const nowMs = options?.timestampMs ?? Date.now();
  const currentStep = Math.floor(nowMs / 1000 / stepSeconds);
  const lastUsedStep = typeof options?.lastUsedStep === 'number' ? options.lastUsedStep : null;
  const candidateBuf = Buffer.from(normalized);

  for (let w = -windowSteps; w <= windowSteps; w++) {
    const step = currentStep + w;
    const expected = generateTotpCode(base32Secret, step * stepSeconds * 1000, stepSeconds);
    const expectedBuf = Buffer.from(expected);
    if (candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf)) {
      if (lastUsedStep !== null && step <= lastUsedStep) {
        return {
          valid: false,
          matchedStep: step,
          driftSeconds: w * stepSeconds,
          replayed: true,
          reason: 'replayed',
        };
      }
      return {
        valid: true,
        matchedStep: step,
        driftSeconds: w * stepSeconds,
        replayed: false,
        reason: 'ok',
      };
    }
  }

  return { valid: false, matchedStep: null, driftSeconds: null, replayed: false, reason: 'mismatch' };
}

export function verifyTotpCode(base32Secret: string, token: string, windowSteps = getTotpWindowSteps()): boolean {
  return verifyTotpCodeDetailed(base32Secret, token, { windowSteps }).valid;
}

export function buildOtpAuthUri(username: string, base32Secret: string): string {
  const issuer = encodeURIComponent('LAW HAMMER (ABRAZ)');
  const account = encodeURIComponent(username);
  return `otpauth://totp/${issuer}:${account}?secret=${base32Secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

// Single-use MFA Recovery Codes (CSPRNG, scrypt-hashed at rest)
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeRecoveryCode(raw: string): string {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function generateRecoveryCodes(count = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(12);
    let raw = '';
    for (let j = 0; j < 12; j++) {
      raw += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`);
  }
  return codes;
}

export function hashRecoveryCode(code: string): { salt: string; hash: string } {
  const normalized = normalizeRecoveryCode(code);
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(normalized, salt, 32, { N: 16384, r: 8, p: 1 }).toString('hex');
  return { salt, hash };
}

export function verifyRecoveryCodeHash(code: string, salt: string, storedHashHex: string): boolean {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length !== 12 || !salt || !storedHashHex) return false;
  const derived = crypto.scryptSync(normalized, salt, 32, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function parseDeviceLabel(userAgent: string): string {
  const ua = userAgent || '';
  let os = 'Device';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/curl/i.test(ua)) browser = 'CLI';

  return `${browser} · ${os}`;
}

// Signed Session Tokens (HMAC-SHA256)
export interface SessionTokenPayload {
  jti: string;
  sub: string;
  username: string;
  role: string;
  mfaVerified: boolean;
  exp: number;
}

export function signSessionToken(payload: SessionTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Signed short-lived file download tokens
export function signAttachmentToken(attachmentId: string, ttlSeconds = 120): string {
  const exp = Date.now() + ttlSeconds * 1000;
  const data = `${attachmentId}.${exp}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyAttachmentToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [attachmentId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return null;
  const data = `${attachmentId}.${expStr}`;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return attachmentId;
}

export function constantTimeCompare(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, 'utf8');
  const b = Buffer.from(bStr, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
