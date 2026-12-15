import test from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT } from 'jose';

process.env.DATABASE_URL ||= 'mysql://test:test@127.0.0.1:3306/vitalflow_test';
process.env.JWT_SECRET ||= 'test-only-secret-do-not-use-in-production-00000000000000000000';
process.env.GOOGLE_CLIENT_ID ||= 'test-web-client.apps.googleusercontent.com';

const { signAccessToken, signRefreshToken, verifyApplicationToken, verifyGoogleCredential } = await import('../src/auth.js');
const testKey = new TextEncoder().encode(process.env.JWT_SECRET);
const uuid = '6c788747-a0ef-4a6f-a137-f0b8b2c5c313';

function verifierWith(payload, onVerify = () => {}) {
  return { async verifyIdToken(options) { onVerify(options); return { getPayload: () => payload }; } };
}

test('Google ID-token verification uses the configured audience and returns verified identity only', async () => {
  let options;
  const identity = await verifyGoogleCredential('a'.repeat(48), verifierWith({
    sub: 'google-stable-sub', iss: 'https://accounts.google.com', email_verified: true,
    email: 'Vivek@example.com', name: 'Vivek Jagtap', given_name: 'Vivek', family_name: 'Jagtap',
    picture: 'https://lh3.googleusercontent.com/avatar', locale: 'en',
  }, (value) => { options = value; }), 'expected-client-id');
  assert.equal(options.audience, 'expected-client-id');
  assert.deepEqual(identity, {
    sub: 'google-stable-sub', email: 'vivek@example.com', name: 'Vivek Jagtap',
    givenName: 'Vivek', familyName: 'Jagtap', pictureUrl: 'https://lh3.googleusercontent.com/avatar', locale: 'en',
  });
});

test('Google sign-in rejects an unverified email and unsupported issuer', async () => {
  const unverified = verifierWith({ sub: 'sub', iss: 'accounts.google.com', email_verified: false, email: 'user@example.com' });
  await assert.rejects(verifyGoogleCredential('a'.repeat(48), unverified, 'client-id'), { status: 401 });
  const badIssuer = verifierWith({ sub: 'sub', iss: 'attacker.example', email_verified: true, email: 'user@example.com' });
  await assert.rejects(verifyGoogleCredential('a'.repeat(48), badIssuer, 'client-id'), { status: 401 });
});

test('Google sign-in rejects a missing stable subject and malformed credential', async () => {
  await assert.rejects(verifyGoogleCredential('a'.repeat(48), verifierWith({ iss: 'accounts.google.com', email_verified: true, email: 'user@example.com' }), 'client-id'), { status: 401 });
  await assert.rejects(verifyGoogleCredential('short', verifierWith({}), 'client-id'), { status: 400 });
});

test('Google verification failures such as invalid, expired, or wrong-audience tokens are rejected', async () => {
  for (const message of ['Invalid token', 'Token expired', 'Wrong audience']) {
  await assert.rejects(verifyGoogleCredential('a'.repeat(48), { async verifyIdToken() { throw new Error(message); } }, 'client-id'));
  }
});

test('VitalFlow issues access and refresh JWTs with distinct purposes and short-lived access configuration', async () => {
  const access = await signAccessToken('user-id', uuid);
  const refresh = await signRefreshToken('user-id', uuid);
  const rotatedRefresh = await signRefreshToken('user-id', uuid);
  const accessClaims = await verifyApplicationToken(access, 'access');
  const refreshClaims = await verifyApplicationToken(refresh, 'refresh');
  const rotatedClaims = await verifyApplicationToken(rotatedRefresh, 'refresh');
  assert.equal(accessClaims.sub, 'user-id');
  assert.equal(accessClaims.sid, uuid);
  assert.ok(accessClaims.exp - accessClaims.iat <= 15 * 60);
  assert.equal(refreshClaims.token_use, 'refresh');
  assert.equal(rotatedClaims.sid, refreshClaims.sid);
  assert.notEqual(rotatedClaims.jti, refreshClaims.jti);
  await assert.rejects(verifyApplicationToken(refresh, 'access'), /Token type/);
});

test('JWT verification rejects tampering, wrong audience, and expired application tokens', async () => {
  const valid = await signAccessToken('user-id', uuid);
  const [header, payload, signature] = valid.split('.');
  await assert.rejects(verifyApplicationToken(`${header}.${payload}.${signature.slice(0, -1)}x`, 'access'));

  const expired = await new SignJWT({ token_use: 'access', sid: uuid })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('vitalflow-api').setAudience('vitalflow-web')
    .setSubject('user-id').setIssuedAt(Math.floor(Date.now() / 1000) - 600).setExpirationTime(Math.floor(Date.now() / 1000) - 300).sign(testKey);
  await assert.rejects(verifyApplicationToken(expired, 'access'));

  const wrongAudience = await new SignJWT({ token_use: 'access', sid: uuid })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('vitalflow-api').setAudience('another-app')
    .setSubject('user-id').setIssuedAt().setExpirationTime('5m').sign(testKey);
  await assert.rejects(verifyApplicationToken(wrongAudience, 'access'));
});
