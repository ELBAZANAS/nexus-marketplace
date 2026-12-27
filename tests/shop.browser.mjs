import { chromium } from 'playwright-core';
import { mkdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
mkdirSync('.nexus-data', { recursive: true });
const work = resolve('.nexus-data') + '/';
const env = {
  ...process.env,
  NEXUS_DB: work + randomUUID() + '.sqlite',
  NEXUS_HTTPS: '0',
  PORT: process.env.NEXUS_TEST_PORT || '4398',
  NEXUS_PICKUP: 'North Studio · Pickup desk open Monday to Saturday, 9 am to 6 pm',
};
const cmd = (...args) =>
  execFileSync(process.execPath, ['dist/shop.cjs', ...args], { env, windowsHide: true, encoding: 'utf8' })
    .trim()
    .split('\n')
    .at(-1)
    .trim();
cmd('sample');
const password = cmd('staff', 'studio', 'manager');
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
const server = spawn(process.execPath, ['dist/shop.cjs'], { windowsHide: true, env, stdio: 'inherit' });
const url = 'http://127.0.0.1:' + env.PORT;
const errors = [];
const newSession = async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1100 }, colorScheme: 'light' });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160));
  });
  p.on('dialog', (d) => d.accept());
  p.setDefaultTimeout(6000);
  await p.goto(url, { waitUntil: 'networkidle' });
  return p;
};
const click = (p, name) => p.getByRole('button', { name, exact: true }).click();
const shot = async (p, name) => {
  await p.mouse.move(1, 1);
  await p.waitForTimeout(500);
  if (process.env.NEXUS_SCREENSHOTS === '1')
    await p.screenshot({ path: 'docs/' + name + '.png', animations: 'disabled' });
};
const auth = async (p, name, pass, register = false) => {
  await click(p, 'Sign in');
  if (register) await click(p, 'Create buyer account');
  await p.locator('[name=username]').fill(name);
  await p.locator('[name=password]').fill(pass);
  await p.locator('form .ink-button').click();
  await p.locator('#header-logout-btn').waitFor();
};
try {
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null)
      throw new Error('Test server exited. Choose a free port with NEXUS_TEST_PORT.');
    const ready = await fetch(url + '/api/health').catch(() => null);
    if (ready?.ok) break;
    await new Promise((done) => setTimeout(done, 150));
  }
  assert.equal(server.exitCode, null);
  const p = await newSession();
  console.log(
    'scripts kB',
    await p.evaluate(
      () =>
        performance
          .getEntriesByType('resource')
          .filter((e) => e.name.endsWith('.js'))
          .reduce((n, e) => n + e.encodedBodySize, 0) / 1000,
    ),
  );
  await click(p, 'Next collection');
  await shot(p, 'travel');
  await click(p, 'Explore Leather Backpack');
  await click(p, 'Close dialog');
  await click(p, 'Next collection');
  await click(p, 'Explore Glass Teapot');
  await click(p, 'Close dialog');
  await click(p, 'Shop collection');
  assert.equal(await p.locator('.product-grid article').count(), 3);
  await click(p, 'Clear filters');
  await click(p, 'Filters');
  await p.getByPlaceholder('Any', { exact: true }).fill('70');
  assert((await p.locator('.product-grid article').count()) < 27);
  await click(p, 'Done');
  await click(p, 'Clear filters');
  assert.equal(await p.locator('.product-grid article').count(), 27);
  await click(p, 'Compare Wireless Headphones');
  await click(p, 'Compare Minimalist Leather Watch');
  await click(p, 'Compare (2)');
  await shot(p, 'compare');
  await p.locator('.compare-columns .ink-button').first().click();
  await click(p, 'Sign in to order');
  await click(p, 'Create buyer account');
  await p.locator('[name=username]').fill('river');
  await p.locator('[name=password]').fill(randomUUID());
  await click(p, 'Create account');
  await click(p, 'Request pickup');
  await p.locator('.ticket').waitFor();
  const manager = await newSession();
  await auth(manager, 'studio', password);
  await click(manager, 'Mark ready');
  await manager.locator('.ticket .Ready').waitFor();
  await p.reload({ waitUntil: 'networkidle' });
  await p.locator('#add-cart-btn-p-4').click();
  await click(p, 'Request pickup');
  await p.locator('.ticket').nth(1).waitFor();
  const u = await newSession();
  await auth(u, 'casey', randomUUID(), true);
  await u.locator('#add-cart-btn-p-3').click();
  await click(u, 'Request pickup');
  await u.locator('.ticket').waitFor();
  assert.equal(await u.locator('.ticket').count(), 1);
  await manager.reload({ waitUntil: 'networkidle' });
  assert.equal(await manager.locator('.ticket').count(), 3);
  await shot(manager, 'operations');
  await manager.setViewportSize({ width: 390, height: 844 });
  assert(await manager.evaluate(() => document.documentElement.scrollWidth === innerWidth));
  await shot(manager, 'queue-mobile');
  await click(manager, 'Collect');
  await manager.locator('.ticket .Collected').waitFor();
  await click(manager, 'Inventory');
  await click(manager, 'New product');
  for (const [name, value] of Object.entries({
    title: 'Test lamp',
    description: 'Example',
    stock: '1',
    category: 'Lighting',
    price: '29.95',
  }))
    await manager.locator('form [name=' + name + ']').fill(value);
  await click(manager, 'Save product');
  await manager.locator('dialog').waitFor({ state: 'hidden' });
  await manager.getByPlaceholder('Search inventory').fill('Test lamp');
  await manager
    .getByText('Test lamp', { exact: true })
    .waitFor()
    .catch(async (e) => {
      console.log((await manager.locator('body').innerText()).slice(0, 900));
      throw e;
    });
  const dl = manager.waitForEvent('download');
  await click(manager, 'Export CSV');
  assert.equal((await dl).suggestedFilename(), 'inventory.csv');
  await click(manager, 'Activity');
  await manager.locator('.audit').first().waitFor();
  const sessions = await Promise.all(
    [p, u].map(async (tab) => {
      const ctx = tab.context().request;
      const data = await (await ctx.get(url + '/api/state')).json();
      const prod = data.products.find((x) => x.title === 'Test lamp');
      return { ctx, data, prod };
    }),
  );
  const status = await Promise.all(
    sessions.map(async ({ ctx, data, prod }) =>
      (
        await ctx.post(url + '/api/orders', {
          headers: { 'X-Nexus': 'web', 'X-Account': data.account.id },
          data: { key: randomUUID(), items: [{ id: prod.id, cents: 2995, quantity: 1 }] },
        })
      ).status(),
    ),
  );
  assert.deepEqual(status.sort(), [200, 409]);
  console.log('last unit concurrent requests', status);
  const { ctx, data } = sessions[0];
  assert.equal(
    (
      await ctx.post(url + '/api/listings', {
        headers: { 'X-Nexus': 'web', 'X-Account': data.account.id },
        data: {},
      })
    ).status(),
    403,
  );
  assert.equal(data.history.length, 0);
  await click(manager, 'Sign out');
  await manager.locator('#header-signin-btn').waitFor();
  const snapshot = cmd('backup').slice('Verified snapshot '.length);
  const copy = new DatabaseSync(snapshot, { readOnly: true });
  assert.equal(copy.prepare('SELECT count(*) n FROM orders').get().n, 4);
  assert.equal(copy.prepare('SELECT count(*) n FROM sessions').get().n, 0);
  copy.close();
  unlinkSync(snapshot);
  cmd('revoke', 'casey');
  assert.equal((await (await sessions[1].ctx.get(url + '/api/state')).json()).account, null);
  console.log('Operations, storefront, concurrent buyers, role separation and CSV passed');
} finally {
  console.log(errors);
  await browser.close();
  if (server.exitCode === null)
    await new Promise((done) => {
      server.once('exit', done);
      server.kill();
    });
  for (const suffix of ['', '-shm', '-wal']) {
    try {
      unlinkSync(env.NEXUS_DB + suffix);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
}
assert.equal(errors.length, 0);
