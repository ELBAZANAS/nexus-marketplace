import { lazy, Suspense, useEffect, useState } from 'react';
import type { User } from './types';
import { StorageService as db, initializeStorage } from './lib/storage';
import { claimGuestItems, mergeCart } from './lib/commerce';
import Header from './components/Header';
const AuthScreen = lazy(() => import('./components/AuthScreen'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));
const SellerPanel = lazy(() => import('./components/SellerPanel'));
import BuyerPanel from './components/BuyerPanel';
import AIAgentChat from './components/AIAgentChat';

function readSession() {
  initializeStorage();
  const user = db.getCurrentUser();
  return user?.status === 'active' ? user : null;
}

export default function App() {
  const [user, setUser] = useState<User | null>(readSession);
  const [funds, setFunds] = useState(0);
  const [auth, setAuth] = useState(false);
  const [tab, setTab] = useState<'catalog' | 'profile'>('catalog');
  const [query, setQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [count, setCount] = useState(0);
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('eb_dark_mode');
    return saved === null ? matchMedia('(prefers-color-scheme: dark)').matches : saved === 'true';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('eb_dark_mode', String(darkMode));
  }, [darkMode]);

  const refresh = () => {
    const current = readSession();
    setUser(current);
    const cart = mergeCart([], db.getCart(current?.id || 'guest'), db.getProducts());
    setCount(cart.reduce((sum, line) => sum + line.quantity, 0));
  };

  useEffect(() => {
    refresh();
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  useEffect(() => {
    setFunds(0);
    setTab('catalog');
    setSavedOnly(false);
    setQuery('');
    window.scrollTo(0, 0);
  }, [user?.id]);

  useEffect(() => {
    if (!auth) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAuth(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [auth]);

  const [resetCount, setResetCount] = useState(0);
  const home = () => {
    setResetCount((n) => n + 1);
    setQuery('');
    setSavedOnly(false);
    setTab('catalog');
    window.dispatchEvent(new CustomEvent('nexus-category', { detail: { category: 'All' } }));
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-screen flex flex-col text-neutral-900">
      <Header
        user={user}
        onLogout={() => db.setCurrentUser(null)}
        onAddFunds={() => setFunds((n) => n + 1)}
        onSignIn={() => setAuth(true)}
        onHome={home}
        onProfile={() => {
          setTab('profile');
          window.scrollTo(0, 0);
        }}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        query={query}
        onSearch={(q) => {
          setTab('catalog');
          setQuery(q);
          window.scrollTo(0, 0);
        }}
        savedOnly={savedOnly}
        onSaved={() => {
          home();
          setSavedOnly(!savedOnly);
        }}
        count={count}
      >
        <AIAgentChat key={'chat-' + (user?.id || 'guest')} currentUser={user} onRefreshUser={refresh} />
      </Header>
      <Suspense
        fallback={
          <p role="status" className="p-8 text-center">
            Loading workspace…
          </p>
        }
      >
        <main className="flex-1" key={user?.id || 'guest'}>
          {user?.role === 'admin' ? (
            <AdminPanel />
          ) : user?.role === 'seller' ? (
            <SellerPanel currentUser={user} darkMode={darkMode} />
          ) : (
            <BuyerPanel
              resetCount={resetCount}
              currentUser={user}
              onRefreshUser={refresh}
              addFundsTriggerCount={funds}
              onSignInPrompt={() => setAuth(true)}
              activeTab={tab}
              onNavigateToTab={setTab}
              searchQuery={query}
              setSearchQuery={setQuery}
              savedOnly={savedOnly}
              setSavedOnly={setSavedOnly}
            />
          )}
        </main>
        {auth && (
          <div
            role="dialog"
            aria-label="Sign in or register"
            aria-modal="true"
            className="fixed inset-0 bg-neutral-950/65 backdrop-blur-sm z-[150] flex p-4 overflow-y-auto"
          >
            <div className="relative w-full max-w-md m-auto">
              <AuthScreen
                onLoginSuccess={(account) => {
                  if (account.role === 'buyer' && db.getCart('guest').length) {
                    sessionStorage.setItem('resume-cart', account.id);
                  }
                  claimGuestItems(account);
                  setAuth(false);
                  refresh();
                }}
                onClose={() => setAuth(false)}
              />
            </div>
          </div>
        )}
      </Suspense>
      <footer className="shop-footer">
        Nexus Marketplace · Demo store credit only · Saved in this browser
      </footer>
    </div>
  );
}
