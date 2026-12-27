import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Store, RefreshCw, Trash2, Minus, Plus, ClipboardList } from 'lucide-react';
import Header from '../components/Header';
import Catalog, { imageFallback } from '../components/Catalog';
import Overlay from '../components/Overlay';
import type { Product } from '../types';
import type { Snapshot, Ticket } from './models';
import './shop.css';

const Operations = lazy(() => import('./Operations'));
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = (cents: number) => currency.format(cents / 100);
type Item = Ticket['items'][number];
type Basket = { key: string; lines: Item[]; saved: string[] };
function readBasket(id: string): Basket {
  try {
    const b = JSON.parse(sessionStorage.getItem('basket:' + id) || 'null');
    if (Array.isArray(b?.lines) && Array.isArray(b.saved)) return b;
  } catch {}
  return { key: crypto.randomUUID(), lines: [], saved: [] };
}
function persist(id: string, b: Basket) {
  sessionStorage.setItem('basket:' + id, JSON.stringify(b));
}

async function request(path: string, data?: object, account = '') {
  const res = await fetch('/api/' + path, {
    method: data ? 'POST' : 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json', 'X-Nexus': 'web', 'X-Account': account },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Please try again.');
  return result;
}

export default function Shop() {
  const [state, setState] = useState<Snapshot>();
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState('');
  const [register, setRegister] = useState(false);
  const [profile, setProfile] = useState(false);
  const [query, setQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [category, setCategory] = useState('All');
  const [dark, setDark] = useState(() => localStorage.getItem('shop-theme') === 'dark');
  const [basket, setBasket] = useState(() => readBasket('guest'));
  const [detail, setDetail] = useState<Product>();
  const [notice, setNotice] = useState('');
  const identity = useRef('');
  const revision = useRef(0);
  const lock = useRef(false);
  const account = state?.account;
  const staff = !!account && account.role !== 'buyer';
  const owner = account?.id || 'guest';
  const { lines, key, saved } = basket;

  function save(changes: Partial<Basket>) {
    const next = { ...basket, ...changes };
    if (changes.lines) next.key = crypto.randomUUID();
    persist(owner, next);
    setBasket(next);
  }
  function show(name = '') {
    setError('');
    setScreen(name);
  }
  const [resetCount, setResetCount] = useState(0);
  function home() {
    setResetCount((n) => n + 1);
    setProfile(false);
    setCategory('All');
    setQuery('');
    setSavedOnly(false);
    window.scrollTo(0, 0);
  }
  async function refresh(claim = false) {
    const seq = ++revision.current;
    try {
      const next: Snapshot = await request('state');
      if (seq !== revision.current) return;
      const id = next.account?.id || 'guest';
      if (identity.current !== id) {
        let b = readBasket(id);
        if (claim && next.account?.role === 'buyer') {
          const guest = readBasket('guest');
          for (const line of guest.lines) {
            const prior = b.lines.find((i) => i.id === line.id);
            if (prior) prior.quantity = Math.min(prior.quantity + line.quantity, 999);
            else b.lines.push(line);
          }
          b.saved = [...new Set([...b.saved, ...guest.saved])];
          if (guest.lines.length) b.key = crypto.randomUUID();
          persist(id, b);
          sessionStorage.removeItem('basket:guest');
        }
        identity.current = id;
        setBasket(b);
        home();
        show(claim && b.lines.length && next.account?.role === 'buyer' ? 'cart' : '');
      }
      setState(next);
      setOffline(false);
    } catch {
      if (seq === revision.current) setOffline(true);
    }
  }
  useEffect(() => {
    refresh();
    const update = () => {
      if (!document.hidden && !lock.current) refresh();
    };
    const interval = setInterval(update, 30000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', update);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('shop-theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function send(path: string, data: object, message: string) {
    if (lock.current) return false;
    lock.current = true;
    ++revision.current;
    setBusy(true);
    setError('');
    try {
      await request(path, data, account?.id);
      if (path === 'logout') {
        setState(undefined);
        identity.current = '';
        setBasket(readBasket('guest'));
        setDetail(undefined);
        home();
      }
      if (path === 'orders') {
        save({ lines: [] });
        setProfile(true);
        window.scrollTo(0, 0);
      }
      show();
      setNotice(message);
      await refresh(path === 'session');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed.');
      await refresh();
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!state)
    return (
      <div className="loading-site">
        {offline ? <button onClick={() => refresh()}>Shop unavailable. Retry</button> : 'Nexus'}
      </div>
    );

  const byId = new Map(state.products.map((p) => [p.id, p]));
  const max = (id: string) => Math.min(999, byId.get(id)?.stock || 0);
  const outdated = lines.some(
    (l) => l.quantity > max(l.id) || Math.round((byId.get(l.id)?.price || 0) * 100) !== l.cents,
  );
  const total = lines.reduce((sum, l) => sum + l.quantity * l.cents, 0);
  function change(id: string, delta: number) {
    save({
      lines: lines
        .map((l) => (l.id === id ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    });
  }
  function add(p: Product) {
    const prior = lines.find((l) => l.id === p.id);
    if (!prior)
      save({
        lines: [...lines, { id: p.id, quantity: 1, cents: Math.round(p.price * 100), title: p.title }],
      });
    else if (prior.quantity < max(p.id)) change(p.id, 1);
    show('cart');
  }
  const alert = error && (
    <p className="warning" role="alert">
      {error}
    </p>
  );
  return (
    <>
      <Header
        user={
          account
            ? {
                role: staff ? 'seller' : 'buyer',
                name: account.username,
                storeName: staff ? account.username : undefined,
              }
            : null
        }
        onHome={home}
        onSignIn={() => {
          setRegister(false);
          show('login');
        }}
        onProfile={() => {
          home();
          setProfile(true);
        }}
        onLogout={() => send('logout', {}, 'Signed out')}
        onCart={() => show('cart')}
        darkMode={dark}
        onToggleDarkMode={() => setDark(!dark)}
        query={query}
        onSearch={(q) => {
          setQuery(q);
          setProfile(false);
          window.scrollTo(0, 0);
        }}
        savedOnly={savedOnly}
        onSaved={() => {
          home();
          setSavedOnly(!savedOnly);
        }}
        count={lines.reduce((sum, i) => sum + i.quantity, 0)}
      >
        {staff ? (
          <button className="chat-launch" onClick={() => refresh()} title="Refresh shop">
            <RefreshCw size={17} />
            <span>Refresh</span>
          </button>
        ) : account ? (
          <button
            className="chat-launch"
            aria-label="My pickups"
            onClick={() => {
              home();
              setProfile(true);
            }}
          >
            <ClipboardList size={18} />
            <span>My pickups</span>
          </button>
        ) : (
          <span className="chat-launch" title="Pay at pickup">
            <Store size={18} />
            <span>Pay at pickup</span>
          </span>
        )}
      </Header>
      <main className="shop-width business">
        {offline && (
          <button className="warning" onClick={() => refresh()}>
            Connection lost. Retry
          </button>
        )}
        {notice && (
          <div className="notice" role="status">
            {notice}
          </div>
        )}
        {!screen && !staff && alert}
        {staff || profile ? (
          <Suspense fallback={<p>Loading orders…</p>}>
            <Operations key={owner} state={state} busy={busy} send={send} error={staff ? alert : null} />
          </Suspense>
        ) : state.products.length ? (
          <Catalog
            key={owner + resetCount}
            products={state.products}
            query={query}
            category={category}
            onCategory={(c) => {
              setCategory(c);
              window.scrollTo(0, 0);
            }}
            saved={saved}
            savedOnly={savedOnly}
            onSave={(ids) => save({ saved: ids })}
            reset={home}
            onAdd={add}
            onDetails={(p) => {
              setDetail(p);
              show('detail');
            }}
          />
        ) : (
          <section className="no-results">
            <Store />
            <h1>{state.store}</h1>There are no published items yet.
          </section>
        )}
        {screen === 'login' && (
          <Overlay title={register ? 'Create buyer account' : 'Sign in'} close={() => show()}>
            <form
              className="shop-form"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                send('session', { ...Object.fromEntries(form), register }, 'Signed in');
              }}
            >
              <label>
                Username
                <input name="username" required minLength={3} maxLength={40} autoComplete="username" />
              </label>
              <label>
                Password
                <input
                  name="password"
                  required
                  minLength={12}
                  maxLength={128}
                  type="password"
                  autoComplete={register ? 'new-password' : 'current-password'}
                />
              </label>
              {register && <small>Choose a unique username and a password of at least 12 characters.</small>}
              {alert}
              <button className="ink-button" disabled={busy}>
                {register ? 'Create account' : 'Sign in'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegister(!register);
                  setError('');
                }}
              >
                {register ? 'Use existing account' : 'Create buyer account'}
              </button>
            </form>
          </Overlay>
        )}
        {screen === 'detail' && detail && (
          <Overlay title={detail.title} close={() => show()}>
            <div className="shop-form">
              <img
                className="detail-img"
                src={detail.imageUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={imageFallback}
              />
              <p>{detail.description}</p>
              <strong>
                {money(detail.price * 100)} · {max(detail.id)} available
              </strong>
              <button className="ink-button" disabled={!max(detail.id)} onClick={() => add(detail)}>
                Add to cart
              </button>
            </div>
          </Overlay>
        )}
        {screen === 'cart' && (
          <Overlay title="Your cart" close={() => show()}>
            <div className="shop-form">
              {lines.map((l) => (
                <div className="basket-line" key={l.id}>
                  <img
                    src={byId.get(l.id)?.imageUrl || '/placeholder.svg'}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={imageFallback}
                  />
                  <div>
                    <strong>{l.title}</strong>
                    <p>{money(l.quantity * l.cents)}</p>
                    <div className="quantity">
                      <button aria-label="Decrease" disabled={busy} onClick={() => change(l.id, -1)}>
                        <Minus size={15} />
                      </button>
                      {l.quantity}
                      <button
                        disabled={busy || l.quantity >= max(l.id)}
                        aria-label="Increase"
                        onClick={() => change(l.id, 1)}
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                  <button aria-label="Remove" disabled={busy} onClick={() => change(l.id, -l.quantity)}>
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
              {lines.length ? (
                <>
                  <h3>{money(total)} due at pickup</h3>
                  <p>{state.pickup}</p>
                  {alert}
                  {outdated ? (
                    <button
                      className="warning"
                      onClick={() => {
                        save({
                          lines: lines
                            .filter((l) => max(l.id))
                            .map((l) => ({
                              ...l,
                              quantity: Math.min(max(l.id), l.quantity),
                              cents: Math.round(byId.get(l.id)!.price * 100),
                            })),
                        });
                        setError('');
                      }}
                    >
                      Stock or prices changed. Update cart to review availability.
                    </button>
                  ) : (
                    <button
                      className="ink-button"
                      disabled={busy || offline}
                      onClick={() =>
                        account ? send('orders', { key, items: lines }, 'Pickup requested') : show('login')
                      }
                    >
                      {account ? 'Request pickup' : 'Sign in to order'}
                    </button>
                  )}
                </>
              ) : (
                <p>Your cart is empty.</p>
              )}
            </div>
          </Overlay>
        )}
      </main>
      <footer className="shop-footer">
        {state.store} · {state.pickup}
      </footer>
    </>
  );
}
