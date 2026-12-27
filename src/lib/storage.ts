import { INITIAL_PRODUCTS } from './products';
/**
 * @license
 * SPDX-License-Identifier: LicenseRef-Nexus-Noncommercial
 */

import { User, Product, Order, SystemActivity } from '../types';

// Pre-configured Users
const INITIAL_USERS: User[] = [
  {
    id: 'u-admin',
    username: 'admin',
    password: 'admin123',
    role: 'admin',
    status: 'active',
    name: 'Built-in Administrator',
    email: 'admin@nexus.example',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'u-seller1',
    username: 'alpha_seller',
    password: 'password123',
    role: 'seller',
    status: 'active',
    name: 'Alpha Electronics & Gear',
    email: 'sales@alpha.example',
    storeName: 'Alpha Tech & Gear',
    createdAt: '2026-01-10T12:00:00.000Z'
  },
  {
    id: 'u-seller2',
    username: 'nordic_living',
    password: 'password123',
    role: 'seller',
    status: 'active',
    name: 'Nordic Designs Co.',
    email: 'info@nordic.example',
    storeName: 'Nordic Minimalist Living',
    createdAt: '2026-02-15T09:30:00.000Z'
  },
  {
    id: 'u-buyer1',
    username: 'alex_buyer',
    password: 'password123',
    role: 'buyer',
    status: 'active',
    name: 'Alex Johnson',
    email: 'alex.j@example.com',
    balance: 1500, // Virtual starting balance
    createdAt: '2026-03-01T15:45:00.000Z'
  },
  {
    id: 'u-buyer2',
    username: 'jane_shopper',
    password: 'password123',
    role: 'buyer',
    status: 'active',
    name: 'Jane Smith',
    email: 'jane.smith@example.com',
    balance: 850,
    createdAt: '2026-03-05T11:20:00.000Z'
  }
];

// Pre-configured Products
// Pre-configured Orders
const INITIAL_ORDERS: Order[] = [
  {
    id: 'ord-1001',
    buyerId: 'u-buyer1',
    buyerName: 'Alex Johnson',
    date: '2026-05-10T14:32:00.000Z',
    items: [
      {
        productId: 'p-1',
        title: 'Minimalist Leather Watch',
        price: 349.99,
        quantity: 1,
        imageUrl: '/catalog/p-1.webp'
      },
      {
        productId: 'p-4',
        title: 'Sport Running Shoes',
        price: 89.95,
        quantity: 2,
        imageUrl: '/catalog/p-4.webp'
      }
    ],
    totalAmount: 529.89,
    paymentMethod: 'Store credit'
  },
  {
    id: 'ord-1002',
    buyerId: 'u-buyer2',
    buyerName: 'Jane Smith',
    date: '2026-06-02T10:15:00.000Z',
    items: [
      {
        productId: 'p-2',
        title: 'Wireless Headphones',
        price: 199.50,
        quantity: 1,
        imageUrl: '/catalog/p-2.webp'
      },
      {
        productId: 'p-5',
        title: 'Glass Teapot',
        price: 38.00,
        quantity: 1,
        imageUrl: '/catalog/p-5.webp'
      }
    ],
    totalAmount: 237.50,
    paymentMethod: 'Demo card'
  },
  {
    id: 'ord-1003',
    buyerId: 'u-buyer1',
    buyerName: 'Alex Johnson',
    date: '2026-06-12T16:45:00.000Z',
    items: [
      {
        productId: 'p-3',
        title: 'Ergonomic Oak Desk',
        price: 449.00,
        quantity: 1,
        imageUrl: '/catalog/p-3.webp'
      }
    ],
    totalAmount: 449.00,
    paymentMethod: 'Store credit'
  }
];

const SEED_VERSION = '2';

