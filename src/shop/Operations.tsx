import { useState } from 'react';
import {
  Boxes,
  ClipboardList,
  Download,
  Plus,
  History,
  Search,
  PackageCheck,
  ShoppingBag,
  CircleDollarSign,
} from 'lucide-react';
import type { Snapshot, Listing, Ticket } from './models';
import { money } from './Shop';
import Overlay from '../components/Overlay';
import { imageFallback } from '../components/Catalog';

type Props = {
  state: Snapshot;
  busy: boolean;
  error: React.ReactNode;
  send: (path: string, data: object, message: string) => Promise<boolean>;
};
function download(name: string, rows: (string | number)[][]) {
  const text = rows
    .map((row) =>
      row
        .map((value) => {
          let s = String(value);
          if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        })
        .join(','),
    )
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Operations({ state, busy, send, error }: Props) {
  const { account, products, orders, history } = state;
  const manager = account?.role === 'manager';
  const staff = account?.role !== 'buyer';
  const [tab, setTab] = useState('Orders');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [editing, setEditing] = useState<Partial<Listing> | null>(null);
  const [limit, setLimit] = useState(25);
  const inventory = tab === 'Inventory';
  const matches = (value: string) => value.toLowerCase().includes(query.toLowerCase().trim());
  const filtered = orders.filter(
    (o) =>
      (filter === 'All' || o.status === filter) &&
      matches([o.id, o.buyer, ...o.items.map((i) => i.title)].join(' ')),
  );
  const listings = products.filter(
    (p) =>
      (filter === 'All' || (filter === 'Low stock' ? p.stock <= 5 : !p.active)) &&
      matches(p.title + ' ' + p.category + ' ' + p.id),
  );
  const events = history.filter((h) => matches(h.event + ' ' + h.actor));
  const count = inventory ? listings.length : tab === 'Orders' ? filtered.length : events.length;
  const active = orders.filter((o) => o.status === 'Requested');
  const ready = orders.filter((o) => o.status === 'Ready');
  const value = [...active, ...ready].reduce((sum, o) => sum + o.total, 0);
  const navigate = (name: string, f = 'All') => {
    setTab(name);
    setFilter(f);
    setQuery('');
    setLimit(25);
  };

  function exportRows() {
    if (inventory)
      download('inventory', [
        ['ID', 'Product', 'Category', 'Price USD', 'Available', 'Collected', 'Published'],
        ...listings.map((p) => [p.id, p.title, p.category, p.price, p.stock, p.unitsSold, p.active]),
      ]);
    else if (tab === 'Orders')
      download('orders', [
        ['Order', 'Buyer', 'Created UTC', 'Updated UTC', 'Status', 'Total USD', 'Products'],
        ...filtered.map((o) => [
          o.id,
          o.buyer,
          o.created,
          o.updated,
          o.status,
          (o.total / 100).toFixed(2),
          o.items.map((i) => i.quantity + ' × ' + i.title).join(', '),
        ]),
      ]);
    else
      download('activity', [
        ['Time UTC', 'Account', 'Event'],
        ...events.map((h) => [h.stamp, h.actor, h.event]),
      ]);
  }
  const action = (o: Ticket, status: string, label: string) => (
    <button
      disabled={busy}
      className={status === 'Cancelled' ? 'quiet' : 'ink-button'}
      onClick={() => {
        if (
          status !== 'Ready' &&
          !confirm(
            status === 'Cancelled'
              ? 'Cancel this pickup and return its stock?'
              : 'Confirm payment and collection at the counter?',
          )
        )
          return;
        send('orders/' + o.id, { status }, 'Order marked ' + status.toLowerCase());
      }}
    >
      {label}
    </button>
  );
  return (
    <section className="operations">
      <div className="ops-title">
        <div>
          <div className="eyebrow">
            <span />
            {state.store} · {account?.role}
          </div>
          <h1>{staff ? 'Store operations' : 'My pickups'}</h1>
          <p>{state.pickup}</p>
        </div>
        {staff && (
          <div className="row">
            <button className="outline" onClick={exportRows}>
              <Download size={16} />
              Export CSV
            </button>
            {manager && (
              <button className="ink-button" onClick={() => setEditing({})}>
                <Plus size={17} />
                New product
              </button>
            )}
          </div>
        )}
      </div>
      {staff && (
        <div className="metrics">
          <button onClick={() => navigate('Orders', 'Requested')}>
            <ShoppingBag />
            New requests<strong>{active.length}</strong>
          </button>
          <button onClick={() => navigate('Orders', 'Ready')}>
            <PackageCheck />
            Ready for pickup<strong>{ready.length}</strong>
          </button>
          <button onClick={() => navigate('Inventory', 'Low stock')}>
            <Boxes />
            Low stock · ≤5<strong>{products.filter((p) => p.stock <= 5).length}</strong>
          </button>
          <div>
            <CircleDollarSign />
            Open order value<strong>{money(value)}</strong>
          </div>
        </div>
      )}
      <div className="ops-panel">
        <div className="ops-tools">
          {staff && (
            <nav className="row">
              <button aria-pressed={tab === 'Orders'} onClick={() => navigate('Orders')}>
                <ClipboardList />
                Orders
              </button>
              <button aria-pressed={inventory} onClick={() => navigate('Inventory')}>
                <Boxes />
                Inventory
              </button>
              {manager && (
                <button aria-pressed={tab === 'Activity'} onClick={() => navigate('Activity')}>
                  <History />
                  Activity
                </button>
              )}
            </nav>
          )}
          <div className="row">
            <label className="ops-search">
              <Search size={16} />
              <input
                placeholder={'Search ' + tab.toLowerCase()}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {tab !== 'Activity' && (
              <select aria-label="Filter results" value={filter} onChange={(e) => setFilter(e.target.value)}>
                {(inventory
                  ? ['All', 'Low stock', 'Unlisted']
                  : ['All', 'Requested', 'Ready', 'Collected', 'Cancelled']
                ).map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            )}
          </div>
        </div>
        {!editing && error}
        <div className="result-caption">
          {count} {tab.toLowerCase()} ·{' '}
          {tab === 'Orders'
            ? 'Open orders and recent history'
            : inventory
              ? 'Available stock excludes holds'
              : 'Last 100 events'}
        </div>
        {!count && (
          <div className="no-results">
            <ClipboardList />
            No matching records
          </div>
        )}
        {tab === 'Orders' &&
          filtered.slice(0, limit).map((o) => (
            <article className="ticket" key={o.id}>
              <div>
                <span className={'status ' + o.status}>{o.status}</span>
                <h3>
                  #{o.id.slice(0, 8).toUpperCase()} {staff && ' · ' + o.buyer}
                </h3>
                <small>{new Date(o.created).toLocaleString()}</small>
              </div>
              <div>
                {o.items.map((i) => (
                  <p key={i.id}>
                    {i.quantity} × {i.title}
                  </p>
                ))}
              </div>
              <strong>{money(o.total)}</strong>
              <div className="actions">
                {(o.status === 'Requested' || (staff && o.status === 'Ready')) &&
                  action(o, 'Cancelled', 'Cancel')}
                {staff && o.status === 'Requested' && action(o, 'Ready', 'Mark ready')}
                {staff && o.status === 'Ready' && action(o, 'Collected', 'Collect')}
              </div>
            </article>
          ))}
        {inventory &&
          listings.slice(0, limit).map((p) => (
            <article className="stock-row" key={p.id}>
              <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" onError={imageFallback} />
              <div>
                <h3>{p.title}</h3>
                <small>
                  {p.category} · {p.active ? 'Published' : 'Unlisted'}
                </small>
              </div>
              <strong>{money(p.price * 100)}</strong>
              <span className={'status ' + (p.stock <= 5 ? 'Requested' : 'Ready')}>{p.stock} available</span>
              {manager && (
                <button className="outline" onClick={() => setEditing(p)}>
                  Edit
                </button>
              )}
            </article>
          ))}
        {tab === 'Activity' &&
          events.slice(0, limit).map((h) => (
            <article key={h.id} className="audit">
              <small>{new Date(h.stamp).toLocaleString()}</small>
              <strong>{h.actor}</strong>
              <p>{h.event}</p>
            </article>
          ))}
        {limit < count && (
          <button className="outline more" onClick={() => setLimit(limit + 25)}>
            Show more
          </button>
        )}
      </div>
      {editing && (
        <Overlay title={editing.id ? 'Edit listing' : 'New product'} close={() => setEditing(null)}>
          <form
            className="shop-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const fields = Object.fromEntries(new FormData(e.currentTarget));
              const ok = await send(
                'listings',
                {
                  ...fields,
                  id: editing.id,
                  version: editing.version,
                  stock: Number(fields.stock),
                  cents: Math.round(Number(fields.price) * 100),
                  active: fields.active === 'on',
                },
                'Inventory saved',
              );
              if (ok) {
                setEditing(null);
                navigate('Inventory');
              }
            }}
          >
            <label>
              Product name
              <input required name="title" maxLength={100} defaultValue={editing.title} />
            </label>
            <label>
              Category
              <input required name="category" maxLength={48} defaultValue={editing.category} />
            </label>
            <label>
              Description
              <textarea required name="description" maxLength={1200} defaultValue={editing.description} />
            </label>
            <div className="row">
              <label>
                Price in USD
                <input
                  type="number"
                  required
                  min=".01"
                  max="1000000"
                  step=".01"
                  name="price"
                  defaultValue={editing.price}
                />
              </label>
              <label>
                Available stock
                <input
                  type="number"
                  required
                  min="0"
                  max="1000000"
                  name="stock"
                  defaultValue={editing.stock}
                />
              </label>
            </div>
            <label>
              Image URL
              <input name="imageUrl" defaultValue={editing.imageUrl} placeholder="Optional HTTPS address" />
            </label>
            <label className="row">
              <input type="checkbox" name="active" defaultChecked={editing.active !== 0} />
              Published
            </label>
            {error}
            <button className="ink-button" disabled={busy}>
              Save product
            </button>
          </form>
        </Overlay>
      )}
    </section>
  );
}
