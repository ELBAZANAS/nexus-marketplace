import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { StorageService as db, initializeStorage } from '../src/lib/storage';
import { checkout, claimGuestItems, matchesProduct, refund } from '../src/lib/commerce';

const store = new Map<string, string>();
let failWrite = '';
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: (key: string) => store.get(key) ?? null,
  setItem(key: string, value: string) {
    if (key === failWrite) throw new Error('Quota exceeded');
    store.set(key, value);
  },
  removeItem: (key: string) => store.delete(key)
}});
Object.defineProperty(globalThis, 'window', { value: new EventTarget() });
const id = 'u-buyer1';
const watch = { productId: 'p-1', quantity: 1 };
const product = () => db.getProducts()[0];
const balance = () => db.getCurrentUser()?.balance;

beforeEach(() => {
  store.clear();
  failWrite = '';
  initializeStorage();
  db.setCurrentUser(db.getUsers().find(u => u.id === id)!);
  db.saveCart(id, [watch]);
});

test('guest items merge once, cap at stock and omit deleted products', () => {
  const buyer = db.getCurrentUser()!;
  db.saveCart('guest', [{ ...watch, quantity: 20 }, { productId: 'gone', quantity: 1 }]);
  db.saveSaved('guest', ['p-1', 'p-2']);
  db.saveSaved(id, ['p-1']);
  claimGuestItems(buyer);
  claimGuestItems(buyer);
  assert.deepEqual(db.getCart(id), [{ ...watch, quantity: product().stock }]);
  assert.deepEqual(db.getCart('guest'), []);
  assert.deepEqual(db.getSaved(id), ['p-1', 'p-2']);
});

test('search combines seller, category and product text', () => {
  assert.ok(matchesProduct(product(), '  ALPHA electronics leather  '));
  assert.ok(!matchesProduct(product(), 'nordic'));
});

for (const method of ['balance', 'card'] as const) {
  test(method + ' checkout and refund reconcile inventory and payment exactly once', () => {
    const initial = product();
    db.saveCart(id, [{ ...watch, quantity: 3 }]);
    const order = checkout(id, method);
    assert.equal(order.totalAmount, 1049.97);
    assert.equal(product().stock, initial.stock - 3);
    assert.equal(balance(), method === 'balance' ? 450.03 : 1500);
    assert.deepEqual(db.getCart(id), []);
    assert.throws(() => checkout(id, method));
    assert.throws(() => refund(id, 'ord-1002'));
    refund(id, order.id);
    assert.equal(balance(), 1500);
    assert.deepEqual(product(), initial);
    assert.throws(() => refund(id, order.id));
  });
}

test('insufficient funds, invalid quantities, stock and session changes block orders', () => {
  const original = product();
  for (const quantity of [-1, 0, 1.5, 6, 200]) {
    db.saveCart(id, [{ ...watch, quantity }]);
    assert.throws(() => checkout(id, 'balance'));
  }
  db.saveCart(id, [watch, watch]);
  assert.throws(() => checkout(id, 'card'));
  db.saveCart(id, [watch]);
  db.setCurrentUser(null);
  assert.throws(() => checkout(id, 'card'));
  assert.deepEqual(original, product());
});

test('stale quotes and changed carts do not charge the buyer', () => {
  const quote = db.getProducts();
  db.updateProduct({ ...product(), price: 100 });
  assert.throws(() => checkout(id, 'balance', [watch], quote), /price changed/);
  assert.throws(() => checkout(id, 'balance', []), /cart changed/);
  assert.equal(balance(), 1500);
});

test('failed write rolls back the order, inventory and buyer balance', () => {
  const before = new Map(store);
  failWrite = 'eb_activities';
  assert.throws(() => checkout(id, 'balance'), /storage/);
  assert.deepEqual(store, before);
});

test('photo upgrade preserves seller edits and account history', () => {
  const products = db.getProducts();
  products[0].imageUrl = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600';
  products[1].imageUrl = '/custom.png';
  db.saveProducts(products);
  const orders = db.getOrders();
  store.delete('eb_catalog_art');
  initializeStorage();
  assert.equal(product().imageUrl, '/catalog/p-1.webp');
  assert.equal(db.getProducts()[1].imageUrl, '/custom.png');
  assert.deepEqual(db.getOrders(), orders);
  assert.equal(balance(), 1500);
});
