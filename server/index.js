import express from 'express';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { resolve } from 'node:path';
import { createBooking, availableSlots, listBookings } from './booking.js';
import { createDatabase } from './database.js';
import { salon } from './config.js';

const app = express();
const db = createDatabase();
const port = Number(process.env.PORT || 3000);
const staticDir = resolve(process.env.STATIC_DIR || 'dist');
const sessionDurationMs = 1000 * 60 * 60 * 24 * 7;
const adminLoginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please try again later.' },
});

app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));

app.get('/health', (_request, response) => response.status(200).json({ status: 'ok' }));

function cookieValue(request, key) {
  const pair = request.headers.cookie?.split(';').map((value) => value.trim()).find((value) => value.startsWith(`${key}=`));
  if (!pair) return '';
  try {
    return decodeURIComponent(pair.slice(key.length + 1));
  } catch {
    return '';
  }
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function authenticated(request) {
  const token = cookieValue(request, 'salon_session');
  if (!token) return false;
  const session = db.prepare('SELECT token_hash FROM admin_sessions WHERE token_hash = ? AND expires_at > ?')
    .get(hashToken(token), new Date().toISOString());
  return Boolean(session);
}

function requireAdmin(request, response, next) {
  if (!authenticated(request)) return response.status(401).json({ error: 'Sign in to view bookings.' });
  next();
}

app.get('/api/config', (_request, response) => {
  response.json({ name: salon.name, branches: salon.branches });
});

app.get('/api/availability', (request, response) => {
  const { date, branchId, serviceId } = request.query;
  if (typeof date !== 'string' || typeof branchId !== 'string' || typeof serviceId !== 'string') {
    return response.status(400).json({ error: 'Choose a branch, service and date.' });
  }
  const slots = availableSlots(db, date, branchId, serviceId);
  if (slots === null) return response.status(400).json({ error: 'Choose a date within the next 90 days.' });
  response.json({ slots });
});

app.post('/api/bookings', (request, response) => {
  const result = createBooking(db, request.body || {});
  if (result.error) return response.status(result.conflict ? 409 : 400).json({ error: result.error });
  response.status(201).json({ booking: result.booking });
});

app.post('/api/admin/login', adminLoginLimit, (request, response) => {
  const password = request.body?.password;
  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (!configuredPassword) return response.status(503).json({ error: 'Owner access is not configured yet.' });
  if (typeof password !== 'string') return response.status(400).json({ error: 'Enter the owner password.' });
  const submitted = createHash('sha256').update(password).digest();
  const expected = createHash('sha256').update(configuredPassword).digest();
  if (!timingSafeEqual(submitted, expected)) {
    return response.status(401).json({ error: 'That password did not match.' });
  }

  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + sessionDurationMs).toISOString();
  db.prepare('INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)').run(hashToken(token), expiresAt);
  response.setHeader('Set-Cookie', `salon_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionDurationMs / 1000}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  response.json({ ok: true });
});

app.post('/api/admin/logout', requireAdmin, (request, response) => {
  db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(cookieValue(request, 'salon_session')));
  response.setHeader('Set-Cookie', `salon_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  response.json({ ok: true });
});

app.get('/api/admin/bookings', requireAdmin, (_request, response) => {
  response.json({ bookings: listBookings(db) });
});

app.use('/api', (_request, response) => response.status(404).json({ error: 'API route not found.' }));
app.use(express.static(staticDir));
app.get('*path', (_request, response) => response.sendFile(resolve(staticDir, 'index.html')));
app.use((error, _request, response, next) => {
  if (response.headersSent) return next(error);
  const status = error.status === 413 ? 413 : error.status === 400 ? 400 : 500;
  const message = status === 413 ? 'Request is too large.' : status === 400 ? 'Please check the submitted data.' : 'Something went wrong on our side.';
  response.status(status).json({ error: message });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Morrow Salon listening on 0.0.0.0:${port}`);
});

process.on('SIGTERM', () => {
  db.close();
  process.exit(0);
});

process.on('SIGINT', () => {
  db.close();
  process.exit(0);
});
