import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import compression from 'compression';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import {
  openStore,
  check,
  username,
  passwordHash,
  ShopError,
  reserve,
  advance,
  upsert,
  audit,
  atomic,
  seed,
} from './db';
import type { Account } from '../src/shop/models';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const lifetime = 12 * 60 * 60 * 1000;
const secure = process.env.NEXUS_HTTPS === '1';
const cookie = secure ? '__Host-nexus' : 'nexus';
const options = { httpOnly: true, sameSite: 'strict' as const, secure, path: '/' };
const store = process.env.NEXUS_STORE || 'Nexus';
const pickup = process.env.NEXUS_PICKUP || 'Contact the shop to arrange collection.';
const db = openStore(process.env.NEXUS_DB);
const app = express();
app.use(
  helmet({
    strictTransportSecurity: secure ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': secure ? [] : null,
        'img-src': ["'self'", 'https:'],
        'frame-ancestors': ["'none'"],
      },
    },
  }),
);
app.use(compression());
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (
    req.method !== 'GET' &&
    (!req.is('application/json') ||
      req.get('X-Nexus') !== 'web' ||
      ['cross-site', 'same-site'].includes(req.get('Sec-Fetch-Site') || ''))
  ) {
    return res.status(403).json({ error: 'Same-origin JSON requests only.' });
  }
  next();
});
app.use(express.json({ limit: '32kb' }));
const authLimit = rateLimit({
  windowMs: 600000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Retry in ten minutes.' },
});
const writes = rateLimit({ windowMs: 60000, limit: 80, message: { error: 'Please slow down.' } });
const token = (req: Request) =>
  digest(
    req.headers.cookie
      ?.split(/; */)
      .find((c) => c.startsWith(cookie + '='))
      ?.slice(cookie.length + 1) || '',
  );
const account = (req: Request) =>
  db
    .prepare('SELECT id,username,role FROM accounts JOIN sessions ON account=id WHERE token=? AND expires>?')
    .get(token(req), Date.now()) as Account | undefined;

function requireUser(req: Request) {
  const user = account(req);
  check(user, 'Sign in to continue.', 401);
  check(user.id === req.get('X-Account'), 'Your account changed. Please refresh.', 409);
  return user;
}

app.post('/api/session', authLimit, (req, res, next) => {
  async function signIn() {
    const name = username(req.body.username);
    const registering = req.body.register === true;
    const existing = db.prepare('SELECT id,password FROM accounts WHERE username=?').get(name);
    const key = await passwordHash(
      req.body.password,
      !registering && existing ? String(existing.password) : undefined,
    );
    const id = registering ? randomUUID() : existing?.id;
    check(typeof id === 'string', 'Invalid credentials.', 401);
    const secret = randomBytes(32).toString('hex');
    atomic(db, () => {
      if (registering) {
        const result = db.prepare("INSERT OR IGNORE INTO accounts VALUES(?,?,?,'buyer')").run(id, name, key);
        check(result.changes, 'Choose a different username.', 409);
        audit(db, name, 'Created buyer account');
      } else {
        check(
          db.prepare('SELECT 1 FROM accounts WHERE id=? AND password=?').get(id, key),
          'Invalid credentials.',
          401,
        );
      }
      db.prepare('DELETE FROM sessions WHERE token=? OR expires<=?').run(token(req), Date.now());
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(secret), id, Date.now() + lifetime);
    });
    res.cookie(cookie, secret, { ...options, maxAge: lifetime }).json({ ok: true });
  }
  signIn().catch(next);
});
app.post('/api/logout', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(token(req));
  res.clearCookie(cookie, options).json({ ok: true });
});
app.get('/api/health', (_req, res) => {
  db.prepare('SELECT 1 FROM listings LIMIT 1').get();
  res.json({ status: 'ok', site: 'shop' });
});
app.get('/api/state', (req, res) => {
  const user = account(req);
  const staff = user && user.role !== 'buyer';
  const products = db
    .prepare(
      'SELECT id,title,description,category,imageUrl,cents/100.0 as price,stock,unitsSold,0 as totalRevenue,createdAt,active,version FROM listings' +
        (staff ? '' : ' WHERE active=1') +
        ' ORDER BY rowid',
    )
    .all()
    .map((p) => ({ ...p, sellerName: store, sellerId: 'store' }));
  // Never drop outstanding pickups, even if there are more than 500 records.
  const select =
    'SELECT id,buyer,created,updated,items,total,status FROM orders WHERE ' + (staff ? '' : 'buyer=? AND ');
  const args = user && !staff ? [user.username] : [];
  const rows = user
    ? [
        ...db.prepare(select + "status IN ('Requested','Ready') ORDER BY created DESC").all(...args),
        ...db
          .prepare(select + "status IN ('Collected','Cancelled') ORDER BY created DESC LIMIT 500")
          .all(...args),
      ]
    : [];
  const orders = rows.map((row) => ({ ...row, items: JSON.parse(String(row.items)) }));
  const history =
    user?.role === 'manager' ? db.prepare('SELECT * FROM history ORDER BY id DESC LIMIT 100').all() : [];
  res.json({ account: user || null, products, orders, history, store, pickup });
});
app.post('/api/orders', writes, (req, res) => {
  res.json(reserve(db, requireUser(req), req.body.key, req.body.items));
});
app.post('/api/orders/:id', writes, (req, res) => {
  res.json(advance(db, requireUser(req), String(req.params.id), req.body.status));
});
app.post('/api/listings', writes, (req, res) => {
  res.json(upsert(db, requireUser(req), req.body));
});
app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown endpoint.' }));
app.use((e: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (e instanceof ShopError) return res.status(e.status).json({ error: e.message });
  if (e instanceof SyntaxError || ('status' in e && e.status === 413))
    return res.status(400).json({ error: 'Invalid request body.' });
  console.error(e.name);
  res.status(500).json({ error: 'Unable to complete request.' });
});

