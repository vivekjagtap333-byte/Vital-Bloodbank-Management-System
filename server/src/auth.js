import { createHash, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { SignJWT, jwtVerify } from 'jose';
import { pool, query } from './db.js';
import { allocateId } from './ids.js';

const LEGACY_WORKSPACE_ID = '00000000-0000-4000-8000-000000000001';
const REFRESH_COOKIE = 'vitalflow_refresh';
const issuer = 'vitalflow-api';
const audience = 'vitalflow-web';
const googleClient = new OAuth2Client();
const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
const refreshDays = Math.min(30, Math.max(1, Number(process.env.JWT_REFRESH_TOKEN_LIFETIME_DAYS || 7)));
const accessMinutes = Math.min(60, Math.max(5, Number(process.env.JWT_ACCESS_TOKEN_LIFETIME_MINUTES || 15)));
const cookieSecure = process.env.NODE_ENV === 'production';
const cookieSameSite = cookieSecure ? 'None' : 'Lax';
const jwtSecretText = process.env.JWT_SECRET || '';
const jwtKey = new TextEncoder().encode(jwtSecretText);

if (Buffer.byteLength(jwtSecretText, 'utf8') < 32) {
  throw new Error('JWT_SECRET must contain at least 32 bytes. Set a random secret in server/.env.');
}

const hash = (value) => createHash('sha256').update(value).digest('hex');
const cookie = (value, maxAge) => `${REFRESH_COOKIE}=${encodeURIComponent(value)}; Path=/api/auth; HttpOnly; SameSite=${cookieSameSite}; Max-Age=${maxAge}${cookieSecure ? '; Secure' : ''}`;
const clearRefreshCookie = (res) => res.append('Set-Cookie', cookie('', 0));

export function readCookie(header = '', name = REFRESH_COOKIE) {
  const item = header.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  if (!item) return '';
  try { return decodeURIComponent(item.slice(name.length + 1)); } catch { return ''; }
}

function expiryDate(days) {
  return new Date(Date.now() + days * 86_400_000);
}

export async function signAccessToken(userId, sessionId) {
  return new SignJWT({ token_use: 'access', sid: sessionId })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(issuer).setAudience(audience).setSubject(userId)
    .setJti(randomUUID()).setIssuedAt().setExpirationTime(`${accessMinutes}m`)
    .sign(jwtKey);
}

export async function signRefreshToken(userId, sessionId) {
  return new SignJWT({ token_use: 'refresh', sid: sessionId })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(issuer).setAudience(audience).setSubject(userId)
    .setJti(randomUUID()).setIssuedAt().setExpirationTime(`${refreshDays}d`)
    .sign(jwtKey);
}

async function verifiedToken(token) {
  return jwtVerify(token, jwtKey, { issuer, audience, algorithms: ['HS256'], clockTolerance: 5 });
}

export async function verifyApplicationToken(token, expectedUse) {
  const { payload } = await verifiedToken(token);
  if (expectedUse && payload.token_use !== expectedUse) throw new Error('Token type is not accepted here.');
  return payload;
}

export async function verifyGoogleCredential(credential, verifier = googleClient, clientId = googleClientId) {
  if (!clientId) {
    const error = new Error('Google sign-in is not configured. Set GOOGLE_CLIENT_ID on the API and VITE_GOOGLE_CLIENT_ID on the frontend.');
    error.status = 503;
    throw error;
  }
  if (typeof credential !== 'string' || credential.length < 40 || credential.length > 10_000) {
    const error = new Error('Google did not return a valid sign-in credential. Try again.');
    error.status = 400;
    throw error;
  }

  const ticket = await verifier.verifyIdToken({ idToken: credential, audience: clientId });
  const payload = ticket.getPayload();
  const validIssuer = payload?.iss === 'accounts.google.com' || payload?.iss === 'https://accounts.google.com';
  if (typeof payload?.sub !== 'string' || !payload.sub || !validIssuer || payload.email_verified !== true || typeof payload.email !== 'string') {
    const error = new Error('Google could not verify this account. Use a Google account with a verified email address.');
    error.status = 401;
    throw error;
  }
  const email = payload.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || payload.sub.length > 255) {
    const error = new Error('Google returned incomplete account details. Try another account.');
    error.status = 401;
    throw error;
  }
  const name = String(payload.name || [payload.given_name, payload.family_name].filter(Boolean).join(' ') || email.split('@')[0]).trim().slice(0, 120);
  let pictureUrl = null;
  try {
    const picture = new URL(payload.picture);
    if (picture.protocol === 'https:' && (picture.hostname === 'googleusercontent.com' || picture.hostname.endsWith('.googleusercontent.com'))) pictureUrl = picture.href.slice(0, 2048);
  } catch { /* A profile photo is optional; ignore malformed URLs. */ }
  return {
    sub: payload.sub,
    email,
    name: name || email.split('@')[0],
    givenName: typeof payload.given_name === 'string' ? payload.given_name.slice(0, 120) : null,
    familyName: typeof payload.family_name === 'string' ? payload.family_name.slice(0, 120) : null,
    pictureUrl,
    locale: typeof payload.locale === 'string' ? payload.locale.slice(0, 35) : null,
  };
}

