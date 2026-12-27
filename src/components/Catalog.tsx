import { useState } from 'react';
import { SlidersHorizontal, Check, ArrowUpDown, Columns2, Heart, Plus, SearchX, X } from 'lucide-react';
import type { Product } from '../types';
import { matchesProduct } from '../lib/search';
import Showcase from './Showcase';
import Overlay from './Overlay';

export function imageFallback(event: React.SyntheticEvent<HTMLImageElement>) {
  const image = event.currentTarget;
  if (image.getAttribute('src') !== '/placeholder.svg') image.src = '/placeholder.svg';
}

interface CatalogProps {
  products: Product[];
  query: string;
  category: string;
  onCategory: (category: string) => void;
  saved: string[];
  onSave: (ids: string[]) => void;
  savedOnly: boolean;
  reset: () => void;
  onDetails: (product: Product) => void;
  onAdd: (product: Product) => void;
}

export default function Catalog({
  products,
  query,
  category,
  onCategory,
  saved,
  onSave,
  savedOnly,
  reset,
  onDetails,
  onAdd,
}: CatalogProps) {
  const [collection, setCollection] = useState<{ label: string; ids: string[] }>();
  const [sort, setSort] = useState('Featured');
  const [inStock, setInStock] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [filters, setFilters] = useState(false);
  const [store, setStore] = useState('');
  const [max, setMax] = useState('');
  const [min, setMin] = useState('');
  const chosen = products.filter((p) => compare.includes(p.id));
  const stores = [...new Set(products.map((p) => p.sellerName))];
  const categories = ['All', ...new Set(products.map((p) => p.category))];
  const results = products.filter(
    (p) =>
      (!collection || query.trim() || collection.ids.includes(p.id)) &&
      (!store || p.sellerName === store) &&
      (!max || p.price <= Number(max)) &&
      p.price >= Number(min) &&
      (!savedOnly || saved.includes(p.id)) &&
      (!inStock || p.stock > 0) &&
      (category === 'All' || p.category === category) &&
      matchesProduct(p, query),
  );
  if (sort === 'Price low to high') results.sort((a, b) => a.price - b.price);
  if (sort === 'Price high to low') results.sort((a, b) => b.price - a.price);
  if (sort === 'Newest first') results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sort === 'Best sellers') results.sort((a, b) => b.unitsSold - a.unitsSold);

  const clear = () => {
    setCollection(undefined);
    setMax('');
    setMin('');
    setStore('');
    setSort('Featured');
    setInStock(false);
    reset();
  };
  const filtered =
    !!collection || savedOnly || !!query.trim() || category !== 'All' || inStock || !!max || !!min || !!store;
  return (
    <section className="storefront">
      {!filtered && (
        <Showcase
          products={products}
          open={onDetails}
          browse={(label, ids) => {
            setCollection({ label, ids });
            window.scrollTo(0, 0);
          }}
        />
      )}
      <nav id="collection" aria-label="Categories" className="categories">
        {categories.map((c) => (
          <button
            key={c}
            aria-pressed={!collection && category === c}
            onClick={() => {
              setCollection(undefined);
              onCategory(c);
            }}
          >
            {c === 'All' ? 'All products' : c}
          </button>
        ))}
      </nav>
      <div className="results-bar">
        <h2>
          {savedOnly
            ? 'Saved items'
            : query.trim()
              ? 'Search results'
              : collection
                ? collection.label
                : category === 'All'
                  ? 'Explore products'
                  : category}
          <span aria-live="polite">{results.length}</span>
        </h2>
        <div className="filters">
          {filtered && (
            <button onClick={clear}>
              <X size={15} />
              Clear filters
            </button>
          )}
          <label>
            <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />
            In stock
          </label>
          <button className="refine" onClick={() => setFilters(!filters)} aria-expanded={filters}>
            <SlidersHorizontal size={15} />
            Filters
          </button>
          <label className="sort">
            <ArrowUpDown size={15} />
            <select aria-label="Sort products" value={sort} onChange={(e) => setSort(e.target.value)}>
              {['Featured', 'Newest first', 'Best sellers', 'Price low to high', 'Price high to low'].map(
                (label) => (
                  <option key={label}>{label}</option>
                ),
              )}
            </select>
          </label>
        </div>
      </div>
      {filters && (
        <div className="refinements">
          <label>
            Minimum price
            <input
              type="number"
              min="0"
              placeholder="$0"
              value={min}
              onChange={(e) => setMin(e.target.value)}
            />
          </label>
          <label>
            Maximum price
            <input
              type="number"
              min="0"
              placeholder="Any"
              value={max}
              onChange={(e) => setMax(e.target.value)}
            />
          </label>
          {stores.length > 1 && (
            <label>
              Store
              <select value={store} onChange={(e) => setStore(e.target.value)}>
                <option value="">All stores</option>
                {stores.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          <button onClick={() => setFilters(false)}>Done</button>
        </div>
      )}
      {!results.length && (
        <div className="no-results">
          <SearchX size={32} />
          <h2>{savedOnly && !saved.length ? 'No saved items yet' : 'No matching products'}</h2>
          <p>
            {savedOnly && !saved.length
              ? 'Tap the heart on a product to save it here.'
              : 'Try another search or clear your filters.'}
          </p>
          <button className="ink-button" onClick={clear}>
            See all products
          </button>
        </div>
      )}
      <div className="product-grid" key={[category, sort, savedOnly, inStock].join()}>
        {results.map((p, index) => {
          const liked = saved.includes(p.id);
          return (
            <article key={p.id} style={{ animationDelay: Math.min(index, 7) * 38 + 'ms' }}>
              <button className="product-photo" aria-label={'View ' + p.title} onClick={() => onDetails(p)}>
                <img
                  src={p.imageUrl}
                  alt={p.title}
                  loading={index < 4 ? 'eager' : 'lazy'}
                  referrerPolicy="no-referrer"
                  onError={imageFallback}
                />
                {!p.stock && <span>Sold out</span>}
              </button>
              <button
                aria-label={(liked ? 'Unsave ' : 'Save ') + p.title}
                className="favorite"
                aria-pressed={liked}
                onClick={() => onSave(liked ? saved.filter((id) => id !== p.id) : [...saved, p.id])}
              >
                <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
              </button>
              <button
                className="compare-pick"
                aria-pressed={compare.includes(p.id)}
                disabled={chosen.length >= 3 && !compare.includes(p.id)}
                aria-label={'Compare ' + p.title}
                onClick={() =>
                  setCompare(
                    compare.includes(p.id)
                      ? compare.filter((id) => id !== p.id)
                      : [...chosen.map((p) => p.id), p.id],
                  )
                }
              >
                {compare.includes(p.id) ? <Check size={15} /> : <Columns2 size={15} />} <span>Compare</span>
              </button>
              <div className="product-meta">
                <div>
                  <p>{p.sellerName}</p>
                  <button onClick={() => onDetails(p)}>{p.title}</button>
                  <strong>${p.price.toFixed(2)}</strong>
                </div>
                <button
                  className="quick-add"
                  title="Add to cart"
                  aria-label={'Add ' + p.title + ' to cart'}
                  id={'add-cart-btn-' + p.id}
                  disabled={!p.stock}
                  onClick={() => onAdd(p)}
                >
                  <Plus size={18} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {chosen.length > 0 && (
        <div className="compare-bar">
          {chosen.map((p) => (
            <button
              key={p.id}
              aria-label={'Remove ' + p.title}
              onClick={() => setCompare(compare.filter((i) => i !== p.id))}
            >
              <img src={p.imageUrl} alt="" referrerPolicy="no-referrer" onError={imageFallback} />
            </button>
          ))}
          <button disabled={chosen.length < 2} onClick={() => setShowCompare(true)}>
            {chosen.length < 2 ? 'Pick one more' : 'Compare (' + chosen.length + ')'}
          </button>
          <button aria-label="Clear comparison" onClick={() => setCompare([])}>
            <X size={17} />
          </button>
        </div>
      )}
      {showCompare && (
        <Overlay title="Compare products" wide close={() => setShowCompare(false)}>
          <div className="compare-columns">
            {chosen.map((p) => (
              <section key={p.id}>
                <img src={p.imageUrl} alt={p.title} referrerPolicy="no-referrer" onError={imageFallback} />
                <h3>{p.title}</h3>
                <strong>${p.price.toFixed(2)}</strong>
                <p>{p.sellerName}</p>
                <p>{p.stock} in stock</p>
                <button
                  className="ink-button"
                  disabled={!p.stock}
                  onClick={() => {
                    setShowCompare(false);
                    onAdd(p);
                  }}
                >
                  Add to cart
                </button>
                <p>{p.description}</p>
              </section>
            ))}
          </div>
        </Overlay>
      )}
    </section>
  );
}
