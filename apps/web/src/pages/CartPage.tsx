import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Pencil, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { ConfirmDialog, EmptyState, Modal } from '../components/ui';
import { useCartStore } from '../store/useCartStore';
import { useToastStore } from '../store/useToastStore';
import { calculateDeliveryFee } from '../services/orderService';
import { BRAND_INFO } from '../data/catalog';
import { formatINR } from '../utils/currency';
import type { CartItem } from '../types';

export default function CartPage() {
  const { items, updateItemQuantity, updateItem, removeItem, clearBuyNow } = useCartStore();
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();

  const [editingItem, setEditingItem] = useState<CartItem | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const deliveryFee = items.length > 0 ? calculateDeliveryFee(subtotal) : 0;
  const total = subtotal + deliveryFee;

  const handleCheckout = async () => {
    await clearBuyNow();
    navigate('/checkout');
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    await updateItem(editingItem.id, editingItem);
    setEditingItem(null);
    pushToast({ title: 'Customisation updated', variant: 'success' });
  };

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Your Hamper Bag
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-wine sm:text-4xl">
            Cart &amp; Customisations
          </h1>
        </header>

        {items.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-6 w-6" />}
            title="Your bag is feeling light"
            description="Explore our four curated collections and customise a keepsake hamper for someone special."
            action={
              <Link to="/collections" className="btn-primary">
                Browse Collections
              </Link>
            }
          />
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
            <div className="space-y-5">
              {items.map((item) => (
                <article
                  key={item.id}
                  className="glass-card overflow-hidden rounded-3xl p-5 shadow-soft sm:p-6"
                >
                  <div className="flex flex-col gap-5 sm:flex-row">
                    <img
                      src={item.hamperImage}
                      alt={item.hamperName}
                      className="h-28 w-28 shrink-0 rounded-2xl border border-gold/25 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-dark">
                            {item.collectionName}
                          </p>
                          <h2 className="font-display text-xl font-bold text-wine">
                            {item.hamperName}
                          </h2>
                        </div>
                        <p className="font-display text-xl font-bold text-wine">
                          {formatINR(item.unitPrice * item.quantity)}
                        </p>
                      </div>

                      {/* Price breakdown */}
                      <p className="mt-1 text-xs text-ink-muted">
                        Base hamper {formatINR(item.basePrice)}
                        {item.addOnsTotal > 0 ? ` + Add-ons ${formatINR(item.addOnsTotal)}` : ''} each
                      </p>

                      {/* Product customisations summary */}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {item.customisation.products.map((p) => (
                          <span
                            key={p.productId}
                            className="inline-flex items-center gap-1 rounded-full border border-wine/10 bg-blush/60 px-2.5 py-1 text-[11px] text-wine"
                          >
                            {p.selectedColor && (
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-white"
                                style={{ backgroundColor: p.selectedColor.hex }}
                              />
                            )}
                            <span className="font-medium">{p.productName}</span>
                            {p.nameText && <span>· &ldquo;{p.nameText}&rdquo;</span>}
                          </span>
                        ))}
                      </div>

                      {/* Add-ons summary */}
                      {item.addOnSnapshots.length > 0 && (
                        <div className="mt-2.5 space-y-1">
                          {item.addOnSnapshots.map((a) => (
                            <p key={a.id} className="text-xs text-ink-muted">
                              <strong className="text-wine">+ {a.name}</strong> ({formatINR(a.price)}):{' '}
                              {a.summary}
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Controls */}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gold/20 pt-3.5">
                        <div className="inline-flex items-center gap-2 rounded-full border border-wine/15 bg-white px-2 py-1">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() =>
                              void updateItemQuantity(item.id, item.quantity - 1)
                            }
                            disabled={item.quantity <= 1}
                            className="rounded-full p-1 text-wine hover:bg-blush disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[24px] text-center text-xs font-bold text-wine">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() =>
                              void updateItemQuantity(item.id, item.quantity + 1)
                            }
                            className="rounded-full p-1 text-wine hover:bg-blush"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingItem(structuredClone(item))}
                            className="inline-flex items-center gap-1.5 rounded-full border border-wine/15 px-3 py-1.5 text-xs font-medium text-wine transition hover:bg-blush/60"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit Names
                          </button>
                          <button
                            type="button"
                            onClick={() => setRemovingId(item.id)}
                            aria-label="Remove item"
                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Order summary */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="glass-card rounded-3xl p-6 shadow-luxury">
                <h2 className="font-display text-2xl font-bold text-wine">Price Breakdown</h2>
                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex justify-between text-ink-muted">
                    <dt>Hampers &amp; Add-ons</dt>
                    <dd className="font-medium text-ink">{formatINR(subtotal)}</dd>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <dt>Delivery</dt>
                    <dd className="font-medium text-ink">
                      {deliveryFee === 0 ? (
                        <span className="text-emerald-700">Free</span>
                      ) : (
                        formatINR(deliveryFee)
                      )}
                    </dd>
                  </div>
                  {deliveryFee > 0 && (
                    <p className="rounded-xl bg-blush/60 px-3 py-2 text-[11px] text-wine">
                      Add {formatINR(BRAND_INFO.freeDeliveryThreshold - subtotal)} more for complimentary delivery.
                    </p>
                  )}
                  <div className="flex items-center justify-between border-t border-gold/25 pt-4">
                    <dt className="font-display text-lg font-bold text-wine">Total</dt>
                    <dd className="font-display text-2xl font-bold text-wine">
                      {formatINR(total)}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => void handleCheckout()}
                  className="btn-primary mt-6 w-full py-3.5"
                >
                  Proceed to Checkout
                  <ArrowRight className="h-4 w-4" />
                </button>
                <Link
                  to="/collections"
                  className="mt-3 block text-center text-xs font-semibold text-wine underline-offset-4 hover:underline"
                >
                  + Add another hamper
                </Link>
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Edit customisation modal */}
      <Modal
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title="Edit Customisation"
        maxWidth="max-w-xl"
      >
        {editingItem && (
          <div className="space-y-4">
            {editingItem.customisation.products.map((prod, idx) => (
              <div
                key={prod.productId}
                className="rounded-2xl border border-gold/20 bg-ivory/70 p-3.5"
              >
                <p className="text-xs font-bold text-wine">{prod.productName}</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={prod.nameText}
                    onChange={(e) => {
                      const nextProducts = [...editingItem.customisation.products];
                      nextProducts[idx] = { ...prod, nameText: e.target.value };
                      setEditingItem({
                        ...editingItem,
                        customisation: {
                          ...editingItem.customisation,
                          products: nextProducts,
                        },
                      });
                    }}
                    placeholder="Name / Initials"
                    className="input-field py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={prod.note ?? ''}
                    onChange={(e) => {
                      const nextProducts = [...editingItem.customisation.products];
                      nextProducts[idx] = { ...prod, note: e.target.value };
                      setEditingItem({
                        ...editingItem,
                        customisation: {
                          ...editingItem.customisation,
                          products: nextProducts,
                        },
                      });
                    }}
                    placeholder="Short note (optional)"
                    className="input-field py-2 text-xs"
                  />
                </div>
              </div>
            ))}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                className="btn-primary"
              >
                Save Changes
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removingId)}
        title="Remove this hamper?"
        message="This item and its customisation details will be removed from your cart."
        confirmLabel="Remove"
        destructive
        onCancel={() => setRemovingId(null)}
        onConfirm={() => {
          if (removingId) {
            void removeItem(removingId);
            pushToast({ title: 'Removed from cart', variant: 'info' });
          }
          setRemovingId(null);
        }}
      />
    </CustomerLayout>
  );
}
