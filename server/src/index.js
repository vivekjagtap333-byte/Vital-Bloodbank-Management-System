import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { pool, query } from './db.js';
import { currentUser, googleLogin, login, logout, refreshToken, register, requireUser, verifyToken } from './auth.js';
import { dataRouter } from './resources.js';

const app = express();
const port = Number(process.env.PORT || 8000);
const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
const defaultOrigins = process.env.NODE_ENV === 'production'
  ? ''
  : 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173';
const rawOrigins = [process.env.FRONTEND_ORIGINS, process.env.FRONTEND_URL, defaultOrigins]
  .filter(Boolean)
  .join(',');
const origins = new Set(
  rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => new URL(origin).origin),
);
const isSafeMethod = (method) => ['GET', 'HEAD', 'OPTIONS'].includes(method);

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin(origin, callback) {
    return callback(null, !origin || origins.has(origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
}));
app.use(express.json({ limit: '32kb', type: 'application/json' }));
app.use((req, res, next) => {
  if (!isSafeMethod(req.method)) {
    if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) return res.status(415).json({ message: 'Send mutations as application/json.' });
    if (req.method === 'DELETE' && req.headers['content-length'] && !req.is('application/json')) return res.status(415).json({ message: 'Send request bodies as application/json.' });
    if (!req.headers.origin || !origins.has(req.headers.origin)) return res.status(403).json({ message: 'Request origin is not allowed.' });
  }
  return next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many sign-in attempts. Please wait and try again.' },
});
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many session refresh requests. Please wait and try again.' },
});

function requireHttps(req, res, next) {
  if (process.env.NODE_ENV === 'production' && !req.secure) return res.status(400).json({ message: 'Authentication requires HTTPS.' });
  return next();
}

async function checkDatabaseHealth(_req, res) {
  try {
    await query('SELECT 1');
    return res.json({ status: 'ok', database: 'available' });
  } catch {
    return res.status(503).json({ status: 'unavailable', database: 'unavailable' });
  }
}

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

const api = express.Router();
api.get('/health', checkDatabaseHealth);
api.get('/health/database', checkDatabaseHealth);
api.post('/auth/signup', requireHttps, authLimiter, register);
api.post('/auth/login', requireHttps, authLimiter, login);
api.post('/auth/google', requireHttps, authLimiter, googleLogin);
api.post('/auth/token/refresh', requireHttps, refreshLimiter, refreshToken);
api.post('/auth/token/verify', requireHttps, requireUser, verifyToken);
api.get('/auth/me', requireUser, currentUser);
api.post('/auth/logout', requireHttps, logout);
api.use(requireUser, dataRouter);
app.use('/api', api);

app.use((_req, res) => res.status(404).json({ message: 'API route not found.' }));
app.use((error, _req, res, _next) => {
  if (res.headersSent) return;
  if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Request JSON is invalid.' });
  if (error.code === 'ER_NO_REFERENCED_ROW_2' || error.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'This record is linked to other records and cannot be changed.' });
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'A record with these details already exists.' });
  console.error('API request failed:', error.message);
  return res.status(500).json({ message: 'The server could not complete this request.' });
});

const cleanup = setInterval(() => Promise.all([
  query('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP()'),
  query('DELETE FROM auth_sessions WHERE expires_at <= UTC_TIMESTAMP() OR revoked_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)'),
]).catch((error) => console.error('Expired authentication cleanup failed:', error.message)), 6 * 60 * 60 * 1000);
cleanup.unref();
const server = app.listen(port, host, () => console.log(`VitalFlow API listening on ${host}:${port}`));

async function shutdown(signal) {
  console.log(`${signal} received; closing API server.`);
  clearInterval(cleanup);
  server.close(async () => { await pool.end(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
