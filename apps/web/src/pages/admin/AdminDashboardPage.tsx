import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Clock, IndianRupee, RefreshCw, ShoppingBag } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { getAnalyticsSummary, type AnalyticsSummary } from '../../services/analyticsService';
import { getAllOrders } from '../../services/orderService';
import { subscribeTopic } from '../../services/storage';
import { Badge, Skeleton } from '../../components/ui';
import { formatINR } from '../../utils/currency';
import { formatDate } from '../../utils/dates';
import { ORDER_STATUS_META } from '../../utils/pricing';
import type { Order } from '../../types';

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [sum, orders] = await Promise.all([getAnalyticsSummary(), getAllOrders()]);
      setSummary(sum);
      setRecentOrders(orders.slice(0, 6));
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const u1 = subscribeTopic('orders', () => void load());
    const u2 = subscribeTopic('catalog', () => void load());

    // Live cross-device updates via Supabase Realtime (RLS-enforced)
    const channel = supabase
      ? supabase
          .channel('admin-dashboard-orders')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void load())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => void load())
          .subscribe()
      : null;

    // Fallback polling every 20s while tab is visible
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 20000);

    return () => {
      u1();
      u2();
      window.clearInterval(poll);
      if (channel && supabase) void supabase.removeChannel(channel);
    };
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (errorMessage && !summary) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 space-y-3">
        <p className="font-semibold">Could not load admin dashboard</p>
        <p className="text-xs">{errorMessage}</p>
        <button type="button" onClick={() => void load(true)} className="btn-primary text-xs">
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (!summary) return null;

  const kpis = [
    {
      label: 'Total Revenue',
      value: formatINR(summary.totalRevenue),
      icon: IndianRupee,
      tone: 'bg-emerald-50 text-emerald-700',
      to: '/admin/analytics',
    },
    {
      label: 'Total Orders',
      value: summary.totalOrders,
      icon: ShoppingBag,
      tone: 'bg-[#F3E7E9] text-[#541320]',
      to: '/admin/orders',
    },
    {
      label: 'Pending Payments',
      value: summary.pendingPayments,
      icon: Clock,
      tone: 'bg-amber-50 text-amber-700',
      to: '/admin/orders',
    },
    {
      label: 'Low Stock Items',
      value: summary.lowStockCount,
      icon: AlertTriangle,
      tone: 'bg-rose-50 text-rose-700',
      to: '/admin/inventory',
    },
  ];

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#2B171B]">Dashboard</h1>
          <p className="mt-1 text-sm text-[#7A666C]">
            Overview of hamper orders, manual payment verifications, and stock health.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DBD6] bg-[#FCFAF8] px-3.5 py-2 text-xs font-semibold text-[#541320] transition hover:bg-[#EFE6E1] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, tone, to }) => (
          <Link
            key={label}
            to={to}
            className="rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-5 shadow-sm transition hover:border-[#C9A45C] hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#7A666C]">
                {label}
              </p>
              <span className={`rounded-xl p-2 ${tone}`}>
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-3xl font-bold text-[#2B171B]">{value}</p>
          </Link>
        ))}
      </div>

      {/* Recent orders */}
      <section className="overflow-hidden rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] shadow-sm">
        <div className="flex items-center justify-between border-b border-[#E5DBD6] px-5 py-4">
          <h2 className="font-display text-xl font-bold text-[#2B171B]">Recent Orders</h2>
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#541320] hover:underline"
          >
            Manage All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[#F5EFEA] text-[11px] uppercase tracking-wider text-[#7A666C]">
              <tr>
                <th className="px-5 py-3">Order ID</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Hamper</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7E2]">
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-[#7A666C]">
                    No orders yet. Orders placed from any mobile or desktop device appear here automatically.
                  </td>
                </tr>
              ) : (
                recentOrders.map((order) => (
                <tr key={order.id} className="hover:bg-[#FAF5F1]">
                  <td className="px-5 py-3.5 font-mono font-semibold text-[#541320]">
                    {order.orderNumber ?? order.id}
                  </td>
                  <td className="px-5 py-3.5">
                    {order.customerName}
                    {order.isGuest && (
                      <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        Guest
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-[#5A494E]">
                    {order.items[0]?.hamperName}
                  </td>
                  <td className="px-5 py-3.5 font-semibold">{formatINR(order.totalAmount)}</td>
                  <td className="px-5 py-3.5">
                    <Badge className={ORDER_STATUS_META[order.status].colorClass}>
                      {ORDER_STATUS_META[order.status].label}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5 text-[#7A666C]">{formatDate(order.createdAt)}</td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
