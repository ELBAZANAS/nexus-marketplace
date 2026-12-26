import { useState } from 'react';
import { ArrowRight, ArrowUpDown, Heart, Plus, SearchX, X } from 'lucide-react';
import type { Product } from '../types';
import { matchesProduct } from '../lib/commerce';
import { StorageService } from '../lib/storage';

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
  userId: string;
  savedOnly: boolean;
  reset: () => void;
  onDetails: (product: Product) => void;
  onAdd: (product: Product) => void;
}

export default function Catalog({ products, query, category, onCategory, saved, userId, savedOnly, reset, onDetails, onAdd }: CatalogProps) {
  const [sort, setSort] = useState('Featured');
  const [inStock, setInStock] = useState(false);
  const categories = ['All', ...new Set(products.map(p => p.category))];
  const results = products.filter(p =>
    (!savedOnly || saved.includes(p.id)) && (!inStock || p.stock > 0) &&
    (category === 'All' || p.category === category) && matchesProduct(p, query)
  );
  if (sort === 'Price low to high') results.sort((a, b) => a.price - b.price);
  if (sort === 'Price high to low') results.sort((a, b) => b.price - a.price);
  if (sort === 'Newest first') results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sort === 'Best sellers') results.sort((a, b) => b.unitsSold - a.unitsSold);

  const clear = () => { setSort('Featured'); setInStock(false); reset(); };
  const filtered = savedOnly || !!query.trim() || category !== 'All' || inStock;
  return (
    <section className="storefront">
      {!filtered && (
        <div className="collection">
          <div className="eyebrow"><span /> The Nexus edit</div>
          <h1>Everyday objects.<br /><em>Considered design.</em></h1>
          <button className="ink-button" onClick={() => document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' })}>
            Shop collection <ArrowRight size={17} />
          </button>
        </div>
      )}
      <nav id="collection" aria-label="Categories" className="categories">
        {categories.map(c => (
          <button key={c} aria-pressed={category === c} onClick={() => onCategory(c)}>
            {c === 'All' ? 'All products' : c}
          </button>
        ))}
      </nav>
      <div className="results-bar">
        <h2>{savedOnly ? 'Saved items' : query.trim() ? 'Search results' : category === 'All' ? 'Explore products' : category}
          <span aria-live="polite">{results.length}</span>
        </h2>
        <div className="filters">
          {filtered && <button onClick={clear}><X size={15} />Clear filters</button>}
          <label><input type="checkbox" checked={inStock} onChange={e => setInStock(e.target.checked)} />In stock</label>
          <label className="sort">
            <ArrowUpDown size={15} />
            <select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)}>
              {['Featured', 'Newest first', 'Best sellers', 'Price low to high', 'Price high to low'].map(label => <option key={label}>{label}</option>)}
            </select>
          </label>
        </div>
      </div>
      {!results.length && <div className="no-results">
        <SearchX size={32} />
        <h2>{savedOnly && !saved.length ? 'No saved items yet' : 'No matching products'}</h2>
        <p>{savedOnly && !saved.length ? 'Tap the heart on a product to save it here.' : 'Try another search or clear your filters.'}</p>
        <button className="ink-button" onClick={clear}>See all products</button>
      </div>}
      <div className="product-grid">
        {results.map((p, index) => {
          const liked = saved.includes(p.id);
          return (
            <article key={p.id}>
              <button className="product-photo" aria-label={'View ' + p.title} onClick={() => onDetails(p)}>
                <img src={p.imageUrl} alt={p.title} loading={index < 8 ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={imageFallback} />
                {!p.stock && <span>Sold out</span>}
              </button>
              <button aria-label={(liked ? 'Unsave ' : 'Save ') + p.title} className="favorite" aria-pressed={liked}
                onClick={() => StorageService.saveSaved(userId, liked ? saved.filter(id => id !== p.id) : [...saved, p.id])}>
                <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
              </button>
              <div className="product-meta">
                <div>
                  <p>{p.sellerName}</p>
                  <button onClick={() => onDetails(p)}>{p.title}</button>
                  <strong>${p.price.toFixed(2)}</strong>
                </div>
                <button className="quick-add" title="Add to cart" aria-label={'Add ' + p.title + ' to cart'}
                  id={'add-cart-btn-' + p.id} disabled={!p.stock} onClick={() => onAdd(p)}>
                  <Plus size={18} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
