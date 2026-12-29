import { useEffect, useState } from 'react';
import { AlertTriangle, Minus, Plus } from 'lucide-react';
import { getAllProducts, updateProductStock } from '../../services/catalogService';
import { subscribeTopic } from '../../services/storage';
import { COLLECTIONS } from '../../data/catalog';
import { useToastStore } from '../../store/useToastStore';
import type { Product } from '../../types';

export default function AdminInventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const pushToast = useToastStore((s) => s.push);

  const load = async () => {
    const list = await getAllProducts();
    list.sort((a, b) => a.stock - b.stock);
    setProducts(list);
  };

  useEffect(() => {
    void load();
    return subscribeTopic('catalog', () => void load());
  }, []);

  const adjust = async (product: Product, nextStock: number) => {
    const safe = Math.max(0, Math.round(nextStock));
    try {
      await updateProductStock(product.id, safe);
      pushToast({
        title: `Updated ${product.name} stock`,
        description: `Now ${safe} units available.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : 'Could not update stock',
        variant: 'error',
      });
    }
  };

  const lowStock = products.filter((p) => p.stock <= p.lowStockThreshold);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#2B171B]">Inventory</h1>
        <p className="mt-1 text-sm text-[#7A666C]">
          Track stock levels and restock low-quantity items quickly.
        </p>
      </div>

      {lowStock.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-bold">{lowStock.length} low-stock alert(s)</p>
            <p className="mt-0.5">
              {lowStock.map((p) => `${p.name} (${p.stock})`).join(' · ')}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => {
          const isLow = p.stock <= p.lowStockThreshold;
          const col = COLLECTIONS.find((c) => c.id === p.collectionId)?.name ?? p.collectionId;
          return (
            <div
              key={p.id}
              className={`flex items-center gap-3.5 rounded-2xl border p-4 shadow-sm ${
                isLow ? 'border-amber-300 bg-amber-50/40' : 'border-[#E5DBD6] bg-[#FCFAF8]'
              }`}
            >
              <img src={p.image} alt={p.name} className="h-14 w-14 rounded-xl object-cover border border-[#E5DBD6]" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-sm text-[#2B171B]">{p.name}</p>
                <p className="truncate text-[11px] text-[#7A666C]">{col}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void adjust(p, p.stock - 1)}
                    className="rounded-lg border border-[#DDD2CC] bg-white p-1 hover:bg-[#EFE6E1]"
                    aria-label="Decrease stock"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span
                    className={`min-w-[36px] text-center text-sm font-bold ${
                      isLow ? 'text-rose-700' : 'text-[#2B171B]'
                    }`}
                  >
                    {p.stock}
                  </span>
                  <button
                    type="button"
                    onClick={() => void adjust(p, p.stock + 1)}
                    className="rounded-lg border border-[#DDD2CC] bg-white p-1 hover:bg-[#EFE6E1]"
                    aria-label="Increase stock"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void adjust(p, p.stock + 10)}
                    className="ml-auto rounded-full bg-[#EFE6E1] px-2.5 py-1 text-[10px] font-semibold text-[#541320] hover:bg-[#E4D5CD]"
                  >
                    +10
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
