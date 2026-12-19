import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  validateStrongPassword,
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  signSessionToken,
  verifySessionToken,
  encryptSecret,
  decryptSecret,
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

test('AES-256-GCM round-trips TOTP secret cleanly', () => {
  const secret = generateTotpSecret();
  const encrypted = encryptSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted), secret);
});

test('TOTP code generation and verification succeed within current window', () => {
  const secret = generateTotpSecret();
  const code = generateTotpCode(secret);
  assert.equal(verifyTotpCode(secret, code), true);
  assert.equal(verifyTotpCode(secret, '000000'), false);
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
