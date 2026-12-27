import { getAllProducts } from './catalogService';
import { getAllOrders } from './orderService';

export interface AnalyticsSummary {
  totalRevenue: number;
  totalOrders: number;
  pendingPayments: number;
  lowStockCount: number;
  salesOverTime: { label: string; revenue: number; orders: number }[];
  bestCollections: { name: string; revenue: number; count: number }[];
  bestTiers: { name: string; count: number; revenue: number }[];
  popularAddOns: { name: string; count: number; revenue: number }[];
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  const [orders, products] = await Promise.all([getAllOrders(), getAllProducts()]);

  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = activeOrders
    .filter((o) => o.status !== 'payment_rejected')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const pendingPayments = orders.filter((o) => o.status === 'payment_pending').length;
  const lowStockCount = products.filter((p) => p.stock <= p.lowStockThreshold).length;

  const salesByDate = new Map<string, { revenue: number; orders: number }>();
  const byCollection = new Map<string, { revenue: number; count: number }>();
  const byTier = new Map<string, { count: number; revenue: number }>();
  const byAddOn = new Map<string, { count: number; revenue: number }>();

  for (const order of activeOrders) {
    const dayLabel = new Date(order.createdAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
    const prevDay = salesByDate.get(dayLabel) ?? { revenue: 0, orders: 0 };
    salesByDate.set(dayLabel, {
      revenue: prevDay.revenue + order.totalAmount,
      orders: prevDay.orders + 1,
    });

    for (const item of order.items) {
      const col = byCollection.get(item.collectionName) ?? { revenue: 0, count: 0 };
      byCollection.set(item.collectionName, {
        revenue: col.revenue + item.lineTotal,
        count: col.count + item.quantity,
      });

      const tierName = item.tier.charAt(0).toUpperCase() + item.tier.slice(1);
      const t = byTier.get(tierName) ?? { count: 0, revenue: 0 };
      byTier.set(tierName, {
        count: t.count + item.quantity,
        revenue: t.revenue + item.lineTotal,
      });

      for (const addon of item.addOnSnapshots) {
        const a = byAddOn.get(addon.name) ?? { count: 0, revenue: 0 };
        byAddOn.set(addon.name, {
          count: a.count + item.quantity,
          revenue: a.revenue + addon.price * item.quantity,
        });
      }
    }
  }

  return {
    totalRevenue,
    totalOrders: orders.length,
    pendingPayments,
    lowStockCount,
    salesOverTime: Array.from(salesByDate.entries())
      .map(([label, v]) => ({ label, ...v }))
      .reverse(),
    bestCollections: Array.from(byCollection.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.revenue - a.revenue),
    bestTiers: Array.from(byTier.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.count - a.count),
    popularAddOns: Array.from(byAddOn.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.count - a.count),
  };
}
