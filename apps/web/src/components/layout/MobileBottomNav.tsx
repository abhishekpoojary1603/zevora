import { NavLink } from 'react-router-dom';
import { Heart, Package, ShoppingBag, Sparkles, User } from 'lucide-react';
import { useCartStore } from '../../store/useCartStore';
import { useAuthStore } from '../../store/useAuthStore';

export function MobileBottomNav() {
  const cartCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const user = useAuthStore((s) => s.user);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium transition-colors ${
      isActive ? 'text-wine' : 'text-ink-soft'
    }`;

  return (
    <nav
      aria-label="Mobile navigation"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-gold/25 bg-ivory-card/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center justify-around px-2">
        <NavLink to="/collections" className={linkClass}>
          <Sparkles className="h-5 w-5" />
          <span>Explore</span>
        </NavLink>
        <NavLink to="/wishlist" className={linkClass}>
          <Heart className="h-5 w-5" />
          <span>Saved</span>
        </NavLink>
        <NavLink to="/cart" className={linkClass}>
          <span className="relative">
            <ShoppingBag className="h-5 w-5" />
            {cartCount > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-wine px-1 text-[9px] font-bold text-ivory">
                {cartCount}
              </span>
            )}
          </span>
          <span>Cart</span>
        </NavLink>
        <NavLink to="/orders" className={linkClass}>
          <Package className="h-5 w-5" />
          <span>Orders</span>
        </NavLink>
        <NavLink to={user ? '/profile' : '/login'} className={linkClass}>
          <User className="h-5 w-5" />
          <span>{user ? 'Profile' : 'Account'}</span>
        </NavLink>
      </div>
    </nav>
  );
}
