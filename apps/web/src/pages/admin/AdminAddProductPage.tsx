import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ImagePlus, PlusCircle, Trash2 } from 'lucide-react';
import { createProduct } from '../../services/catalogService';
import { uploadProductImage } from '../../services/mediaStore';
import { COLLECTIONS } from '../../data/catalog';
import { useToastStore } from '../../store/useToastStore';
import type { CollectionId, HamperTier } from '../../types';

export default function AdminAddProductPage() {
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Accessories');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('199');
  const [stock, setStock] = useState('15');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [collectionId, setCollectionId] = useState<CollectionId>('gentlemans-affair');
  const [tier, setTier] = useState<HamperTier>('min');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [allowName, setAllowName] = useState(true);
  const [nameMaxLength, setNameMaxLength] = useState('12');
  const [allowNote, setAllowNote] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  const handleFileSelect = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      pushToast({ title: 'Please upload a JPG, PNG, or WebP image', variant: 'error' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      pushToast({ title: 'Image must be 5 MB or smaller', variant: 'error' });
      return;
    }
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
  };

  const clearImage = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(null);
    setImagePreviewUrl(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      pushToast({ title: 'Name and description are required', variant: 'error' });
      return;
    }
    if (!imageFile) {
      pushToast({ title: 'Please upload a product photo', variant: 'error' });
      return;
    }

    setSaving(true);
    try {
      const uploadedImageUrl = await uploadProductImage(imageFile);

      await createProduct({
        name: name.trim(),
        category: category.trim() || 'Keepsake',
        description: description.trim(),
        price: Math.max(0, Number(price) || 0),
        stock: Math.max(0, Number(stock) || 0),
        lowStockThreshold: Math.max(1, Number(lowStockThreshold) || 5),
        collectionId,
        introducedInTier: tier,
        image: uploadedImageUrl,
        allowName,
        nameMaxLength: Math.max(4, Number(nameMaxLength) || 12),
        allowNote,
        noteMaxLength: 60,
        colorOptions: [],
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
            <p className="mt-1 text-[10px] text-[#7A666C]">
              Internal value only — customers pay the hamper tier price.
            </p>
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
            <p className="mt-1 text-[10px] text-[#7A666C]">
              Max letters a customer can enter for name/initials.
            </p>
          </div>
        </div>

        <div>
          <span className="label-text">Product Image *</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          {imagePreviewUrl ? (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#E5DBD6] bg-white p-3">
              <img
                src={imagePreviewUrl}
                alt="Product preview"
                className="h-20 w-20 rounded-lg border border-[#E5DBD6] object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#2B171B]">
                  {imageFile?.name}
                </p>
                <p className="text-[11px] text-[#7A666C]">
                  {imageFile ? `${(imageFile.size / 1024).toFixed(0)} KB` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="rounded-lg border border-[#E5DBD6] px-3 py-1.5 text-xs font-semibold text-[#541320] hover:bg-[#EFE6E1]"
                >
                  Change
                </button>
                <button
                  type="button"
                  onClick={clearImage}
                  aria-label="Remove product image"
                  className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#541320]/30 bg-white px-4 py-6 text-xs font-semibold text-[#541320] transition hover:border-[#C9A45C] hover:bg-[#FCECE8]/40"
            >
              <ImagePlus className="h-5 w-5" />
              Upload Product Image (JPG, PNG, or WebP · max 5 MB)
            </button>
          )}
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
          {saving ? 'Uploading & Adding...' : 'Add Product to Catalog'}
        </button>
      </form>
    </div>
  );
}