async function main() {
  const [command, login, role] = process.argv.slice(2);
  if (command === 'backup') {
    mkdirSync('.nexus-data/backups', { recursive: true, mode: 0o700 });
    const file = resolve('.nexus-data/backups', 'store-' + Date.now() + '.sqlite');
    db.prepare('VACUUM INTO ?').run(file);
    const copy = new DatabaseSync(file);
    try {
      copy.exec('DELETE FROM sessions');
      check(
        copy.prepare('PRAGMA integrity_check').get()?.integrity_check === 'ok',
        'Backup validation failed.',
      );
    } finally {
      copy.close();
    }
    console.log('Verified snapshot', file);
    return;
  }
  if (command === 'reset' || command === 'revoke') {
    const name = username(login);
    const password = randomBytes(18).toString('base64url');
    const hash = await passwordHash(password);
    atomic(db, () => {
      const account = db.prepare('SELECT id FROM accounts WHERE username=?').get(name);
      check(account, 'Unknown account.');
      db.prepare('UPDATE accounts SET password=? WHERE id=?').run(hash, account.id);
      db.prepare('DELETE FROM sessions WHERE account=?').run(account.id);
      audit(db, 'system', command + ' credentials for ' + name);
    });
    if (command === 'reset') console.log('Generated a new password. Store it securely.\n' + password);
    else console.log('Revoked password and sessions for ' + name);
    return;
  }
  if (command === 'sample') {
    seed(db);
    console.log('Sample inventory imported.');
    return;
  }
  if (command === 'staff') {
    const name = username(login);
    check(['operator', 'manager'].includes(role), 'Provide a staff username and operator or manager role.');
    const password = randomBytes(18).toString('base64url');
    const hash = await passwordHash(password);
    atomic(db, () => {
      check(
        db.prepare('INSERT OR IGNORE INTO accounts VALUES(?,?,?,?)').run(randomUUID(), name, hash, role)
          .changes,
        'Username already exists.',
      );
      audit(db, 'system', 'Created ' + role + ' account for ' + name);
    });
    console.log('Store this generated password securely. It is shown only once.\n' + password);
    return;
  }
  check(!command, 'Unknown command.');
  const root = resolve('dist/client');
  const html = readFileSync(resolve(root, 'index.html'), 'utf8').replace(
    'data-site="demo"',
    'data-site="shop"',
  );
  check(html.includes('data-site="shop"'), 'Rebuild the website first.');
  app.get(['/', '/index.html'], (_req, res) => res.set('Cache-Control', 'no-cache').type('html').send(html));
  app.use('/assets', express.static(resolve(root, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use('/catalog', express.static(resolve(root, 'catalog'), { maxAge: '1d' }));
  app.get(['/mark.svg', '/placeholder.svg'], (req, res) => res.sendFile(req.path.slice(1), { root }));
  const port = Number(process.env.PORT || 3100);
  app.listen(port, '127.0.0.1', () => console.log('Shop listening on http://localhost:' + port));
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