function simpleHash(str: string) {
  let hash = 0;
  for (let idx = 0; idx < str.length; idx++) {
    hash = str.charCodeAt(idx) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

function buildSeedCatalog() {
  const ordersList: Order[] = [...INITIAL_ORDERS];
  const buyers = [
    { id: 'u-buyer1', name: 'Alex Johnson' },
    { id: 'u-buyer2', name: 'Jane Smith' }
  ];

  INITIAL_PRODUCTS.forEach((product, productIndex) => {
    for (let i = 0; i < 2; i++) {
      const quantity = (simpleHash(product.id + i) % 2) + 1;
      const createdAt = new Date(product.createdAt || '2026-01-10T00:00:00.000Z');
      const orderDate = new Date(createdAt.getTime() + (4 + (simpleHash(product.id + '-' + i) % 36)) * 86400000);
      const buyer = buyers[(simpleHash(product.id + '-buyer-' + i) + productIndex) % buyers.length];
      ordersList.push({
        id: `ord-hist-${product.id.slice(2)}-${i}`,
        buyerId: buyer.id,
        buyerName: buyer.name,
        date: orderDate.toISOString(),
        items: [{
          productId: product.id,
          title: product.title,
          price: product.price,
          quantity,
          imageUrl: product.imageUrl
        }],
        totalAmount: Number((product.price * quantity).toFixed(2)),
        paymentMethod: i % 2 === 0 ? 'Store credit' : 'Demo card',
        status: 'paid'
      });
    }
  });

  const totals = new Map<string, { units: number; revenue: number }>();
  ordersList.forEach((order) => {
    order.items.forEach((item) => {
      const current = totals.get(item.productId) || { units: 0, revenue: 0 };
      current.units += item.quantity;
      current.revenue += item.price * item.quantity;
      totals.set(item.productId, current);
    });
  });

  const products = INITIAL_PRODUCTS.map((product) => {
    const stat = totals.get(product.id);
    if (!stat) return { ...product, unitsSold: 0, totalRevenue: 0 };
    return {
      ...product,
      unitsSold: stat.units,
      totalRevenue: Number(stat.revenue.toFixed(2))
    };
  });

  ordersList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return { products, ordersList };
}

// Upgrade only original demo photos. Keep account data and seller-edited images intact.
const originalPhotos = [
  'photo-1523275335684-37898b6baf30',
  'photo-1505740420928-5e560c06d30e',
  'photo-1513694203232-719a280e022f',
  'photo-1542291026-7eec264c27ff',
  'photo-1576092768241-dec231879fc3',
  'photo-1584622650111-993a426fbf0a',
  'photo-1587829741301-dc798b83add3',
  'photo-1547949003-9792a18a2601',
  'photo-1618005182384-a83a8bd57fbe',
  'photo-1495474472287-4d71bcdd2085',
  'photo-1608043152269-423dbba4e7e1',
  'photo-1590483736148-3c1a5e71bc34',
  'photo-1569003339405-ea396a5a8a90',
  'photo-1553062407-98eeb64c6a62',
  'photo-1580301762395-21ce84d00bc6',
  'photo-1602872030219-cbf046a6f196',
  'photo-1565026057447-bc90a3dceb87',
  'photo-1514228742587-6b1558fcca3d',
  'photo-1527443224154-c4a3942d3acf',
  'photo-1509343256512-d77a5cb3791b',
  'photo-1583394838336-acd977736f90',
  'photo-1603006905003-be475563bc59',
  'photo-1627123424574-724758594e93',
  'photo-1578500494198-246f612d3b3d',
  'photo-1511556532299-8f662fc26c06',
  'photo-1595225476474-87563907a212',
  'photo-1596461404969-9ae70f2830c1'
];

function upgradePhotos() {
  if (localStorage.getItem('eb_catalog_art') === '1') return;
  const update = (id: string, url: string) => {
    const photo = originalPhotos[Number(id.slice(2)) - 1];
    return photo && url?.startsWith('https://images.unsplash.com/' + photo + '?')
      ? '/catalog/' + id + '.webp' : url;
  };
  const products: Product[] = JSON.parse(localStorage.getItem('eb_products')!);
  const orders: Order[] = JSON.parse(localStorage.getItem('eb_orders')!);
  products.forEach(p => p.imageUrl = update(p.id, p.imageUrl));
  orders.forEach(o => o.items.forEach(i => i.imageUrl = update(i.productId, i.imageUrl)));
  localStorage.setItem('eb_products', JSON.stringify(products));
  localStorage.setItem('eb_orders', JSON.stringify(orders));
  localStorage.setItem('eb_catalog_art', '1');
}

export function initializeStorage() {
  if (localStorage.getItem('eb_seed_version') !== SEED_VERSION) {
    localStorage.removeItem('eb_users');
    localStorage.removeItem('eb_products');
    localStorage.removeItem('eb_orders');
    localStorage.removeItem('eb_activities');
  }

  if (!localStorage.getItem('eb_users')) {
    localStorage.setItem('eb_users', JSON.stringify(INITIAL_USERS));
  }

  if (!localStorage.getItem('eb_orders') || !localStorage.getItem('eb_products')) {
    const seeded = buildSeedCatalog();
    localStorage.setItem('eb_products', JSON.stringify(seeded.products));
    localStorage.setItem('eb_orders', JSON.stringify(seeded.ordersList));
  }

  // Pre-configured Actions
  if (!localStorage.getItem('eb_activities')) {
    const activitiesList: SystemActivity[] = [];

    // Register initial users
    activitiesList.push({
      id: 'act-init-1',
      userId: 'u-admin',
      userName: 'Built-in Administrator',
      userRole: 'admin',
      action: 'Register',
      details: 'Administrator account established during system bootstrap.',
      timestamp: '2026-01-01T00:00:00.000Z'
    });
    activitiesList.push({
      id: 'act-init-2',
      userId: 'u-seller1',
      userName: 'Alpha Tech & Gear',
      userRole: 'seller',
      action: 'Register',
      details: 'Retailer account activated and store "Alpha Tech & Gear" initialized.',
      timestamp: '2026-01-10T12:00:00.000Z'
    });
    activitiesList.push({
      id: 'act-init-3',
      userId: 'u-seller2',
      userName: 'Nordic Minimalist Living',
      userRole: 'seller',
      action: 'Register',
      details: 'Retailer account activated and store "Nordic Minimalist Living" initialized.',
      timestamp: '2026-02-15T09:30:00.000Z'
    });
    activitiesList.push({
      id: 'act-init-4',
      userId: 'u-buyer1',
      userName: 'Alex Johnson',
      userRole: 'buyer',
      action: 'Register',
      details: 'Customer profile completed. Welcome credits of $1,500.00 loaded.',
      timestamp: '2026-03-01T15:45:00.000Z'
    });
    activitiesList.push({
      id: 'act-init-5',
      userId: 'u-buyer2',
      userName: 'Jane Smith',
      userRole: 'buyer',
      action: 'Register',
      details: 'Customer profile completed. Welcome credits of $850.00 loaded.',
      timestamp: '2026-03-05T11:20:00.000Z'
    });

    // List some product activities
    const prods: Product[] = JSON.parse(localStorage.getItem('eb_products') || '[]');
    prods.forEach((p) => {
      activitiesList.push({
        id: `act-init-p-${p.id}`,
        userId: p.sellerId,
        userName: p.sellerName,
        userRole: 'seller',
        action: 'List Product',
        details: `Published product listing: "${p.title}" in category "${p.category}" for $${p.price.toFixed(2)}.`,
        timestamp: p.createdAt || '2026-01-12T14:00:00.000Z'
      });
    });

    // Order purchase activities
    const ords: Order[] = JSON.parse(localStorage.getItem('eb_orders') || '[]');
    ords.forEach((o, idx) => {
      o.items.forEach((item, itIdx) => {
        activitiesList.push({
          id: `act-init-o-${o.id}-${itIdx}-${idx}`,
          userId: o.buyerId,
          userName: o.buyerName,
          userRole: 'buyer',
          action: 'Purchase',
          details: `Purchased ${item.quantity}x "${item.title}" for a total of $${(item.price * item.quantity).toFixed(2)}.`,
          timestamp: o.date
        });
      });
    });

    // Sort descending chronologically
    activitiesList.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    localStorage.setItem('eb_activities', JSON.stringify(activitiesList));
  }

  upgradePhotos();
  localStorage.setItem('eb_seed_version', SEED_VERSION);
}

// Low-level helper to trigger storage events for cross-component re-renders
const notifyStorageChange = () => {
  window.dispatchEvent(new Event('storage'));
};

export const StorageService = {
  getUsers(): User[] {
    initializeStorage();
    return JSON.parse(localStorage.getItem('eb_users') || '[]');
  },

  saveUsers(users: User[]) {
    localStorage.setItem('eb_users', JSON.stringify(users));
    notifyStorageChange();
  },

  getActivities(): SystemActivity[] {
    initializeStorage();
    return JSON.parse(localStorage.getItem('eb_activities') || '[]');
  },

  saveActivities(activities: SystemActivity[]) {
    localStorage.setItem('eb_activities', JSON.stringify(activities));
    notifyStorageChange();
  },

  logActivity(userId: string, userName: string, userRole: any, action: string, details: string) {
    const activities = this.getActivities();
    const newActivity: SystemActivity = {
      id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      userId,
      userName,
      userRole,
      action,
      details,
      timestamp: new Date().toISOString()
    };
    activities.unshift(newActivity);
    this.saveActivities(activities);
  },

  updateUser(user: User) {
    const users = this.getUsers();
    const index = users.findIndex(u => u.id === user.id);
    if (index !== -1) {
      users[index] = user;
      this.saveUsers(users);
    }
  },

  getProducts(): Product[] {
    initializeStorage();
    return JSON.parse(localStorage.getItem('eb_products') || '[]');
  },

  saveProducts(products: Product[]) {
    localStorage.setItem('eb_products', JSON.stringify(products));
    notifyStorageChange();
  },

  updateProduct(product: Product) {
    const products = this.getProducts();
    const index = products.findIndex(p => p.id === product.id);
    if (index !== -1) {
      products[index] = product;
    } else {
      products.push(product);
    }
    this.saveProducts(products);
  },

  deleteProduct(productId: string) {
    const products = this.getProducts();
    const updated = products.filter(p => p.id !== productId);
    this.saveProducts(updated);
  },

  getOrders(): Order[] {
    initializeStorage();
    return JSON.parse(localStorage.getItem('eb_orders') || '[]');
  },

  saveOrders(orders: Order[]) {
    localStorage.setItem('eb_orders', JSON.stringify(orders));
    notifyStorageChange();
  },

  addOrder(order: Order) {
    const orders = this.getOrders();
    orders.unshift(order); // Put new orders at top
    this.saveOrders(orders);
  },

  getCurrentUser(): User | null {
    const stored = localStorage.getItem('eb_current_user');
    if (!stored) return null;
    try {
      const parsed = JSON.parse(stored) as User;
      // Refresh current user credentials in case they were modified/disabled by admin
      const allUsers = this.getUsers();
      const freshUser = allUsers.find(u => u.id === parsed.id);
      return freshUser || null;
    } catch {
      return null;
    }
  },

  setCurrentUser(user: User | null) {
    if (user) {
      localStorage.setItem('eb_current_user', JSON.stringify({ id: user.id }));
    } else {
      localStorage.removeItem('eb_current_user');
    }
    notifyStorageChange();
  },

  getSaved(userId: string): string[] {
    return JSON.parse(localStorage.getItem('eb_saved_' + userId) || '[]');
  },

  saveSaved(userId: string, ids: string[]) {
    localStorage.setItem('eb_saved_' + userId, JSON.stringify(ids));
    notifyStorageChange();
  },

  // Stage one complete transaction before notifying React. Restore prior keys on quota errors.
  commitPurchase(buyer: User, products: Product[], orders: Order[], order: Order, refunded: boolean) {
    const activities = this.getActivities();
    activities.unshift({
      id: 'act-' + crypto.randomUUID(), userId: buyer.id, userName: buyer.name, userRole: 'buyer',
      action: refunded ? 'Refund' : 'Purchase',
      details: order.items.map(i => i.quantity + ' × ' + i.title).join(', ') +
        ' · $' + order.totalAmount.toFixed(2) + ' · ' + order.paymentMethod,
      timestamp: new Date().toISOString()
    });
    const changes: Record<string, string | null> = {
      eb_orders: JSON.stringify(orders), eb_products: JSON.stringify(products),
      eb_users: JSON.stringify(this.getUsers().map(u => u.id === buyer.id ? buyer : u)),
      eb_activities: JSON.stringify(activities)
    };
    if (!refunded) changes['eb_cart_' + buyer.id] = null;
    const backup: [string, string | null][] = [];
    try {
      for (const [key, value] of Object.entries(changes)) {
        const previous = localStorage.getItem(key);
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
        backup.push([key, previous]);
      }
    } catch {
      for (const [key, value] of backup.reverse()) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
      throw new Error('Cannot save this order. Please free up browser storage and try again.');
    }
    notifyStorageChange();
  },

  getCart(userId: string): { productId: string; quantity: number }[] {
    const key = `eb_cart_${userId}`;
    return JSON.parse(localStorage.getItem(key) || '[]');
  },

  saveCart(userId: string, cart: { productId: string; quantity: number }[]) {
    const key = `eb_cart_${userId}`;
    localStorage.setItem(key, JSON.stringify(cart));
    notifyStorageChange();
  },

  clearCart(userId: string) {
    const key = `eb_cart_${userId}`;
    localStorage.removeItem(key);
    notifyStorageChange();
  }
};
