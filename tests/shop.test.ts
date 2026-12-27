import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openStore, seed, advance, reserve, upsert, username, passwordHash } from '../shop/db';
import type { Account } from '../src/shop/models';

const buyer: Account = { id: 'a', username: 'buyer', role: 'buyer' };
const other: Account = { id: 'b', username: 'other', role: 'buyer' };
const manager: Account = { id: 'c', username: 'manager', role: 'manager' };
const operator: Account = { id: 'd', username: 'operator', role: 'operator' };
const item = { id: 'p-1', quantity: 1, cents: 34999 };
const listing = {
  title: 'Test',
  description: 'Example',
  stock: 1,
  category: 'Test',
  active: true,
  cents: 34999,
};
let db: ReturnType<typeof openStore>;
beforeEach(() => {
  db = openStore(':memory:');
  seed(db);
  for (const u of [buyer, other, operator, manager]) {
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(u.id, u.username, 'unused', u.role);
  }
});
afterEach(() => db.close());
const stock = () => db.prepare('SELECT stock FROM listings WHERE id=?').get(item.id)!.stock;
const order = () => String(reserve(db, buyer, randomUUID(), [item]).id);

test('retrying the same order holds inventory once', () => {
  const key = randomUUID();
  const first = reserve(db, buyer, key, [item]);
  assert.deepEqual(reserve(db, buyer, key, [item]), first);
  assert.equal(stock(), 11);
  assert.equal(db.prepare('SELECT count(*) AS n FROM orders').get()!.n, 1);
});
test('only one buyer can reserve the final unit', () => {
  upsert(db, manager, { ...listing, id: item.id, version: 1 });
  order();
  assert.throws(() => reserve(db, other, randomUUID(), [item]), /availability/);
  assert.equal(stock(), 0);
});
test('invalid quantity, duplicate item or stale price rolls back every line', () => {
  for (const line of [
    item,
    { id: 'p-2', cents: 2, quantity: 1 },
    { id: 'p-3', quantity: -1, cents: 44900 },
  ]) {
    assert.throws(() => reserve(db, buyer, randomUUID(), [item, line]));
    assert.equal(stock(), 12);
  }
  assert.throws(() => reserve(db, operator, randomUUID(), [item]));
});
test('only managers can publish and stale revisions cannot overwrite a reservation', () => {
  for (const actor of [buyer, operator]) assert.throws(() => upsert(db, actor, listing));
  order();
  assert.throws(() => upsert(db, manager, { ...listing, id: item.id, version: 1 }), /changed/);
  assert.equal(stock(), 11);
});
test('unlisted items cannot be ordered', () => {
  upsert(db, manager, { ...listing, id: item.id, version: 1, active: false });
  assert.throws(order, /availability/);
});
test('a buyer may only cancel their own pending order once', () => {
  const id = order();
  assert.throws(() => advance(db, other, id, 'Cancelled'));
  assert.throws(() => advance(db, buyer, id, 'Ready'));
  advance(db, buyer, id, 'Cancelled');
  assert.throws(() => advance(db, manager, id, 'Cancelled'));
  assert.equal(stock(), 12);
});
test('collection requires a ready order and credits sales only once', () => {
  const id = order();
  assert.throws(() => advance(db, manager, id, 'Collected'));
  advance(db, operator, id, 'Ready');
  assert.throws(() => advance(db, buyer, id, 'Cancelled'));
  advance(db, operator, id, 'Collected');
  assert.throws(() => advance(db, manager, id, 'Cancelled'));
  assert.throws(() => advance(db, manager, id, 'Collected'));
  assert.equal(stock(), 11);
  assert.equal(db.prepare('SELECT unitsSold FROM listings WHERE id=?').get(item.id)!.unitsSold, 1);
});
test('credential checks normalize names, salt passwords and reject mismatches', async () => {
  assert.equal(username(' Buyer_123 '), 'buyer_123');
  assert.throws(() => username('a b c'));
  const pass = randomUUID();
  const hash = await passwordHash(pass);
  assert.notEqual(hash, await passwordHash(pass));
  assert.equal(hash, await passwordHash(pass, hash));
  await assert.rejects(passwordHash(randomUUID(), hash));
});
