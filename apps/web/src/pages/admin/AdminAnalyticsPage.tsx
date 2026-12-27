import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getAnalyticsSummary, type AnalyticsSummary } from '../../services/analyticsService';
import { subscribeTopic } from '../../services/storage';
import { Skeleton } from '../../components/ui';
import { formatINR } from '../../utils/currency';

const COLORS = ['#541320', '#C84B65', '#C9A45C', '#6D5499'];

export default function AdminAnalyticsPage() {
  const [data, setData] = useState<AnalyticsSummary | null>(null);

  const load = async () => {
    setData(await getAnalyticsSummary());
  };

  useEffect(() => {
    void load();
    return subscribeTopic('orders', () => void load());
  }, []);

  if (!data) {
    return (
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-72 rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#2B171B]">Analytics</h1>
        <p className="mt-1 text-sm text-[#7A666C]">
          Live charts computed directly from stored orders.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-5 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#2B171B]">Sales Over Time</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.salesOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE1DC" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="revenue" fill="#541320" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-5 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#2B171B]">Best Collections</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.bestCollections} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE1DC" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={125} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="revenue" fill="#C9A45C" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-5 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#2B171B]">Best Hamper Tiers</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.bestTiers}
                  dataKey="count"
                  nameKey="name"
                  outerRadius={90}
                  label
                >
                  {data.bestTiers.map((entry, index) => (
                    <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-5 shadow-sm">
          <h2 className="font-display text-lg font-bold text-[#2B171B]">Popular Add-Ons</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.popularAddOns}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EAE1DC" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#C84B65" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
