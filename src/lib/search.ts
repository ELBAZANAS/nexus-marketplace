import type { Product } from '../types';

export function matchesProduct(p: Product, query: string) {
  const text = [p.title, p.description, p.sellerName, p.category].join(' ').toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(term => text.includes(term));
}
