import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  deleteProduct,
  getAllHampers,
  getAllProducts,
  updateHamperPrice,
  updateProduct,
} from '../../services/catalogService';
import { subscribeTopic } from '../../services/storage';
import { COLLECTIONS } from '../../data/catalog';
import { ConfirmDialog, Modal } from '../../components/ui';
import { useToastStore } from '../../store/useToastStore';
import { formatINR } from '../../utils/currency';
import type { CollectionId, Hamper, Product } from '../../types';

export default function AdminProductsPage() {
  const pushToast = useToastStore((s) => s.push);
  const [products, setProducts] = useState<Product[]>([]);
  const [hampers, setHampers] = useState<Hamper[]>([]);
  const [query, setQuery] = useState('');
  const [filterCol, setFilterCol] = useState<string>('all');
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);

  const load = async () => {
    const [p, h] = await Promise.all([getAllProducts(), getAllHampers()]);
    setProducts(p);
    setHampers(h);
  };

  useEffect(() => {
    void load();
    return subscribeTopic('catalog', () => void load());
  }, []);

  const filtered = products.filter((p) => {
    const matchCol = filterCol === 'all' || p.collectionId === filterCol;
    const matchQ =
      !query.trim() ||
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.category.toLowerCase().includes(query.toLowerCase());
    return matchCol && matchQ;
  });

  const handleSaveEdit = async () => {
    if (!editing) return;
    try {
      await updateProduct(editing.id, {
        name: editing.name,
        category: editing.category,
        price: Number(editing.price) || 0,
        stock: Number(editing.stock) || 0,
        description: editing.description,
      });
      setEditing(null);
      pushToast({ title: 'Product updated', variant: 'success' });
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Update failed', variant: 'error' });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteProduct(deleting.id);
      setDeleting(null);
      pushToast({ title: 'Product removed from storefront', variant: 'info' });
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Delete failed', variant: 'error' });
    }
  };

  const handleHamperPriceBlur = async (hamper: Hamper, nextVal: string) => {
    const n = Math.round(Number(nextVal));
    if (!Number.isFinite(n) || n <= 0 || n === hamper.price) return;
    try {
      await updateHamperPrice(hamper.id, n);
      pushToast({
        title: 'Hamper price updated',
        description: 'Live on storefront; past orders keep original snapshot prices.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Price update failed', variant: 'error' });
    }
  };

  const colName = (id: CollectionId) => COLLECTIONS.find((c) => c.id === id)?.name ?? id;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#2B171B]">Manage Products</h1>
          <p className="mt-1 text-sm text-[#7A666C]">
            Edit catalog items or hamper tier pricing — synced live with the storefront.
          </p>
        </div>
        <Link to="/admin/add-product" className="btn-primary py-2.5 text-xs">
          <Plus className="h-4 w-4" />
          Add Product
        </Link>
      </div>

      {/* Hamper Tier Pricing quick editor */}
      <section className="rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-[#2B171B]">
          Hamper Tier Prices (live storefront edit)
        </h2>
        <p className="mt-0.5 text-xs text-[#7A666C]">
          Updating a tier price changes new orders only; historical orders keep their original snapshot price.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {COLLECTIONS.map((col) => (
            <div key={col.id} className="rounded-xl border border-[#E5DBD6] bg-white p-3.5">
              <p className="text-xs font-bold text-[#541320]">{col.name}</p>
              <div className="mt-2 space-y-2">
                {hampers
                  .filter((h) => h.collectionId === col.id)
                  .map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#6A5A5E]">{h.name}</span>
                      <div className="flex items-center gap-1">
                        <span className="text-[#8F7177]">₹</span>
                        <input
                          type="number"
                          defaultValue={h.price}
                          key={`${h.id}-${h.price}`}
                          onBlur={(e) => void handleHamperPriceBlur(h, e.target.value)}
                          className="w-20 rounded-lg border border-[#DDD2CC] px-2 py-1 text-right text-xs font-semibold"
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Search & filter */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8F7177]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products..."
            className="input-field bg-white pl-10 py-2.5"
          />
        </div>
        <select
          value={filterCol}
          onChange={(e) => setFilterCol(e.target.value)}
          className="input-field w-auto bg-white py-2.5"
        >
          <option value="all">All Collections</option>
          {COLLECTIONS.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {/* Product table */}
      <div className="overflow-hidden rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-[#F5EFEA] text-[11px] uppercase tracking-wider text-[#7A666C]">
              <tr>
                <th className="px-5 py-3">Product</th>
                <th className="px-5 py-3">Collection</th>
                <th className="px-5 py-3">Tier</th>
                <th className="px-5 py-3">Ref. Price</th>
                <th className="px-5 py-3">Stock</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7E2]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF5F1]">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <img src={p.image} alt={p.name} className="h-10 w-10 rounded-lg object-cover border border-[#E5DBD6]" />
                      <div>
                        <p className="font-semibold text-[#2B171B]">{p.name}</p>
                        <p className="text-[11px] text-[#7A666C]">{p.category}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3">{colName(p.collectionId)}</td>
                  <td className="px-5 py-3 capitalize">{p.introducedInTier}</td>
                  <td className="px-5 py-3 font-semibold">{formatINR(p.price)}</td>
                  <td className="px-5 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        p.stock <= p.lowStockThreshold
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {p.stock}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...p })}
                        aria-label={`Edit ${p.name}`}
                        className="rounded-lg border border-[#E5DBD6] p-1.5 text-[#541320] hover:bg-[#EFE6E1]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(p)}
                        aria-label={`Delete ${p.name}`}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Product">
        {editing && (
          <div className="space-y-4">
            <div>
              <label className="label-text">Name</label>
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="input-field bg-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label-text">Ref. Price (₹)</label>
                <input type="number" value={editing.price} onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })} className="input-field bg-white" />
              </div>
              <div>
                <label className="label-text">Stock</label>
                <input type="number" value={editing.stock} onChange={(e) => setEditing({ ...editing, stock: Number(e.target.value) })} className="input-field bg-white" />
              </div>
            </div>
            <div>
              <label className="label-text">Description</label>
              <textarea rows={2} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="input-field resize-none bg-white" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-secondary">Cancel</button>
              <button type="button" onClick={() => void handleSaveEdit()} className="btn-primary">Save</button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete product?"
        message={`Remove "${deleting?.name}" from the catalog? Existing orders remain unaffected.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
