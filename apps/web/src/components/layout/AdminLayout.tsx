import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  Package,
  PlusCircle,
  ScrollText,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { BRAND_INFO } from '../../data/catalog';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/admin/products', label: 'Manage Products', icon: Package },
  { to: '/admin/add-product', label: 'Add Product', icon: PlusCircle },
  { to: '/admin/inventory', label: 'Inventory', icon: Boxes },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/feedback', label: 'Feedback', icon: MessageSquareHeart },
  { to: '/admin/2fa', label: '2FA Security', icon: ShieldCheck },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
];

export function AdminLayout() {
  const { admin, adminHydrated, hydrateAdmin, adminLogout } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!adminHydrated) void hydrateAdmin();
  }, [adminHydrated, hydrateAdmin]);

  useEffect(() => {
    if (adminHydrated && !admin) {
      navigate('/admin/login', { replace: true });
    }
  }, [admin, adminHydrated, navigate]);

  if (!adminHydrated || !admin) {
    return null;
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
      isActive
        ? 'bg-[#541320] text-[#FFF8F1] shadow-sm'
        : 'text-[#4A3B3F] hover:bg-[#EFE6E1] hover:text-[#2B171B]'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#E5DBD6] px-5 py-5">
        <div className="flex items-center gap-2.5">
          <img
            src={BRAND_INFO.logoPath}
            alt="Zevora"
            className="h-9 w-9 rounded-full border border-gold/50 object-cover"
          />
          <div>
            <p className="font-display text-lg font-bold leading-none text-[#2B171B]">
              Zevora
            </p>
            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7A666C]">
              Admin Studio
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-[#5A494E] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Admin navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setSidebarOpen(false)}
            className={navLinkClass}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="space-y-2 border-t border-[#E5DBD6] p-3">
        <Link
          to="/collections"
          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[#5A494E] hover:bg-[#EFE6E1]"
        >
          <ExternalLink className="h-4 w-4" />
          View Storefront
        </Link>
        <button
          type="button"
          onClick={async () => {
            await adminLogout();
            navigate('/admin/login');
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F3F0] text-[#2B171B]">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#E5DBD6] bg-[#FCFAF8] lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="absolute inset-0 bg-black/35"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 bg-[#FCFAF8] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5DBD6] bg-[#FCFAF8]/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[#E5DBD6] p-2 text-[#2B171B] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-xs font-medium text-[#7A666C]">
              Frontend Mock Admin · Changes sync live with customer storefront
            </p>
          </div>
          <span className="hidden rounded-full bg-[#EFE6E1] px-3 py-1 text-xs font-semibold text-[#541320] sm:inline">
            {admin.email}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
