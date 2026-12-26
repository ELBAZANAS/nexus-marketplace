import type { CartItem, Order, Product, User } from '../types';
import { StorageService as db } from './storage';

export const cents = (amount: number) => Math.round(amount * 100);

export function matchesProduct(p: Product, query: string) {
  const text = [p.title, p.description, p.sellerName, p.category].join(' ').toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(term => text.includes(term));
}

export function mergeCart(existing: CartItem[], incoming: CartItem[], products: Product[]) {
  const quantities = new Map<string, number>();
  for (const { productId, quantity } of [...existing, ...incoming]) {
    const product = products.find(p => p.id === productId);
    if (!product || product.stock < 1 || !Number.isSafeInteger(quantity) || quantity < 1) continue;
    quantities.set(productId, Math.min(product.stock, (quantities.get(productId) ?? 0) + quantity));
  }
  return Array.from(quantities, ([productId, quantity]) => ({ productId, quantity }));
}

export function claimGuestItems(user: User) {
  if (user.role !== 'buyer') return;
  const cart = db.getCart('guest');
  if (cart.length) {
    db.saveCart(user.id, mergeCart(db.getCart(user.id), cart, db.getProducts()));
    db.clearCart('guest');
  }
  const saved = db.getSaved('guest');
  if (saved.length) {
    db.saveSaved(user.id, [...new Set([...db.getSaved(user.id), ...saved])]);
    db.saveSaved('guest', []);
  }
}

function activeBuyer(id: string) {
  const buyer = db.getCurrentUser();
  if (buyer?.id !== id || buyer.role !== 'buyer' || buyer.status !== 'active') {
    throw new Error('Please sign in with an active buyer account.');
  }
  return buyer;
}

export function checkout(buyerId: string, method: 'balance' | 'card', expected?: CartItem[], quote?: Product[]) {
  const buyer = activeBuyer(buyerId);
  const products = db.getProducts();
  const cart = db.getCart(buyerId);
  if (!cart.length || (expected && JSON.stringify(cart) !== JSON.stringify(expected))) {
    throw new Error('Your cart changed. Please review it before checkout.');
  }

  const seen = new Set<string>();
  let total = 0;
  const items = cart.map(({ productId, quantity }) => {
    const p = products.find(p => p.id === productId);
    if (!p || seen.has(productId) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > p.stock) {
      throw new Error('Item unavailable or invalid quantity. Please review your cart.');
    }
    if (quote && quote.find(item => item.id === productId)?.price !== p.price) {
      throw new Error('A price changed. Please check the updated total.');
    }
    seen.add(productId);
    const line = cents(p.price) * quantity;
    if (!Number.isSafeInteger(line) || line <= 0) throw new Error('Invalid product price.');
    total += line;
    p.stock -= quantity;
    p.unitsSold += quantity;
    p.totalRevenue = (cents(p.totalRevenue) + line) / 100;
    return { productId, quantity, title: p.title, price: p.price, imageUrl: p.imageUrl };
  });

  if (!Number.isSafeInteger(total)) throw new Error('Invalid cart total.');
  if (method === 'balance') {
    const remaining = cents(buyer.balance ?? 0) - total;
    if (!Number.isSafeInteger(remaining) || remaining < 0) {
      throw new Error('Insufficient store credit. Add funds or use a demo card.');
    }
    buyer.balance = remaining / 100;
  }

  const order: Order = {
    id: 'ord-' + crypto.randomUUID(), buyerId, buyerName: buyer.name, items,
    deliveryAddress: localStorage.getItem('eb_delivery_address_' + buyerId) || undefined,
    date: new Date().toISOString(), totalAmount: total / 100, status: 'paid',
    paymentMethod: method === 'balance' ? 'Store credit' : 'Demo card'
  };
  db.commitPurchase(buyer, products, [order, ...db.getOrders()], order, false);
  return order;
}

export function refund(buyerId: string, orderId: string) {
  const buyer = activeBuyer(buyerId);
  const orders = db.getOrders();
  const order = orders.find(o => o.id === orderId && o.buyerId === buyerId);
  if (!order || order.status === 'refunded') throw new Error('This order cannot be refunded.');
  const products = db.getProducts();
  for (const item of order.items) {
    const p = products.find(p => p.id === item.productId);
    if (!p) continue;
    p.stock += item.quantity;
    p.unitsSold = Math.max(0, p.unitsSold - item.quantity);
    p.totalRevenue = Math.max(0, cents(p.totalRevenue) - cents(item.price) * item.quantity) / 100;
  }
  order.status = 'refunded';
  order.refundedAt = new Date().toISOString();
  if (order.paymentMethod === 'Store credit') {
    buyer.balance = (cents(buyer.balance ?? 0) + cents(order.totalAmount)) / 100;
  }
  db.commitPurchase(buyer, products, orders, order, true);
  return order.paymentMethod;
}
