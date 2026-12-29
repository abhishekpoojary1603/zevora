import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { createProduct } from '../../services/catalogService';
import { COLLECTIONS } from '../../data/catalog';
import { useToastStore } from '../../store/useToastStore';
import type { CollectionId, HamperTier } from '../../types';

export default function AdminAddProductPage() {
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Accessories');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('199');
  const [stock, setStock] = useState('15');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [collectionId, setCollectionId] = useState<CollectionId>('gentlemans-affair');
  const [tier, setTier] = useState<HamperTier>('min');
  const [image, setImage] = useState('/assets/collections/gentlemans-affair.jpg');
  const [allowName, setAllowName] = useState(true);
  const [nameMaxLength, setNameMaxLength] = useState('12');
  const [allowNote, setAllowNote] = useState(true);
  const [colorsText, setColorsText] = useState('Gold:#C9A45C, Wine:#541320, Cream:#F5EFE6');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      pushToast({ title: 'Name and description are required', variant: 'error' });
      return;
    }

    const parsedColors = colorsText
      .split(',')
      .map((pair) => {
        const [n, h] = pair.split(':').map((s) => s.trim());
        return n && /^#[0-9A-Fa-f]{6}$/.test(h || '') ? { name: n, hex: h } : null;
      })
      .filter((x): x is { name: string; hex: string } => Boolean(x));

    setSaving(true);
    try {
      await createProduct({
        name: name.trim(),
        category: category.trim() || 'Keepsake',
        description: description.trim(),
        price: Math.max(0, Number(price) || 0),
        stock: Math.max(0, Number(stock) || 0),
        lowStockThreshold: Math.max(1, Number(lowStockThreshold) || 5),
        collectionId,
        introducedInTier: tier,
        image: image.trim() || '/assets/logo.jpeg',
        allowName,
        nameMaxLength: Math.max(4, Number(nameMaxLength) || 12),
        allowNote,
        noteMaxLength: 60,
        colorOptions: parsedColors.length > 0 ? parsedColors : [{ name: 'Classic Gold', hex: '#C9A45C' }],
        previewArea: 'center',
        isActive: true,
      });
      pushToast({
        title: 'Product added',
        description: 'Now visible on the customer hamper builder.',
        variant: 'success',
      });
      navigate('/admin/products');
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : 'Could not add product',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#2B171B]">Add Product</h1>
        <p className="mt-1 text-sm text-[#7A666C]">
          New products appear automatically inside the selected collection tier (and higher tiers).
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-6 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label-text">Product Name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Silk Scrunchie" className="input-field bg-white" />
          </div>
          <div>
            <label className="label-text">Category</label>
            <input value={category} onChange={(e) => setCategory(e.target.value)} className="input-field bg-white" />
          </div>
        </div>

        <div>
          <label className="label-text">Description *</label>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="input-field resize-none bg-white" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label-text">Collection</label>
            <select value={collectionId} onChange={(e) => setCollectionId(e.target.value as CollectionId)} className="input-field bg-white">
              {COLLECTIONS.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Introduced In Tier</label>
            <select value={tier} onChange={(e) => setTier(e.target.value as HamperTier)} className="input-field bg-white">
              <option value="min">Min</option>
              <option value="premium">Premium</option>
              <option value="luxury">Luxury</option>
            </select>
          </div>
          <div>
            <label className="label-text">Reference Price (₹)</label>
            <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="input-field bg-white" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label-text">Stock Qty</label>
            <input type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} className="input-field bg-white" />
          </div>
          <div>
            <label className="label-text">Low-Stock Alert At</label>
            <input type="number" min={1} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} className="input-field bg-white" />
          </div>
          <div>
            <label className="label-text">Name Char Limit</label>
            <input type="number" min={4} max={24} value={nameMaxLength} onChange={(e) => setNameMaxLength(e.target.value)} className="input-field bg-white" />
          </div>
        </div>

        <div>
          <label className="label-text">Image Path</label>
          <input value={image} onChange={(e) => setImage(e.target.value)} className="input-field bg-white font-mono text-xs" />
        </div>

        <div>
          <label className="label-text">Colour Options (Name:#HEX, comma-separated)</label>
          <input value={colorsText} onChange={(e) => setColorsText(e.target.value)} className="input-field bg-white text-xs" />
        </div>

        <div className="flex flex-wrap gap-6 pt-1 text-xs font-medium">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={allowName} onChange={(e) => setAllowName(e.target.checked)} className="accent-[#541320]" />
            Allow Name / Initials engraving
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={allowNote} onChange={(e) => setAllowNote(e.target.checked)} className="accent-[#541320]" />
            Allow short note
          </label>
        </div>

        <button type="submit" disabled={saving} className="btn-primary">
          <PlusCircle className="h-4 w-4" />
          {saving ? 'Adding...' : 'Add Product to Catalog'}
        </button>
      </form>
    </div>
  );
}
