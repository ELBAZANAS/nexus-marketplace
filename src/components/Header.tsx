import { Heart, LogOut, Moon, Plus, Search, ShoppingBag, Sun, UserRound, X } from 'lucide-react';
import type { User } from '../types';

interface HeaderProps {
  children: React.ReactNode;
  user: Pick<User, 'role' | 'name' | 'balance' | 'storeName'> | null;
  onCart?: () => void;
  onLogout: () => void;
  onAddFunds?: () => void;
  onSignIn: () => void;
  onProfile: () => void;
  onHome: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  query: string;
  onSearch: (query: string) => void;
  savedOnly: boolean;
  onSaved: () => void;
  count: number;
}

export default function Header(props: HeaderProps) {
  const { user, query, savedOnly, darkMode, count } = props;
  const shopping = !user || user.role === 'buyer';
  return (
    <header id="header-root">
      <div className={shopping ? 'shop-width shop-nav shopping' : 'shop-width shop-nav'}>
        <button className="wordmark" onClick={props.onHome}>
          <img alt="" src="/mark.svg" width="35" height="35" />
          Nexus
          <span>Marketplace</span>
        </button>
        {shopping && (
          <div className="search-box">
            <Search size={18} />
            <input
              value={query}
              aria-label="Search products"
              placeholder="Search products and stores"
              onChange={(e) => props.onSearch(e.target.value)}
            />
            {query && (
              <button aria-label="Clear search" onClick={() => props.onSearch('')}>
                <X size={17} />
              </button>
            )}
          </div>
        )}
        {props.children}
        <div className="nav-actions">
          {!shopping && <span className="role-name">{user?.storeName || 'Administrator'}</span>}
          <button onClick={props.onToggleDarkMode} aria-label="Toggle night mode" title="Toggle night mode">
            {darkMode ? <Sun /> : <Moon />}
          </button>
          {shopping && (
            <>
              <button
                onClick={props.onSaved}
                aria-pressed={savedOnly}
                title="Saved items"
                aria-label="Saved items"
              >
                <Heart fill={savedOnly ? 'currentColor' : 'none'} />
              </button>
              <button
                id="cart-drawer-trigger-btn"
                aria-label={'Cart, ' + count + ' items'}
                title="Open cart"
                onClick={
                  props.onCart ??
                  (() =>
                    window.dispatchEvent(new CustomEvent('nexus-cart-drawer', { detail: { open: true } })))
                }
              >
                <ShoppingBag />
                <span key={count} className="cart-count">
                  {count}
                </span>
              </button>
            </>
          )}
          {user ? (
            <>
              {shopping && (
                <>
                  {props.onAddFunds && (
                    <button className="credit" title="Add funds" onClick={props.onAddFunds}>
                      ${(user.balance ?? 0).toFixed(2)} <Plus size={13} />
                    </button>
                  )}
                  <button
                    className="avatar"
                    aria-label="My profile"
                    title="My profile"
                    onClick={props.onProfile}
                  >
                    {user.name.charAt(0).toUpperCase()}
                  </button>
                </>
              )}
              <button id="header-logout-btn" onClick={props.onLogout} title="Sign out" aria-label="Sign out">
                <LogOut />
              </button>
            </>
          ) : (
            <button id="header-signin-btn" className="ink-button" onClick={props.onSignIn}>
              <UserRound /> Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
