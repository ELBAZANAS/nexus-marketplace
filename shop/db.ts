import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { INITIAL_PRODUCTS } from '../src/lib/products';
import type { Account, Ticket } from '../src/shop/models';

export class ShopError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function check(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new ShopError(message, status);
}
function field(input: unknown, limit: number) {
  check(
    typeof input === 'string' && input.trim().length && input.length <= limit,
    'Missing or invalid field.',
  );
  return input.trim();
}
export function username(value: unknown) {
  const name = field(value, 40).toLowerCase();
  check(/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(name), 'Use 3–40 letters, numbers, underscores, dots or hyphens.');
  return name;
}
export async function passwordHash(password: string, stored?: string) {
  check(
    typeof password === 'string' && password.length >= 12 && password.length <= 128,
    'Use 12–128 characters for your password.',
  );
  const salt = stored?.split(':')[0] ?? randomBytes(16).toString('hex');
  const hash = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 }, (error, bytes) =>
      error ? reject(error) : resolve(bytes),
    );
  });
  if (stored)
    check(timingSafeEqual(hash, Buffer.from(stored.split(':')[1], 'hex')), 'Invalid credentials.', 401);
  return salt + ':' + hash.toString('hex');
}

export function openStore(file = '.nexus-data/store.sqlite') {
  if (file !== ':memory:') mkdirSync('.nexus-data', { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('buyer','operator','manager'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, account TEXT REFERENCES accounts(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS listings (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL,
      imageUrl TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>0),
      stock INTEGER NOT NULL CHECK(stock>=0), unitsSold INTEGER DEFAULT 0,
      createdAt TEXT NOT NULL, version INTEGER DEFAULT 1, active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, buyer TEXT NOT NULL REFERENCES accounts(username),
      requestKey TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL,
      items TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL, UNIQUE(buyer, requestKey)
    );
    CREATE INDEX IF NOT EXISTS byBuyer ON orders(buyer, created DESC);
    CREATE INDEX IF NOT EXISTS byTime ON orders(created DESC);
    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY, stamp TEXT NOT NULL, actor TEXT NOT NULL, event TEXT NOT NULL
    );
  `);
  return db;
}

export function atomic<T>(db: DatabaseSync, operation: () => T) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
export function audit(db: DatabaseSync, actor: string, event: string) {
  db.prepare('INSERT INTO history(stamp,actor,event) VALUES(?,?,?)').run(
    new Date().toISOString(),
    actor,
    event,
  );
}

export function seed(db: DatabaseSync) {
  atomic(db, () => {
    check(!db.prepare('SELECT 1 FROM listings').get(), 'Sample import requires an empty inventory.');
    const insert = db.prepare(
      'INSERT INTO listings(id,title,description,category,imageUrl,cents,stock,createdAt) VALUES(?,?,?,?,?,?,?,?)',
    );
    for (const p of INITIAL_PRODUCTS) {
      insert.run(
        p.id,
        p.title,
        p.description,
        p.category,
        p.imageUrl,
        Math.round(p.price * 100),
        p.stock,
        p.createdAt,
      );
    }
    audit(db, 'system', 'Imported 27 sample listings');
  });
}

export function upsert(db: DatabaseSync, actor: Account, data: Record<string, unknown>) {
  check(actor.role === 'manager', 'Manager access required.', 403);
  const title = field(data.title, 100);
  const description = field(data.description, 1200);
  const category = field(data.category, 48);
  const image = field(data.imageUrl || '/placeholder.svg', 1024);
  check(
    /^\/catalog\/[\w-]+\.webp$/.test(image) ||
      image === '/placeholder.svg' ||
      (/^https:\/\/[^\s]+$/.test(image) && URL.canParse(image)),
    'Choose a local catalog image or an HTTPS image URL.',
  );
  const { stock, cents, version } = data;
  check(
    typeof stock === 'number' && Number.isSafeInteger(stock) && stock >= 0 && stock <= 1000000,
    'Invalid stock.',
  );
  check(
    typeof cents === 'number' && Number.isSafeInteger(cents) && cents > 0 && cents <= 100000000,
    'Invalid price.',
  );
  check(typeof data.active === 'boolean', 'Specify listing visibility.');
  const active = Number(data.active);
  return atomic(db, () => {
    const id = data.id ? field(data.id, 64) : randomUUID();
    if (data.id) {
      check(typeof version === 'number', 'Missing revision.');
      const changed = db
        .prepare(
          'UPDATE listings SET title=?,description=?,category=?,imageUrl=?,cents=?,stock=?,active=?,version=version+1 WHERE id=? AND version=?',
        )
        .run(title, description, category, image, cents, stock, active, id, version);
      check(changed.changes, 'Inventory changed. Reopen the listing to get current stock.', 409);
    } else {
      db.prepare(
        'INSERT INTO listings(id,title,description,category,imageUrl,cents,stock,active,createdAt) VALUES(?,?,?,?,?,?,?,?,?)',
      ).run(id, title, description, category, image, cents, stock, active, new Date().toISOString());
    }
    audit(
      db,
      actor.username,
      (active ? 'Published ' : 'Unlisted ') + title + ' · ' + stock + ' units · $' + (cents / 100).toFixed(2),
    );
    return { id };
  });
}

export function reserve(db: DatabaseSync, user: Account, key: string, lines: unknown) {
  check(user.role === 'buyer', 'Sign in as a buyer.', 403);
  check(typeof key === 'string' && /^[a-z0-9-]{16,64}$/i.test(key), 'Invalid request ID.');
  check(Array.isArray(lines) && lines.length > 0 && lines.length <= 100, 'Choose 1–100 products.');
  return atomic(db, () => {
    const prior = db.prepare('SELECT id FROM orders WHERE buyer=? AND requestKey=?').get(user.username, key);
    if (prior) return { id: prior.id };
    const find = db.prepare('SELECT title,cents,stock FROM listings WHERE id=? AND active=1');
    const hold = db.prepare('UPDATE listings SET stock=stock-?,version=version+1 WHERE id=?');
    const seen = new Set<string>();
    let total = 0;
    const items = lines.map((line) => {
      const id = field(line?.id, 64);
      const quantity = line.quantity;
      check(
        !seen.has(id) && Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 999,
        'Invalid quantity or duplicate item.',
      );
      seen.add(id);
      const p = find.get(id);
      check(
        p && Number(p.stock) >= quantity && p.cents === line.cents,
        'Price or availability changed. Review your cart.',
        409,
      );
      hold.run(quantity, id);
      total += Number(p.cents) * quantity;
      return { id, quantity, title: p.title, cents: p.cents };
    });
    const id = randomUUID();
    const now = new Date().toISOString();
    db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?,?,?)').run(
      id,
      user.username,
      key,
      now,
      now,
      JSON.stringify(items),
      total,
      'Requested',
    );
    audit(db, user.username, 'Requested pickup #' + id.slice(0, 8));
    return { id };
  });
}

export function advance(db: DatabaseSync, actor: Account, id: string, status: string) {
  return atomic(db, () => {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
    check(order && (actor.role !== 'buyer' || order.buyer === actor.username), 'Order unavailable.', 404);
    const staff = actor.role !== 'buyer';
    const allowed =
      order.status === 'Requested'
        ? status === 'Cancelled' || (staff && status === 'Ready')
        : order.status === 'Ready' && staff && ['Collected', 'Cancelled'].includes(status);
    check(allowed, 'This order cannot make that transition.', 409);
    if (status !== 'Ready') {
      const sql = status === 'Collected' ? 'unitsSold=unitsSold+?' : 'stock=stock+?';
      const update = db.prepare('UPDATE listings SET ' + sql + ', version=version+1 WHERE id=?');
      for (const item of JSON.parse(String(order.items)) as Ticket['items'])
        update.run(item.quantity, item.id);
    }
    db.prepare('UPDATE orders SET status=?,updated=? WHERE id=?').run(status, new Date().toISOString(), id);
    audit(db, actor.username, 'Pickup #' + id.slice(0, 8) + ' · ' + status);
    return { id };
  });
}
