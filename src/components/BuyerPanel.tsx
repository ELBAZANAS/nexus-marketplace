/**
 * @license
 * SPDX-License-Identifier: LicenseRef-Nexus-Noncommercial
 */

import React, { useState, useEffect } from 'react';
import { User, Product, Order, CartItem } from '../types';
import { checkout, refund, mergeCart, cents } from '../lib/commerce';
import Catalog, { imageFallback } from './Catalog';
import { StorageService } from '../lib/storage';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  CheckCircle,
  Coins,
  AlertCircle,
  ArrowRight,
  ShoppingBag,
  Clock,
  X,
  User as UserIcon
} from 'lucide-react';

interface BuyerPanelProps {
  resetCount:number;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  savedOnly: boolean;
  setSavedOnly: (value: boolean) => void;
  currentUser: User | null;
  onRefreshUser: () => void;
  addFundsTriggerCount: number; // to trigger fund add popup
  onSignInPrompt: () => void;
  activeTab: 'catalog' | 'profile';
  onNavigateToTab: (tab: 'catalog' | 'profile') => void;
}

export default function BuyerPanel({
  currentUser,
  onRefreshUser,
  addFundsTriggerCount,
  onSignInPrompt,
  activeTab,
  resetCount, onNavigateToTab, searchQuery, setSearchQuery, savedOnly, setSavedOnly
}: BuyerPanelProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [pastOrders, setPastOrders] = useState<Order[]>([]);

  // Detailed Modal details for Product
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Checkout virtual payment states
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'details' | 'processing' | 'success'>('details');
  const [paymentMethod, setPaymentMethod] = useState<'balance' | 'card'>('balance');
  const simulatedCardNumber = '4111 2222 3333 4444';
  const [simulatedCardName, setSimulatedCardName] = useState(currentUser?.name || 'GUEST CUSTOMER');
  const [checkoutError, setCheckoutError] = useState('');

  // Wallet top-up states
  const [isAddFundsModalOpen, setIsAddFundsModalOpen] = useState(false);
  const [fundsToAdd, setFundsToAdd] = useState(250);

  // Profile modification states
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [infoSuccessMsg, setInfoSuccessMsg] = useState('');

  // Add bank card states
  const [newCardNumber, setNewCardNumber] = useState('');
  const [newCardholder, setNewCardholder] = useState('');
  const [newCardExp, setNewCardExp] = useState('');
  const [newCardProvider, setNewCardProvider] = useState<'visa' | 'mastercard' | 'amex' | 'discover'>('visa');
  const [cardSuccessMsg, setCardSuccessMsg] = useState('');

  // Sync profile update inputs whenever user switches or enters
  useEffect(() => {
    if (currentUser) {
      setEditName(currentUser.name);
      setEditEmail(currentUser.email);
      setEditUsername(currentUser.username);
      setEditPassword('');
    }
  }, [currentUser?.id, currentUser?.name, currentUser?.username, currentUser?.email]);

  // Sync card name if user logs in
  useEffect(() => {
    setSimulatedCardName(currentUser?.name || 'GUEST CUSTOMER');
  }, [currentUser?.id, currentUser?.name, currentUser?.username, currentUser?.email]);

  const loadData = () => {
    const catalog = StorageService.getProducts();
    setProducts(catalog);
    setSelectedProduct(old => old ? catalog.find(p => p.id === old.id) ?? null : null);
    const id = currentUser?.id || 'guest';
    const original = StorageService.getCart(id);
    const available = mergeCart([], original, catalog);
    if (JSON.stringify(available) !== JSON.stringify(original)) StorageService.saveCart(id, available);
    setCart(available);
    setSaved(StorageService.getSaved(id));

    // Load only orders belonging to *this* buyer
    const allOrders = StorageService.getOrders();
    const buyerOrders = currentUser ? allOrders.filter(o => o.buyerId === currentUser.id) : [];
    setPastOrders(buyerOrders);
  };

  useEffect(() => {
    loadData();
    if (currentUser && sessionStorage.getItem('resume-cart') === currentUser.id) {
      sessionStorage.removeItem('resume-cart');
      setShowCartDrawer(true);
    }
    // Re-load on core updates
    const handleStorageChange = () => loadData();
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [currentUser?.id]);

  // Dispatch state changes for the cart drawer so other overlays (like AI Agent) can move dynamically
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('nexus-cart-drawer-state-change', { detail: { open: showCartDrawer } }));
  }, [showCartDrawer]);

  // Custom Event Listeners to receive real-time queries/interactions from the Nexus AI Agent Chat
  useEffect(() => {
    const handleSearchEvent = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && typeof customEvent.detail.query === 'string') {
        setSavedOnly(false);
        setSearchQuery(customEvent.detail.query);
        setSelectedCategory('All');
        onNavigateToTab('catalog');
      }
    };
    const handleCategoryEvent = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && typeof customEvent.detail.category === 'string') {
        setSelectedCategory(customEvent.detail.category);
        setSearchQuery('');
        onNavigateToTab('catalog');
      }
    };
    const handleCartDrawerEvent = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && typeof customEvent.detail.open === 'boolean') {
        setShowCartDrawer(customEvent.detail.open);
      }
    };

    window.addEventListener('nexus-search', handleSearchEvent);
    window.addEventListener('nexus-category', handleCategoryEvent);
    window.addEventListener('nexus-cart-drawer', handleCartDrawerEvent);
    return () => {
      window.removeEventListener('nexus-search', handleSearchEvent);
      window.removeEventListener('nexus-category', handleCategoryEvent);
      window.removeEventListener('nexus-cart-drawer', handleCartDrawerEvent);
    };
  }, [onNavigateToTab]);

  const lastTrigger = React.useRef(addFundsTriggerCount);
  useEffect(() => {
    if (addFundsTriggerCount > lastTrigger.current && currentUser) {
      onNavigateToTab('profile');
      setIsAddFundsModalOpen(true);
    }
    lastTrigger.current = addFundsTriggerCount;
  }, [addFundsTriggerCount, currentUser]);

  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.getElementById('auth-root')) return;
      if (isCheckoutModalOpen) {
        if (paymentStep !== 'processing') setIsCheckoutModalOpen(false);
      } else if (isAddFundsModalOpen) setIsAddFundsModalOpen(false);
      else if (selectedProduct) setSelectedProduct(null);
      else setShowCartDrawer(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [isCheckoutModalOpen, isAddFundsModalOpen, paymentStep, selectedProduct]);

  // Calculate cart counts
  const totalCartItems = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = cart.reduce((acc, item) => {
    const p = products.find(prod => prod.id === item.productId);
    return acc + (p ? p.price * item.quantity : 0);
  }, 0);

  // Cart operations
  const handleAddToCart = (product: Product, quantityToAdd = 1) => {
    if (product.stock <= 0) {
      alert('This product is currently sold out and cannot be added to your cart.');
      return;
    }

    const updatedCart = cart.map(item => ({ ...item }));
    const existingIndex = updatedCart.findIndex(item => item.productId === product.id);

    if (existingIndex !== -1) {
      const nextQuantity = updatedCart[existingIndex].quantity + quantityToAdd;
      if (nextQuantity > product.stock) {
        alert(`Sorry, only ${product.stock} units are currently available.`);
        updatedCart[existingIndex].quantity = product.stock;
      } else {
        updatedCart[existingIndex].quantity = nextQuantity;
      }
    } else {
      updatedCart.push({ productId: product.id, quantity: Math.min(quantityToAdd, product.stock) });
    }

    setCart(updatedCart);
    StorageService.saveCart(currentUser?.id || 'guest', updatedCart);

    // Short visual cue
    setShowCartDrawer(true);
  };

  const handleUpdateQuantity = (productId: string, delta: number) => {
    const targetProduct = products.find(p => p.id === productId);
    if (!targetProduct) return;

    const updatedCart = cart.map(item => {
      if (item.productId === productId) {
        const nextQuantity = item.quantity + delta;
        if (nextQuantity <= 0) return null;
        if (nextQuantity > targetProduct.stock) {
          alert(`Sorry, maximum available stock is ${targetProduct.stock} units.`);
          return { ...item, quantity: targetProduct.stock };
        }
        return { ...item, quantity: nextQuantity };
      }
      return item;
    }).filter(Boolean) as CartItem[];

    setCart(updatedCart);
    StorageService.saveCart(currentUser?.id || 'guest', updatedCart);
  };

  const handleRemoveFromCart = (productId: string) => {
    const updated = cart.filter(item => item.productId !== productId);
    setCart(updated);
    StorageService.saveCart(currentUser?.id || 'guest', updated);
  };

  // Fund virtual wallet top up execution
  const handleAddFundsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setIsAddFundsModalOpen(false);
      onSignInPrompt();
      return;
    }
    if (!Number.isFinite(fundsToAdd) || fundsToAdd <= 0) return;

    const allUsers = StorageService.getUsers();
    const myProfileIndex = allUsers.findIndex(u => u.id === currentUser.id);

    if (myProfileIndex !== -1) {
      const updatedBalance = (cents(allUsers[myProfileIndex].balance ?? 0) + cents(fundsToAdd)) / 100;
      allUsers[myProfileIndex].balance = updatedBalance;
      StorageService.saveUsers(allUsers);

      // Update local storage context
      StorageService.setCurrentUser(allUsers[myProfileIndex]);
      onRefreshUser();
    }

    setIsAddFundsModalOpen(false);
  };

  // Virtual Payment Submission
  const handleLaunchCheckout = () => {
    if (!currentUser) {
      onSignInPrompt();
      return;
    }
    if (cart.length === 0) return;
    setCheckoutError('');
    setPaymentStep('details');
    setIsCheckoutModalOpen(true);
  };

  const handleProcessSimulatedPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || paymentStep !== 'details') return;
    setCheckoutError('');
    setPaymentStep('processing');
    setTimeout(() => {
      try {
        checkout(currentUser.id, paymentMethod, cart, products);
        setShowCartDrawer(false);
        setPaymentStep('success');
      } catch (error) {
        setCheckoutError(error instanceof Error ? error.message : 'Checkout failed.');
        setPaymentStep('details');
      }
    }, 500);
  };

  const handleUpdateInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!editName.trim() || !editEmail.trim() || !editUsername.trim()) {
      alert("All fields (except password if unchanged) must be populated.");
      return;
    }

    const allUsers = StorageService.getUsers();
    // Check if other user is using the username
    const usernameCollision = allUsers.find(u => u.username.toLowerCase() === editUsername.trim().toLowerCase() && u.id !== currentUser.id);
    if (usernameCollision) {
      alert("This username is already taken by another portal user.");
      return;
    }

    const myIndex = allUsers.findIndex(u => u.id === currentUser.id);
    if (myIndex !== -1) {
      const updatedUser: User = {
        ...allUsers[myIndex],
        name: editName.trim(),
        email: editEmail.trim(),
        username: editUsername.trim(),
      };
      if (editPassword.trim()) {
        updatedUser.password = editPassword.trim();
      }
      allUsers[myIndex] = updatedUser;
      StorageService.saveUsers(allUsers);
      StorageService.setCurrentUser(updatedUser);
      StorageService.logActivity(
        currentUser.id,
        updatedUser.name,
        'buyer',
        'Account Update',
        `Updated personal configuration details.`
      );
      setEditPassword('');
      setInfoSuccessMsg("Your profile has been updated.");
      onRefreshUser();
      setTimeout(() => setInfoSuccessMsg(''), 4000);
    }
  };

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!newCardNumber.trim() || !newCardholder.trim()) {
      alert("Please provide card details.");
      return;
    }

    // Clean number
    const cleanedNumber = newCardNumber.replace(/\s+/g, '');
    if (cleanedNumber.length < 12) {
      alert("Please enter a valid card number.");
      return;
    }

    const allUsers = StorageService.getUsers();
    const myIndex = allUsers.findIndex(u => u.id === currentUser.id);
    if (myIndex !== -1) {
      const existingCards = allUsers[myIndex].bankCards || [];
      const newCard = {
        id: `card-${Math.floor(100000 + Math.random() * 900000)}`,
        cardNumber: cleanedNumber.slice(-4),
        cardholderName: newCardholder.trim(),
        expDate: newCardExp.trim() || '12/29',
        provider: newCardProvider
      };

      const updatedUser: User = {
        ...allUsers[myIndex],
        bankCards: [...existingCards, newCard]
      };

      allUsers[myIndex] = updatedUser;
      StorageService.saveUsers(allUsers);
      StorageService.setCurrentUser(updatedUser);
      StorageService.logActivity(
        currentUser.id,
        currentUser.name,
        'buyer',
        'Add Card',
        `Linked new simulated card: ${newCardProvider.toUpperCase()} ending in *${newCardNumber.slice(-4) || 'XXXX'}.`
      );

      setNewCardNumber('');
      setNewCardholder('');
      setNewCardExp('');
      setCardSuccessMsg("Demo card saved. Only the last four digits are kept.");
      onRefreshUser();
      setTimeout(() => setCardSuccessMsg(''), 4000);
    }
  };

  const handleRemoveCard = (cardId: string) => {
    if (!currentUser) return;
    const allUsers = StorageService.getUsers();
    const myIndex = allUsers.findIndex(u => u.id === currentUser.id);
    if (myIndex !== -1) {
      const existingCards = allUsers[myIndex].bankCards || [];
      const updatedCards = existingCards.filter(c => c.id !== cardId);

      const removedCard = existingCards.find(c => c.id === cardId);
      const cardDetail = removedCard ? `${removedCard.provider.toUpperCase()} ending in *${removedCard.cardNumber.slice(-4) || 'XXXX'}` : 'simulated card';
      const updatedUser: User = {
        ...allUsers[myIndex],
        bankCards: updatedCards
      };

      allUsers[myIndex] = updatedUser;
      StorageService.saveUsers(allUsers);
      StorageService.setCurrentUser(updatedUser);
      StorageService.logActivity(
        currentUser.id,
        currentUser.name,
        'buyer',
        'Remove Card',
        `Removed linked simulated card detail: ${cardDetail}.`
      );
      onRefreshUser();
    }
  };

  const handleRefund = (orderId: string) => {
    const order = pastOrders.find(o => o.id === orderId);
    if (!currentUser || !order || !window.confirm(
      'Refund $' + order.totalAmount.toFixed(2) + ' to ' + order.paymentMethod.toLowerCase() + '?'
    )) return;
    try {
      const method = refund(currentUser.id, orderId);
      alert('Refund complete. Payment returned to ' + method.toLowerCase() + '.');
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Refund failed.');
    }
  };

  return (
    <div id="buyer-panel-root" className="shop-width text-neutral-900">
      {activeTab === 'catalog' ? (
        <Catalog key={resetCount} products={products} category={selectedCategory} query={searchQuery}
          onCategory={category => { setSelectedCategory(category); window.scrollTo(0, 0); }}
          saved={saved} onSave={ids => StorageService.saveSaved(currentUser?.id || 'guest', ids)} savedOnly={savedOnly}
          reset={() => { setSelectedCategory('All'); setSearchQuery(''); setSavedOnly(false); window.scrollTo(0, 0); }}
          onDetails={setSelectedProduct} onAdd={handleAddToCart} />
      ) : (
    /* Render beautiful dedicated Member Profile Page with Wallet and History */
    <div className="profile py-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

      {/* Top Banner Row: Profile information and Simulated Credit Balance side by side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">

        {/* Component 1: Premium Member Record */}
        <div className="bg-white border border-neutral-300 p-8 rounded-xl shadow-sm flex flex-col justify-between">
          <div>
            <span className="text-[11px] bg-neutral-950 text-white px-2 py-0.5 font-mono uppercase tracking-wide inline-block mb-4 leading-none select-none">
              Buyer profile
            </span>

            <div className="flex items-start gap-4">
              {/* Visual Portrait Silhouette wrapper */}
              <div className="w-16 h-16 bg-[#EAE6DF] border border-neutral-300 flex items-center justify-center font-serif text-3xl font-black text-neutral-900 shadow-sm select-none shrink-0 bg-blueprint">
                {currentUser ? currentUser.name.charAt(0).toUpperCase() : "G"}
              </div>

              <div className="space-y-1">
                <h3 className="font-sans font-semibold text-xl text-neutral-950 uppercase tracking-tight">
                  {currentUser ? currentUser.name : "Guest Session"}
                </h3>
                <div className="inline-block bg-neutral-900 text-neutral-50 font-mono text-[11px] font-bold px-2 py-0.5 uppercase tracking-wide leading-none select-none">
                  {currentUser ? `ROLE • ${currentUser.role}` : "READ-ONLY GUEST"}
                </div>
              </div>
            </div>

            <div className="border-t border-neutral-300 pt-4 mt-6 space-y-2.5 font-mono text-xs text-neutral-700">
              <div className="flex justify-between">
                <span className="text-neutral-500 uppercase">USERNAME:</span>
                <span className="font-bold text-neutral-950">{currentUser ? currentUser.username : "guest_browsing"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500 uppercase">Email</span>
                <span className="font-bold text-neutral-950 truncate max-w-[180px]">{currentUser ? currentUser.email : "none@public_nexus.com"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500 uppercase">Status</span>
                <span className="font-bold text-emerald-700 flex items-center gap-1">
                  <CheckCircle className="w-3.5 h-3.5" /> Active
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500 uppercase">MEMBER SINCE:</span>
                <span className="font-bold text-neutral-950 font-mono">
                  {currentUser ? new Date(currentUser.createdAt || "").toLocaleDateString() : "JUNE 2026"}
                </span>
              </div>
            </div>
          </div>

          {!currentUser && (
            <div className="pt-3 border-t border-neutral-300 mt-4">
              <button
                onClick={onSignInPrompt}
                className="w-full py-3 bg-neutral-900 hover:bg-neutral-800 text-[#FAF9F6] border border-neutral-300 shadow-sm font-mono text-[12px] uppercase font-black tracking-wide transition cursor-pointer"
              >
                Authenticate Member Profile
              </button>
            </div>
          )}
        </div>

        {/* Component 2: Simulated Ledger Balance */}
        <div className="bg-white border border-neutral-300 p-8 rounded-xl shadow-sm flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="font-sans font-semibold text-base text-neutral-950 flex items-center gap-2 border-b border-neutral-300 pb-3 uppercase tracking-wider">
              <Coins className="w-5 h-5 text-neutral-950" />
              Store credit
            </h3>
            <p className="text-xs text-neutral-500 font-mono leading-relaxed uppercase tracking-normal">
              Use demo credit to pay for orders. You can top up at any time for free.
            </p>
          </div>

          {currentUser ? (
            <div className="p-5 mt-6 bg-[#EAE6DF] rounded-xl border border-neutral-300 flex flex-col sm:flex-row items-center justify-between bg-blueprint gap-4">
              <div>
                <span className="text-[11px] text-neutral-500 font-mono font-bold uppercase tracking-wide block">Available Balance</span>
                <span className="text-2xl font-sans font-semibold text-neutral-950 mt-1 block">${(currentUser.balance ?? 0).toFixed(2)}</span>
              </div>
              <button
                id="replenish-wallet-btn"
                onClick={() => setIsAddFundsModalOpen(true)}
                className="w-full sm:w-auto px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white font-mono font-bold text-[12px] tracking-wide uppercase rounded-xl border border-neutral-900 shadow-sm transition cursor-pointer"
              >
                + Add funds
              </button>
            </div>
          ) : (
            <div className="p-6 bg-neutral-100 rounded-xl border border-dashed border-neutral-300 text-center space-y-3 mt-6">
              <p className="text-[12px] font-mono font-bold text-neutral-600 uppercase tracking-wide">Simulated Wallet is currently locked</p>
              <p className="text-[12px] font-mono text-neutral-600 uppercase tracking-wide leading-relaxed">Sign in to initialize your balance and complete instant credit checkout simulations.</p>
            </div>
          )}
        </div>

      </div>

      {/* Bottom Row Layout: Settings/Cards Stack on Left, Receipt Roll on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

        {/* Left Column: Account Settings Form & Manage Cards stack */}
        <div className="col-span-12 lg:col-span-5 space-y-8">

          {/* Component 3: Account Information Editor */}
          {currentUser && (
            <div className="bg-white border border-neutral-300 p-8 rounded-xl shadow-sm space-y-6 animate-in fade-in duration-200">
              <h3 className="font-sans font-semibold text-base text-neutral-950 flex items-center gap-2 border-b border-neutral-300 pb-3 uppercase tracking-wider">
                <UserIcon className="w-5 h-5 text-neutral-950" />
                Account details
              </h3>

              {infoSuccessMsg && (
                <div className="p-3.5 bg-emerald-50 border-2 border-emerald-500 text-emerald-800 text-[12px] font-mono uppercase font-black tracking-wide animate-pulse leading-relaxed">
                  {infoSuccessMsg}
                </div>
              )}

              <form onSubmit={handleUpdateInfo} className="space-y-4 text-xs font-mono">
                <div className="space-y-1.5">
                  <label className="text-neutral-500 uppercase block font-bold text-[11px] tracking-wide">Display Full Name</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-neutral-900 rounded-xl focus:outline-none focus:bg-[#EAE6DF]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-neutral-500 uppercase block font-bold text-[11px] tracking-wide">E-Mail Address</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-neutral-900 rounded-xl focus:outline-none focus:bg-[#EAE6DF]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-neutral-500 uppercase block font-bold text-[11px] tracking-wide">Username Handle</label>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-neutral-900 rounded-xl focus:outline-none focus:bg-[#EAE6DF]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-neutral-500 uppercase block font-bold text-[11px] tracking-wide">New password (optional)</label>
                  <input
                    type="password"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="••••••••••••••••"
                    className="w-full px-3 py-2.5 bg-white border border-neutral-900 rounded-xl focus:outline-none focus:bg-[#EAE6DF] placeholder-neutral-400"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full mt-2 py-3 bg-neutral-900 hover:bg-neutral-800 text-white font-mono text-[12px] uppercase font-black tracking-wide rounded-xl border border-neutral-900 shadow-sm transition cursor-pointer"
                >
                  Apply Profile Changes
                </button>
              </form>
            </div>
          )}

          {/* Component 4: Linked Payment Bank Cards */}
          {currentUser && (
            <div className="bg-white border border-neutral-300 p-8 rounded-xl shadow-sm space-y-6 animate-in fade-in duration-200">
              <h3 className="font-sans font-semibold text-base text-neutral-950 flex items-center gap-2 border-b border-neutral-300 pb-3 uppercase tracking-wider">
                <CreditCard className="w-5 h-5 text-neutral-950" />
                Manage Linked Cards
              </h3>

              {/* List Linked Cards */}
              <div className="space-y-3.5">
                <label className="text-neutral-500 block uppercase font-bold text-[11px] tracking-wide">Saved demo cards</label>

                {!currentUser.bankCards || currentUser.bankCards.length === 0 ? (
                  <div className="p-4 border-2 border-dashed border-neutral-300 text-center text-neutral-500 font-mono text-[12px] uppercase tracking-wider bg-white/50 leading-relaxed">
                    No demo cards saved. These are not charged and are not sent to a bank.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {currentUser.bankCards.map((card) => {
                      const cleanNum = card.cardNumber.replace(/\s+/g, '');
                      const last4 = cleanNum.slice(-4) || '4444';
                      return (
                        <div key={card.id} className="relative p-4 bg-neutral-900 text-[#FAF9F6] border border-neutral-300 rounded-xl shadow-sm font-mono text-xs flex justify-between items-center overflow-hidden bg-blueprint">
                          <div className="space-y-1 z-10">
                            <div className="flex items-center gap-2">
                              <span className="text-[12px] font-black uppercase tracking-wider bg-white text-neutral-900 px-1.5 py-0.5 rounded-xl leading-none select-none">
                                {card.provider.toUpperCase()}
                              </span>
                              <span className="font-bold">•••• •••• •••• {last4}</span>
                            </div>
                            <div className="text-[12px] text-neutral-500 uppercase tracking-wide flex items-center gap-3 mt-1.5 font-bold">
                              <span>EXP: {card.expDate}</span>
                              <span className="truncate max-w-[160px]">{card.cardholderName || 'MEMBER'}</span>
                            </div>
                          </div>
                          <button
                            onClick={() => handleRemoveCard(card.id)}
                            className="text-red-500 hover:text-white p-2 border border-red-500/20 hover:bg-neutral-800 transition rounded-xl z-10 cursor-pointer"
                            title="Remove unlink card"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Link New Card Form */}
              <form onSubmit={handleAddCard} className="space-y-4 border-t border-neutral-300 pt-5 text-xs font-mono">
                <span className="text-neutral-950 uppercase block font-black text-[12px] tracking-wider">Add a demo card</span>

                {cardSuccessMsg && (
                  <div className="p-3.5 bg-emerald-50 border-2 border-emerald-500 text-emerald-800 text-[12px] font-mono uppercase font-black tracking-wide animate-pulse">
                    {cardSuccessMsg}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3.5">
                  <div className="col-span-2 space-y-1.5">
                    <label className="text-neutral-500 uppercase block font-bold text-[11px] tracking-wide">Card Issuer Provider</label>
                    <select
                      value={newCardProvider}
                      onChange={(e) => setNewCardProvider(e.target.value as any)}
                      className="w-full px-3 py-2.5 bg-white border border-neutral-900 rounded-xl focus:outline-none"
                    >
                      <option value="visa">Visa Payment System</option>
                      <option value="mastercard">Mastercard Worldwide</option>
                      <option value="amex">American Express</option>
                      <option value="discover">Discover Card</option>
                    </select>
                  </div>

                  <div className="col-span-2 space-y-1.5">
                    <label className="text-neutral-500 uppercase block font-bold text-[11px] tracking-wide">Card number</label>
                    <div className="relative">
                      <input
                        type="text"
                        maxLength={19}
                        value={newCardNumber}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^\d\s]/g, '');
                          setNewCardNumber(val);
                        }}
                        placeholder="4111 2222 3333 4444"
                        className="w-full pl-3 pr-16 py-2.5 bg-white border border-neutral-900 rounded-xl focus:outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const num = `4532 ${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)}`;
                          setNewCardNumber(num);
                        }}
                        className="absolute right-2 top-1.5 bg-neutral-100 hover:bg-neutral-900 hover:text-[#FAF9F6] border border-neutral-900 px-2 py-1 text-[10px] uppercase tracking-wide font-black transition cursor-pointer"
                      >
                        Fill Demo
                      </button>
                    </div>
                  </div>

                  <div className="col-span-2 space-y-1.5">
                    <label className="text-neutral-500 uppercase block font-bold text-[11px] tracking-wide">Name on card</label>
                    <input
                      type="text"
                      value={newCardholder}
                      onChange={(e) => setNewCardholder(e.target.value.toUpperCase())}
                      placeholder="MEMBER SURNAME"
                      className="w-full px-3 py-2.5 bg-white border border-neutral-900 rounded-xl focus:outline-none placeholder-neutral-300"
                      required
                    />
                  </div>

                  <div className="col-span-2 space-y-1.5">
                    <label className="text-neutral-500 uppercase block font-bold text-[11px] tracking-wide">Expiration</label>
                    <input
                      type="text"
                      maxLength={5}
                      value={newCardExp}
                      onChange={(e) => {
                        let val = e.target.value.replace(/[^\d/]/g, '');
                        if (val.length === 2 && !val.includes('/')) {
                          val = val + '/';
                        }
                        setNewCardExp(val);
                      }}
                      placeholder="12/29"
                      className="w-full px-3 py-2.5 bg-white border border-neutral-900 rounded-xl focus:outline-none placeholder-neutral-300"
                      required
                    />
                  </div>

                </div>

                <button
                  type="submit"
                  className="w-full mt-2.5 py-3 bg-neutral-900 hover:bg-neutral-800 text-white font-mono text-[12px] uppercase font-black tracking-wide rounded-xl border border-neutral-900 shadow-sm transition cursor-pointer"
                >
                  Save demo card
                </button>
              </form>
            </div>
          )}

        </div>

        {/* Right Column: Receipt Invoice History Roll */}
        <div className="col-span-12 lg:col-span-7 space-y-6">
          <div className="bg-white border border-neutral-300 p-8 rounded-xl shadow-sm space-y-6">
            <div className="border-b border-neutral-300 pb-4 flex items-center justify-between col-span-12 sm:flex-row flex-col gap-2 align-center">
              <div>
                <h3 className="font-sans font-semibold text-base text-neutral-950 uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-5 h-5 text-neutral-900" />
                  Order history
                </h3>
                <p className="text-[12px] font-mono text-neutral-500 uppercase mt-1 tracking-wider">
                  View purchases and request refunds
                </p>
              </div>
              <span className="text-[12px] font-mono font-bold bg-neutral-900 text-white px-2.5 py-1 select-none">
                TOTAL RECORDS: {currentUser ? pastOrders.length : 0}
              </span>
            </div>

            <div className="space-y-4 max-h-[880px] overflow-y-auto pr-1">
              {!currentUser ? (
                <div className="text-center py-20 bg-neutral-100/55 border border-dashed border-neutral-300 text-neutral-600">
                  <AlertCircle className="w-12 h-12 text-neutral-500 mx-auto mb-3" />
                  <p className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-500">Member Session Required</p>
                  <p className="text-[12px] text-neutral-500 font-mono mt-1.5 max-w-[280px] mx-auto uppercase tracking-wide leading-relaxed">
                    Please validate your profile records above. Purchase rolls are securely stored inside active accounts.
                  </p>
                </div>
              ) : pastOrders.length === 0 ? (
                <div className="text-center py-20 bg-neutral-50 border border-dashed border-neutral-300">
                  <AlertCircle className="w-12 h-12 text-neutral-300 mx-auto mb-2" />
                  <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#1a1a1a]">No transactions recorded</p>
                  <p className="text-[12px] text-neutral-500 font-mono mt-1 max-w-[240px] mx-auto uppercase tracking-wider leading-relaxed">
                    Browse the catalogue, add design objects to your basket, and pay to register invoice vouchers!
                  </p>
                </div>
              ) : (
                pastOrders.map((ord) => (
                  <div key={ord.id} className="border border-neutral-900 p-5 rounded-xl bg-white space-y-4 relative overflow-hidden bg-blueprint animate-in fade-in duration-250">

                    {/* Decorative invoice header dots */}
                    <div className="flex justify-between items-center pb-3 border-b border-dashed border-neutral-300">
                      <div>
                        <span className="text-xs font-mono font-black text-neutral-950 break-all block font-bold">Order #{ord.id}</span>
                        <span className="text-[11px] text-neutral-500 font-mono uppercase tracking-wider block mt-0.5 font-bold">Placed {new Date(ord.date).toLocaleString()}</span>
                      </div>
                      {ord.status === 'refunded' ? (
                        <span className="text-[11px] bg-red-100 border-2 border-red-650 text-red-700 font-mono font-black px-2.5 py-1 tracking-wider uppercase inline-block select-none transform rotate-1">
                          Refunded
                        </span>
                      ) : (
                        <span className="text-[11px] bg-emerald-100 border border-emerald-400 text-emerald-800 font-mono font-bold px-2 py-0.5 tracking-wider uppercase inline-block select-none transform rotate-2">
                          PAID IN FULL
                        </span>
                      )}
                    </div>

                    {/* Purchased products item block */}
                    <div className="space-y-3">
                      {ord.items.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-3.5 text-xs font-mono text-neutral-805 uppercase tracking-wide">
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-10 h-10 rounded-xl border border-neutral-300 object-cover shrink-0 bg-blueprint"
                            onError={imageFallback}
                          />
                          <div className="flex-1">
                            <span className={`${ord.status === 'refunded' ? 'line-through text-neutral-500' : 'font-bold text-neutral-900'} line-clamp-1`}>{item.title}</span>
                            <span className="text-[11px] text-neutral-500 tracking-wider">UNIT VALUE: ${item.price.toFixed(2)}</span>
                          </div>
                          <span className="text-neutral-500 font-mono shrink-0">QTY x{item.quantity}</span>
                          <span className={`font-bold shrink-0 ${ord.status === 'refunded' ? 'line-through text-neutral-500' : 'text-neutral-950'}`}>${(item.price * item.quantity).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>

                    {/* Total details summary */}
                    <div className="border-t border-dashed border-neutral-300 pt-3 flex justify-between items-end text-xs font-mono">
                      <div className="space-y-0.5 text-neutral-500 text-[12px] uppercase font-bold">
                        <p>{ord.paymentMethod}</p>
                        {ord.deliveryAddress && <p className="break-all">{ord.deliveryAddress}</p>}
                        {ord.status === 'refunded' && ord.refundedAt && (
                          <p className="text-red-500 font-black tracking-wide mt-0.5 font-bold">● REFUND PROCESSED AT {new Date(ord.refundedAt).toLocaleDateString()}</p>
                        )}
                      </div>
                      <div className="text-right flex flex-col items-end gap-2">
                        {ord.status !== 'refunded' && (
                          <button
                            onClick={() => handleRefund(ord.id)}
                            className="px-2.5 py-1 text-[11px] font-mono tracking-wide font-black uppercase text-red-700 bg-red-50 hover:bg-red-800 hover:text-[#FAF9F6] border-2 border-red-500 transition rounded-xl cursor-pointer shadow-sm"
                          >
                            Request Refund
                          </button>
                        )}
                        <div>
                          <span className="text-[11px] text-neutral-500 block uppercase font-mono">Total</span>
                          <span className={`text-sm font-black font-mono ${ord.status === 'refunded' ? 'line-through text-neutral-500' : 'text-neutral-950'}`}>
                            ${ord.totalAmount.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>

                  </div>
                ))
              )}
            </div>
          </div>
        </div>

      </div>

    </div>
  )}

      {/* ================= SLIDING SHOPPING CART DRAWER ================= */}
      {showCartDrawer && (
        <div role="dialog" aria-label="Shopping cart" aria-modal="true" className="fixed inset-0 bg-[#1A1A1A]/70 backdrop-blur-sm z-[80] flex justify-end">
          <div className="bg-[#FAF9F6] max-w-md w-full h-full shadow-none relative flex flex-col justify-between border-l-2 border-neutral-900 animate-in slide-in-from-right duration-250">

            {/* Drawer Header */}
            <div className="p-5 border-b border-neutral-300 flex justify-between items-center bg-[#EAE6DF]">
              <h3 className="font-sans font-semibold text-sm text-neutral-900 flex items-center gap-2 uppercase tracking-wider">
                <ShoppingCart className="w-5 h-5 text-neutral-900" />
                Your cart ({totalCartItems})
              </h3>
              <button
                id="close-cart-drawer-btn"
                onClick={() => setShowCartDrawer(false)}
                className="px-3 py-1 bg-white hover:bg-neutral-900 hover:text-white text-neutral-900 font-mono text-[12px] uppercase tracking-wide border border-neutral-900 rounded-xl transition"
              >
                Close
              </button>
            </div>

            {/* Cart Items listing */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-24 text-neutral-600 select-none">
                  <ShoppingCart className="w-12 h-12 text-neutral-300 mx-auto mb-2" />
                  <p className="text-sm font-sans font-semibold uppercase text-neutral-900">Your cart is empty</p>
                  <p className="text-[12px] text-neutral-600 font-mono uppercase tracking-wider mt-2 max-w-[220px] mx-auto leading-relaxed">Use the + button to add a product.</p>
                </div>
              ) : (
                cart.map((item) => {
                  const product = products.find(p => p.id === item.productId);
                  if (!product) return null;
                  return (
                    <div key={item.productId} className="flex gap-4 p-3 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50/50 transition">
                      <img
                        src={product.imageUrl}
                        alt={product.title}
                        className="w-16 h-16 rounded-xl object-cover shrink-0 border border-neutral-300"
                        referrerPolicy="no-referrer"
                        onError={imageFallback}
                      />

                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="text-xs font-sans font-semibold text-neutral-900 line-clamp-1 uppercase">{product.title}</h4>
                          <p className="text-[12px] text-neutral-600 font-mono mt-0.5">${product.price.toFixed(2)} each</p>
                        </div>

                        <div className="flex items-center justify-between mt-2">
                          {/* Quantity Selector controls */}
                          <div className="flex items-center space-x-1.5 bg-white border border-neutral-900 rounded-xl p-0.5 shrink-0">
                            <button
                              aria-label="Decrease quantity" id={`decrease-qty-btn-${product.id}`}
                              onClick={() => handleUpdateQuantity(item.productId, -1)}
                              className="p-1 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold font-mono px-2 text-neutral-900">{item.quantity}</span>
                            <button
                              aria-label="Increase quantity" id={`increase-qty-btn-${product.id}`}
                              onClick={() => handleUpdateQuantity(item.productId, 1)}
                              className="p-1 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            id={`remove-cart-item-btn-${product.id}`}
                            onClick={() => handleRemoveFromCart(item.productId)}
                            className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 border border-transparent hover:border-neutral-900 rounded-xl transition"
                            title="Remove Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Summary Checkout triggers */}
            <div className="p-5 border-t border-neutral-300 bg-[#EAE6DF] space-y-4">
              <div className="flex justify-between text-xs font-mono font-bold text-neutral-800 tracking-wider">
                <span>Subtotal</span>
                <span className="text-base font-black font-mono text-neutral-950">${cartSubtotal.toFixed(2)}</span>
              </div>

              <button
                id="checkout-main-btn"
                onClick={handleLaunchCheckout}
                disabled={cart.length === 0}
                className={`w-full py-3 text-white font-mono font-bold rounded-xl text-xs uppercase tracking-wide flex items-center justify-center gap-1 border border-neutral-300 transition ${
                  cart.length === 0
                    ? 'bg-neutral-400 text-neutral-500 border-neutral-400 cursor-not-allowed'
                    : 'bg-neutral-900 hover:bg-neutral-800 shadow-sm hover:-translate-y-0.5'
                }`}
              >
                {currentUser ? 'Proceed to checkout' : 'Sign in to check out'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ================= CHECKOUT MODAL: VIRTUAL PAYMENT PROCESSOR ================= */}
      {isCheckoutModalOpen && (
        <div role="dialog" aria-modal="true" aria-label="Demo checkout" className="fixed inset-0 bg-[#1A1A1A]/70 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-[#FAF9F6] rounded-xl border border-neutral-300 shadow-sm max-w-md w-full max-h-[92dvh] overflow-y-auto animate-in zoom-in-95 duration-200">

            {/* Payment header */}
            <div className="p-5 border-b border-neutral-300 flex justify-between items-center bg-[#EAE6DF]">
              <h3 className="font-sans font-semibold text-sm text-neutral-900 flex items-center gap-1.5 uppercase tracking-wider">
                <CreditCard className="w-5 h-5 text-neutral-900" />
                Demo checkout
              </h3>
              {paymentStep !== 'processing' && (
                <button
                  aria-label="Close checkout" onClick={() => setIsCheckoutModalOpen(false)}
                  className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-[#FAF9F6] border border-transparent hover:border-neutral-900 rounded-xl transition"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Payment Steps content */}
            <div className="p-6">

              {checkoutError && (
                <div className="mb-4 p-3.5 bg-rose-50 border border-neutral-900 text-rose-805 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4.5 h-4.5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-sans font-semibold uppercase block">Checkout paused</span>
                    <span className="text-[10.5px] font-mono leading-normal block mt-1">{checkoutError}</span>
                  </div>
                </div>
              )}

              {paymentStep === 'details' && (
                /* STEP 1: CHOOSE PAYMENT METHOD */
                <form onSubmit={handleProcessSimulatedPayment} className="space-y-4">
                  <div className="p-4 bg-[#EAE6DF] rounded-xl border border-neutral-900 font-mono">
                    <p className="text-[11px] text-neutral-500 font-bold uppercase tracking-wide">Order total</p>
                    <p className="text-2xl font-black text-neutral-950 mt-1 font-mono">${cartSubtotal.toFixed(2)}</p>
                    <p className="text-[11px] text-neutral-600 mt-1 uppercase tracking-wider">{totalCartItems} items</p>
                  </div>

                  <div className="space-y-3 text-xs">
                    <label className="block font-mono font-bold text-neutral-500 uppercase tracking-wide text-[11px]">Payment method</label>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('balance')}
                        className={`p-3.5 rounded-xl border text-left flex flex-col justify-between transition h-24 ${
                          paymentMethod === 'balance'
                            ? 'border border-neutral-300 bg-[#EAE6DF]'
                            : 'border-neutral-300 bg-white hover:bg-neutral-50'
                        }`}
                      >
                        <Coins className={`w-5 h-5 ${paymentMethod === 'balance' ? 'text-neutral-950' : 'text-neutral-500'}`} />
                        <div>
                          <p className="font-sans font-semibold uppercase text-[11px] text-neutral-950">Store credit</p>
                          <p className="text-[12px] font-mono text-neutral-600 mt-0.5">${(currentUser.balance ?? 0).toFixed(2)}</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('card')}
                        className={`p-3.5 rounded-xl border text-left flex flex-col justify-between transition h-24 ${
                          paymentMethod === 'card'
                            ? 'border border-neutral-300 bg-[#EAE6DF]'
                            : 'border-neutral-300 bg-white hover:bg-neutral-50'
                        }`}
                      >
                        <CreditCard className={`w-5 h-5 ${paymentMethod === 'card' ? 'text-neutral-950' : 'text-neutral-500'}`} />
                        <div>
                          <p className="font-sans font-semibold uppercase text-[11px] text-neutral-950">Demo card</p>
                          <p className="text-[12px] font-mono text-neutral-600 mt-0.5">Mock card token</p>
                        </div>
                      </button>
                    </div>

                    {paymentMethod === 'card' && (
                      <div className="bg-neutral-900 text-[#FAF9F6] rounded-xl p-4.5 space-y-4 shadow-none mt-2 font-mono border border-neutral-300">
                        <div className="flex justify-between items-center text-[11px] tracking-wide opacity-75">
                          <span>DEMO CARD ONLY</span>
                          <CreditCard className="w-5 h-5 text-neutral-300" />
                        </div>
                        <input
                          type="text"
                          required
                          value={simulatedCardNumber} readOnly aria-label="Demo card number"
                          placeholder="Card details"
                          className="w-full bg-transparent focus:outline-none text-sm border-b border-white/20 pb-1 text-white tracking-wide font-black"
                        />
                        <div className="flex justify-between items-center text-[11px]">
                          <div>
                            <p className="opacity-50">CARDHOLDER</p>
                            <input
                              type="text"
                              required
                              value={simulatedCardName} readOnly aria-label="Demo cardholder"
                              className="bg-transparent focus:outline-none text-[12px] font-bold text-white uppercase mt-0.5 border-b border-transparent focus:border-white/20"
                            />
                          </div>
                          <div>
                            <p className="opacity-50 text-right">EXPIRES</p>
                            <p className="font-bold mt-0.5">12 / 2030</p>
                          </div>
                        </div>
                      </div>
                    )}

                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-neutral-900 hover:bg-neutral-800 text-white text-[12px] font-mono font-bold uppercase tracking-wide transition !mt-6 shadow-sm border border-neutral-300"
                  >
                    Place demo order
                  </button>
                </form>
              )}

              {paymentStep === 'processing' && (
                /* STEP 2: LOADING SIMULATION */
                <div className="text-center py-10 space-y-4">
                  <div className="w-12 h-12 border-4 border-neutral-200 border-t-neutral-950 rounded-full animate-spin mx-auto"></div>
                  <p className="text-sm font-sans font-semibold uppercase text-neutral-900 tracking-wider">Processing virtual transaction...</p>
                  <p className="text-[12px] font-mono text-neutral-500 uppercase tracking-wide">Checking stock and payment details…</p>
                </div>
              )}

              {paymentStep === 'success' && (
                /* STEP 3: SUCCESS FEEDBACK */
                <div className="text-center py-10 space-y-5 animate-in zoom-in-95 duration-200">
                  <div className="w-16 h-16 bg-[#EAE6DF] rounded-xl border border-neutral-300 flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle className="w-10 h-10 text-neutral-900" />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-base font-sans font-semibold uppercase text-neutral-950 tracking-tight">Order placed</h4>
                    <p className="text-xs font-mono text-emerald-800 font-bold uppercase tracking-wide">{paymentMethod === 'balance' ? 'Store credit applied' : 'Demo card used'}</p>
                  </div>

                  <p className="text-[11px] font-mono text-neutral-500 max-w-xs mx-auto leading-relaxed uppercase tracking-wider">
                    Your receipt is available in My profile.
                  </p>

                  <button
                    onClick={() => setIsCheckoutModalOpen(false)}
                    className="px-6 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-[#FAF9F6] border border-neutral-300 text-xs font-mono uppercase tracking-wide rounded-xl transition shadow-sm"
                  >
                    Continue shopping
                  </button>
                </div>
              )}

            </div>

          </div>
        </div>
      )}

      {/* ================= WALLET TOP UP MODAL ================= */}
      {isAddFundsModalOpen && (
        <div role="dialog" aria-modal="true" aria-label="Add funds" className="fixed inset-0 bg-[#1A1A1A]/70 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-[#FAF9F6] rounded-xl border border-neutral-300 shadow-sm max-w-xs w-full overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-neutral-300 flex justify-between items-center bg-[#EAE6DF]">
              <h3 className="font-sans font-semibold text-sm text-neutral-900 flex items-center gap-1 uppercase tracking-wider">
                <Coins className="w-4.5 h-4.5 text-neutral-900" />
                Add store credit
              </h3>
              <button
                onClick={() => setIsAddFundsModalOpen(false)}
                className="p-1 px-2.5 bg-white border border-neutral-900 font-mono text-[11px] uppercase tracking-wide text-[#1A1A1A]"
              >
                X
              </button>
            </div>

            <form onSubmit={handleAddFundsSubmit} className="p-6 space-y-4">
              <p className="text-[12px] font-mono text-neutral-500 uppercase tracking-wide leading-relaxed">
                Add demo store credit. Nothing is charged to a real card or bank account.
              </p>

              <div>
                <label className="block text-[11px] font-mono font-bold text-neutral-500 uppercase tracking-wide mb-1">Deposit amount (USD)</label>
                <input
                  type="number"
                  required
                  min="1"
                  max="10000"
                  value={fundsToAdd}
                  onChange={(e) => setFundsToAdd(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300 text-neutral-900 bg-white focus:bg-[#FAF9F6] font-bold font-mono focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white text-[12px] font-mono font-bold uppercase tracking-wide transition shadow-sm"
              >
                Add credit
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================= PRODUCT DETAILED MODAL VIEWER ================= */}
      {selectedProduct && (
        <div role="dialog" aria-modal="true" aria-label="Product details" className="fixed inset-0 bg-[#1A1A1A]/70 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-[#FAF9F6] rounded-xl border border-neutral-300 shadow-sm max-w-lg w-full max-h-[92dvh] overflow-y-auto animate-in zoom-in-95 duration-200">

            {/* Header image preview */}
            <div className="relative h-[min(42vh,380px)] bg-[#EAE6DF] border-b border-neutral-300">
              <img
                src={selectedProduct.imageUrl}
                alt={selectedProduct.title}
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
                onError={imageFallback}
              />
              <button
                aria-label="Close product" onClick={() => setSelectedProduct(null)}
                className="absolute top-4 right-4 p-2 bg-[#FAF9F6] hover:bg-[#EAE6DF] text-neutral-950 border border-neutral-300 rounded-xl transition"
              >
                <X className="w-5 h-5 text-neutral-900" />
              </button>

              <span className="absolute bottom-4 left-4 bg-[#FAF9F6] border border-neutral-900 px-3 py-1 rounded-xl text-[11px] font-black font-mono uppercase tracking-wide text-[#1A1A1A]">
                {selectedProduct.category}
              </span>
            </div>

            {/* Info contents */}
            <div className="p-6 space-y-4">
              <div className="space-y-1.5">
                <p className="text-[11px] text-neutral-600 font-bold uppercase tracking-wide flex items-center gap-1">
                  <ShoppingBag className="w-3.5 h-3.5 text-neutral-500" />
                  Sold by <span className="text-neutral-900 font-bold underline">{selectedProduct.sellerName}</span>
                </p>
                <h3 className="text-lg font-sans font-semibold text-[#1A1A1A] uppercase tracking-wide leading-snug">{selectedProduct.title}</h3>
                <p className="text-xs font-mono text-neutral-500 leading-relaxed">{selectedProduct.description}</p>
              </div>

              {/* Stats parameters */}
              <div className="grid grid-cols-2 gap-4 py-4 pr-1.5 border-t border-b border-neutral-300 text-xs">
                <div>
                  <p className="text-neutral-600 uppercase tracking-wide font-mono font-bold text-[8.5px]">Unit price</p>
                  <p className="text-base font-black text-neutral-950 tracking-tight font-mono">${selectedProduct.price.toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-neutral-600 uppercase tracking-wide font-mono font-bold text-[8.5px]">Inventory status</p>
                  <p className={`text-xs font-mono font-bold mt-1 uppercase tracking-wider ${selectedProduct.stock === 0 ? 'text-red-750 font-black' : 'text-neutral-800'}`}>
                    {selectedProduct.stock === 0 ? 'OUT OF STOCK' : `${selectedProduct.stock} in stock`}
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex gap-2.5 pt-2">
                <button
                  id={`detail-add-cart-btn-${selectedProduct.id}`}
                  onClick={() => {
                    handleAddToCart(selectedProduct, 1);
                    setSelectedProduct(null);
                  }}
                  disabled={selectedProduct.stock === 0}
                  className={`flex-1 py-3 text-white font-mono font-bold rounded-xl text-xs flex items-center justify-center gap-1 border border-neutral-300 transition outline-none ${
                    selectedProduct.stock === 0
                      ? 'bg-[#EAE6DF] text-neutral-600 border-neutral-300 cursor-not-allowed'
                      : 'bg-neutral-900 hover:bg-neutral-800 shadow-sm'
                  }`}
                >
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  Add to cart
                </button>
                <button
                  onClick={() => setSelectedProduct(null)}
                  className="px-5 py-3 bg-white hover:bg-neutral-100 text-neutral-500 border border-neutral-400 font-mono tracking-wide uppercase text-[12px] rounded-xl transition"
                >
                  Close View
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
