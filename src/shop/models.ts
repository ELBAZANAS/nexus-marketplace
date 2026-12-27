import type { Product } from '../types';

export type Account = { id: string; username: string; role: 'buyer' | 'operator' | 'manager' };
export type Listing = Product & { version: number; active: number };
export type Ticket = {
  id: string;
  buyer: string;
  created: string;
  updated: string;
  total: number;
  status: 'Requested' | 'Ready' | 'Collected' | 'Cancelled';
  items: { id: string; title: string; cents: number; quantity: number }[];
};
export type Snapshot = {
  account: Account | null;
  products: Listing[];
  orders: Ticket[];
  history: { id: number; stamp: string; actor: string; event: string }[];
  store: string;
  pickup: string;
};
