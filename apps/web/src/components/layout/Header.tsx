import { Link, NavLink, useLocation } from 'react-router-dom';
import { Heart, Package, ShoppingBag, User } from 'lucide-react';
import { BRAND_INFO } from '../../data/catalog';
import { useCartStore } from '../../store/useCartStore';
import { useWishlistStore } from '../../store/useWishlistStore';
import { useAuthStore } from '../../store/useAuthStore';

export function Header() {
  const cartCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const wishlistCount = useWishlistStore((s) => s.items.length);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isHome = location.pathname === '/' || location.pathname === '/collections';

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors duration-200 ${
      isActive ? 'text-wine underline decoration-gold decoration-2 underline-offset-8' : 'text-ink-muted hover:text-wine'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 border-b border-gold/20 transition-all ${
        isHome ? 'bg-ivory/80 backdrop-blur-md' : 'bg-ivory-card/90 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:h-[72px] lg:px-8">
        <Link to="/collections" className="group flex items-center gap-2.5">
          <img
            src={BRAND_INFO.logoPath}
            alt="Zevora logo"
            className="h-10 w-10 rounded-full border border-gold/50 object-cover shadow-sm transition-transform duration-300 group-hover:scale-105"
          />
          <div className="leading-tight">
            <span className="font-display text-xl font-bold tracking-wide text-wine">
              Zevora
            </span>
            <p className="hidden text-[10px] font-medium uppercase tracking-[0.18em] text-gold-dark sm:block">
              Packed with Love
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
          <NavLink to="/collections" className={navClass}>
            Collections
          </NavLink>
          <NavLink to="/orders" className={navClass}>
            My Orders
          </NavLink>
          <NavLink to="/about" className={navClass}>
            Our Story
          </NavLink>
          <NavLink to="/faq" className={navClass}>
            FAQ
          </NavLink>
          <NavLink to="/contact" className={navClass}>
            Contact
          </NavLink>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/wishlist"
            aria-label={`Wishlist (${wishlistCount})`}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-wine/10 bg-ivory-card text-wine transition hover:border-gold/50 hover:bg-blush/60"
          >
            <Heart className="h-[18px] w-[18px]" />
            {wishlistCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-roseaccent px-1 text-[10px] font-bold text-white">
                {wishlistCount}
              </span>
            )}
          </Link>

          <Link
            to="/orders"
            aria-label="My Orders"
            className="hidden h-10 w-10 items-center justify-center rounded-full border border-wine/10 bg-ivory-card text-wine transition hover:border-gold/50 hover:bg-blush/60 sm:inline-flex md:hidden"
          >
            <Package className="h-[18px] w-[18px]" />
          </Link>

          <Link
            to="/cart"
            aria-label={`Cart (${cartCount} items)`}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-wine/10 bg-ivory-card text-wine transition hover:border-gold/50 hover:bg-blush/60"
          >
            <ShoppingBag className="h-[18px] w-[18px]" />
            {cartCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-wine px-1 text-[10px] font-bold text-ivory">
                {cartCount}
              </span>
            )}
          </Link>

          <Link
            to={user ? '/profile' : '/login'}
            aria-label={user ? 'Profile' : 'Sign in'}
            className="hidden items-center gap-2 rounded-full border border-wine/15 bg-ivory-card px-3.5 py-2 text-xs font-semibold text-wine transition hover:border-gold/50 hover:bg-blush/60 sm:inline-flex"
          >
            <User className="h-4 w-4" />
            <span className="max-w-[90px] truncate">{user ? user.name.split(' ')[0] : 'Sign In'}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