async function userProfile(userId) {
  const rows = await query(
    `SELECT u.id, u.organization_id AS organizationId, u.name, u.email, u.picture_url AS pictureUrl,
            o.name AS organizationName
     FROM users u JOIN organizations o ON o.id = u.organization_id WHERE u.id = ? LIMIT 1`, [userId],
  );
  return rows[0] || null;
}

export async function createSession(res, userId) {
  const profile = await userProfile(userId);
  if (!profile) throw new Error('User profile was not found after authentication.');
  const sessionId = randomUUID();
  const refreshToken = await signRefreshToken(userId, sessionId);
  await query('INSERT INTO auth_sessions (id, user_id, refresh_token_hash, expires_at) VALUES (?, ?, ?, ?)', [sessionId, userId, hash(refreshToken), expiryDate(refreshDays)]);
  res.append('Set-Cookie', cookie(refreshToken, refreshDays * 86_400));
  return { user: profile, accessToken: await signAccessToken(userId, sessionId) };
}

async function createWorkspaceAccount({ name, email, passwordHash = null, organizationName, google = null }) {
  let organizationId = randomUUID();
  const userId = randomUUID();
  let claimImportedWorkspace = false;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [legacy] = await connection.execute('SELECT id FROM organizations WHERE id = ? FOR UPDATE', [LEGACY_WORKSPACE_ID]);
    if (legacy.length) {
      const [owners] = await connection.execute('SELECT id FROM users WHERE organization_id = ? LIMIT 1', [LEGACY_WORKSPACE_ID]);
      if (!owners.length) {
        organizationId = LEGACY_WORKSPACE_ID;
        claimImportedWorkspace = true;
        await connection.execute('UPDATE organizations SET name = ? WHERE id = ?', [organizationName, organizationId]);
      }
    }
    if (!claimImportedWorkspace) await connection.execute('INSERT INTO organizations (id, name) VALUES (?, ?)', [organizationId, organizationName]);
    await connection.execute(
      `INSERT INTO users (id, organization_id, name, email, password_hash, google_sub, email_verified, picture_url, given_name, family_name, locale)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, organizationId, name, email, passwordHash, google?.sub || null, Boolean(google), google?.pictureUrl || null, google?.givenName || null, google?.familyName || null, google?.locale || null],
    );
    if (!claimImportedWorkspace) {
      await connection.execute('INSERT INTO blood_bank (organization_id, bank_name, city) VALUES (?, ?, ?)', [organizationId, organizationName.slice(0, 100), 'Not set']);
      const hospitalId = await allocateId('hospital', connection);
      await connection.execute('INSERT INTO hospital (hospital_id, organization_id, Address, city) VALUES (?, ?, ?, ?)', [hospitalId, organizationId, `${organizationName.slice(0, 90)} Hospital`, 'Not set']);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
  return userId;
}

export async function register(req, res) {
  const { name, email, password, organizationName } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 120) return res.status(400).json({ message: 'Enter your full name (2–120 characters).' });
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254) return res.status(400).json({ message: 'Enter a valid email address.' });
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) return res.status(400).json({ message: 'Use a password of at least 12 characters and no more than 72 UTF-8 bytes.' });
  if (typeof organizationName !== 'string' || organizationName.trim().length < 2 || organizationName.trim().length > 120) return res.status(400).json({ message: 'Enter your organization name (2–120 characters).' });
  const normalizedEmail = email.trim().toLowerCase();
  if ((await query('SELECT id FROM users WHERE email = ? LIMIT 1', [normalizedEmail])).length) return res.status(409).json({ message: 'An account with that email already exists.' });
  try {
    const userId = await createWorkspaceAccount({ name: name.trim(), email: normalizedEmail, passwordHash: await bcrypt.hash(password, 12), organizationName: organizationName.trim() });
    return res.status(201).json(await createSession(res, userId));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'An account with that email already exists.' });
    throw error;
  }
}

export async function login(req, res) {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || Buffer.byteLength(password, 'utf8') > 72) return res.status(400).json({ message: 'Enter your email and password.' });
  const rows = await query('SELECT id, password_hash FROM users WHERE email = ? LIMIT 1', [email.trim().toLowerCase()]);
  const user = rows[0];
  if (!user?.password_hash || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ message: 'Email or password is incorrect.' });
  return res.json(await createSession(res, user.id));
}

export async function googleLogin(req, res, next) {
  let identity;
  try { identity = await verifyGoogleCredential(req.body?.credential); }
  catch (error) { return res.status(error.status || 401).json({ message: error.status === 503 ? error.message : error.status === 400 ? error.message : 'Google could not verify your sign-in. Please try again.' }); }

  try {
    const byGoogle = await query('SELECT id, email FROM users WHERE google_sub = ? LIMIT 1', [identity.sub]);
    let userId = byGoogle[0]?.id;
    if (userId) {
      await query(
        `UPDATE users SET email = ?, name = ?, email_verified = TRUE, picture_url = ?, given_name = ?, family_name = ?, locale = ? WHERE id = ?`,
        [identity.email, identity.name, identity.pictureUrl, identity.givenName, identity.familyName, identity.locale, userId],
      );
    } else {
      const byEmail = await query('SELECT id, google_sub AS googleSub FROM users WHERE email = ? LIMIT 1', [identity.email]);
      if (byEmail.length) {
        userId = byEmail[0].id;
        if (byEmail[0].googleSub && byEmail[0].googleSub !== identity.sub) {
          return res.status(409).json({ message: 'This email is linked to a different Google account. Sign in with that Google account or contact your workspace administrator.' });
        }
        if (!byEmail[0].googleSub) {
          await query(
            `UPDATE users SET google_sub = ?, email_verified = TRUE, picture_url = ?, given_name = ?, family_name = ?, locale = ? WHERE id = ? AND google_sub IS NULL`,
            [identity.sub, identity.pictureUrl, identity.givenName, identity.familyName, identity.locale, userId],
          );
          const [linkedAccount] = await query('SELECT google_sub AS googleSub FROM users WHERE id = ? LIMIT 1', [userId]);
          if (linkedAccount?.googleSub !== identity.sub) {
            return res.status(409).json({ message: 'This email was linked to a different Google account. Sign in with that Google account or contact your workspace administrator.' });
          }
        }
      } else {
        const requestedOrg = req.body?.organizationName;
        if (requestedOrg !== undefined && (typeof requestedOrg !== 'string' || requestedOrg.trim().length < 2 || requestedOrg.trim().length > 120)) return res.status(400).json({ message: 'Organization name must be between 2 and 120 characters.' });
        const organizationName = (typeof requestedOrg === 'string' && requestedOrg.trim()) || `${identity.name.slice(0, 108)} Workspace`;
        userId = await createWorkspaceAccount({ name: identity.name, email: identity.email, organizationName, google: identity });
      }
    }
    return res.json(await createSession(res, userId));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      const [existing] = await query('SELECT id FROM users WHERE google_sub = ? LIMIT 1', [identity.sub]);
      if (existing) return res.json(await createSession(res, existing.id));
      return res.status(409).json({ message: 'An account with this email already exists. Retry Google sign-in; if the conflict continues, contact your workspace administrator.' });
    }
    return next(error);
  }
}

export async function refreshToken(req, res) {
  const refresh = readCookie(req.headers.cookie);
  if (!refresh) return res.status(401).json({ message: 'Your session has expired. Sign in again to continue.' });
  let claims;
  try {
    ({ payload: claims } = await verifiedToken(refresh));
    if (claims.token_use !== 'refresh' || typeof claims.sid !== 'string' || typeof claims.sub !== 'string') throw new Error('Wrong token type.');
  } catch {
    clearRefreshCookie(res);
    return res.status(401).json({ message: 'Your session has expired. Sign in again to continue.' });
  }

  const rows = await query(
    `SELECT s.refresh_token_hash AS refreshTokenHash, s.expires_at AS expiresAt, s.revoked_at AS revokedAt, u.id
     FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.user_id = ? AND s.refresh_token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP() LIMIT 1`, [claims.sid, claims.sub, hash(refresh)],
  );
  const row = rows[0];
  if (!row) {
    clearRefreshCookie(res);
    return res.status(401).json({ message: 'Your session has expired. Sign in again to continue.' });
  }

  const nextRefresh = await signRefreshToken(row.id, claims.sid);
  const updated = await query(
    `UPDATE auth_sessions SET refresh_token_hash = ?, expires_at = ?
     WHERE id = ? AND refresh_token_hash = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()`,
    [hash(nextRefresh), expiryDate(refreshDays), claims.sid, hash(refresh)],
  );
  if (!updated.affectedRows) {
    clearRefreshCookie(res);
    return res.status(401).json({ message: 'This refresh token was already used. Sign in again to continue.' });
  }
  res.append('Set-Cookie', cookie(nextRefresh, refreshDays * 86_400));
  return res.json({ user: await userProfile(row.id), accessToken: await signAccessToken(row.id, claims.sid) });
}

export async function logout(req, res) {
  const refresh = readCookie(req.headers.cookie);
  if (refresh) {
    try {
      const { payload } = await verifiedToken(refresh);
      if (payload.token_use === 'refresh' && typeof payload.sid === 'string') {
        await query('UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP() WHERE id = ? AND revoked_at IS NULL', [payload.sid]);
      }
    } catch { /* Always clear the browser cookie, even if its token has expired. */ }
  }
  clearRefreshCookie(res);
  res.append('Set-Cookie', 'vitalflow_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  return res.status(204).end();
}

export async function requireUser(req, res, next) {
  const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
  if (!match) return res.status(401).json({ message: 'Please sign in to continue.' });
  let payload;
  try {
    ({ payload } = await verifiedToken(match[1]));
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Sign in again to continue.' });
  }
  if (payload.token_use !== 'access' || typeof payload.sid !== 'string' || typeof payload.sub !== 'string') return res.status(401).json({ message: 'Please sign in to continue.' });
  try {
    const rows = await query(
      `SELECT u.id, u.organization_id AS organizationId, u.name, u.email, u.picture_url AS pictureUrl,
              o.name AS organizationName, s.id AS sessionId
       FROM auth_sessions s JOIN users u ON u.id = s.user_id JOIN organizations o ON o.id = u.organization_id
       WHERE s.id = ? AND s.user_id = ? AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP() LIMIT 1`, [payload.sid, payload.sub],
    );
    if (!rows.length) return res.status(401).json({ message: 'Your session has expired. Sign in again to continue.' });
    req.user = rows[0];
    req.authSessionId = payload.sid;
    return next();
  } catch (error) { return next(error); }
}

export function currentUser(req, res) {
  const { id, name, email, organizationId, organizationName, pictureUrl } = req.user;
  return res.json({ user: { id, name, email, organizationId, organizationName, pictureUrl } });
}

export async function verifyToken(req, res) {
  return res.json({ valid: true, user: { id: req.user.id, email: req.user.email } });
}
