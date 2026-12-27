import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { Badge, EmptyState, Skeleton } from '../components/ui';
import { useAuthStore } from '../store/useAuthStore';
import { getOrdersByUser } from '../services/orderService';
import { subscribeTopic } from '../services/storage';
import { formatINR } from '../utils/currency';
import { formatDate } from '../utils/dates';
import { ORDER_STATUS_META } from '../utils/pricing';
import type { Order } from '../types';

export default function OrdersPage() {
  const { user, hydrated } = useAuthStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const list = await getOrdersByUser(user.id);
    setOrders(list);
    setLoading(false);
  };

  useEffect(() => {
    if (!hydrated) return;
    void load();
    return subscribeTopic('orders', () => void load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, user?.id]);

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Tracking &amp; History
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-wine sm:text-4xl">
            My Orders
          </h1>
        </header>

        {!user && hydrated ? (
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="Sign in to track your hampers"
            description="Log in with your account (or try our demo customer account on the sign-in screen) to view orders and live status updates."
            action={
              <Link to="/login?returnTo=/orders" className="btn-primary">
                Sign In
              </Link>
            }
          />
        ) : loading ? (
          <div className="space-y-4">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-36 rounded-3xl" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="No orders yet"
            description="Your future personalised hampers and live tracking timelines will appear right here."
            action={
              <Link to="/collections" className="btn-primary">
                Explore Collections
              </Link>
            }
          />
        ) : (
          <div className="space-y-5">
            {orders.map((order) => {
              const meta = ORDER_STATUS_META[order.status];
              return (
                <Link
                  key={order.id}
                  to={`/orders/${order.id}`}
                  className="glass-card group block rounded-3xl p-5 shadow-soft transition hover:shadow-luxury sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-bold text-wine">{order.id}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Placed {formatDate(order.createdAt)} · To {order.delivery.recipientName}
                      </p>
                    </div>
                    <Badge className={meta.colorClass}>{meta.label}</Badge>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-4 border-t border-gold/20 pt-4">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <img
                        src={order.items[0]?.hamperImage}
                        alt={order.items[0]?.hamperName}
                        className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-display text-base font-bold text-wine">
                          {order.items[0]?.hamperName}
                          {order.items.length > 1 ? ` + ${order.items.length - 1} more` : ''}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Delivery date: {formatDate(order.delivery.deliveryDate)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-display text-lg font-bold text-wine">
                        {formatINR(order.totalAmount)}
                      </span>
                      <ArrowRight className="h-4 w-4 text-wine transition-transform group-hover:translate-x-1" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
