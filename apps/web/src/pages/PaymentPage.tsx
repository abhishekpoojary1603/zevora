import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ImagePlus, ShieldAlert, Trash2 } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { QrPlaceholder } from '../components/orders/QrPlaceholder';
import { EmptyState } from '../components/ui';
import { useAuthStore } from '../store/useAuthStore';
import { useCartStore } from '../store/useCartStore';
import { useToastStore } from '../store/useToastStore';
import { saveMediaFile } from '../services/mediaStore';
import {
  calculateDeliveryFee,
  createGuestOrderWithPayment,
  createOrderWithPayment,
} from '../services/orderService';
import { formatINR } from '../utils/currency';
import type { DeliveryDetails } from '../types';

interface CheckoutDraft {
  mode: 'cart' | 'buynow';
  delivery: DeliveryDetails;
  savedAt?: number;
}

const CHECKOUT_DRAFT_TTL_MS = 2 * 60 * 60 * 1000;

function readCheckoutDraft(): CheckoutDraft | null {
  try {
    const raw =
      window.localStorage.getItem('zevora_checkout_draft') ??
      window.sessionStorage.getItem('zevora_checkout_draft');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutDraft;
    if (parsed.savedAt && Date.now() - parsed.savedAt > CHECKOUT_DRAFT_TTL_MS) {
      clearCheckoutDraft();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function clearCheckoutDraft(): void {
  try {
    window.localStorage.removeItem('zevora_checkout_draft');
    window.sessionStorage.removeItem('zevora_checkout_draft');
  } catch {
    // ignore storage errors
  }
}

export default function PaymentPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { items, buyNowItem, clearCart, clearBuyNow } = useCartStore();
  const pushToast = useToastStore((s) => s.push);

  const draft = readCheckoutDraft();
  const orderItems = draft?.mode === 'buynow' && buyNowItem ? [buyNowItem] : items;
  const subtotal = orderItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const deliveryFee = orderItems.length > 0 ? calculateDeliveryFee(subtotal) : 0;
  const total = subtotal + deliveryFee;

  const [utr, setUtr] = useState('');
  const [utrError, setUtrError] = useState<string | null>(null);
  const [screenshotMediaId, setScreenshotMediaId] = useState<string | undefined>();
  const [screenshotFileName, setScreenshotFileName] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!draft || orderItems.length === 0) {
    return (
      <CustomerLayout>
        <div className="mx-auto max-w-xl px-4 py-20">
          <EmptyState
            title="Start checkout first"
            description="Complete your delivery details so we can calculate your exact order amount."
            action={
              <Link to="/collections" className="btn-primary">
                Explore Collections
              </Link>
            }
          />
        </div>
      </CustomerLayout>
    );
  }

  const handleScreenshot = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast({ title: 'Please upload an image file', variant: 'error' });
      return;
    }
    try {
      const id = await saveMediaFile(file);
      setScreenshotMediaId(id);
      setScreenshotFileName(file.name);
      pushToast({ title: 'Screenshot attached safely', variant: 'success' });
    } catch {
      pushToast({ title: 'Could not save screenshot', variant: 'error' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = utr.trim();
    if (!/^[A-Za-z0-9]{8,22}$/.test(clean)) {
      setUtrError('Please enter a valid UPI Transaction ID / UTR (8–22 letters or digits).');
      return;
    }
    setUtrError(null);
    setSubmitting(true);
    try {
      let successPath = '';
      if (user) {
        const order = await createOrderWithPayment({
          user,
          items: orderItems,
          delivery: draft.delivery,
          utr: clean,
          screenshotMediaId,
          screenshotFileName,
        });
        successPath = `/order-success/${order.orderNumber ?? order.id}`;
      } else {
        const receipt = await createGuestOrderWithPayment({
          items: orderItems,
          delivery: draft.delivery,
          utr: clean,
        });
        successPath = `/order-success/${receipt.orderNumber}`;
      }

      clearCheckoutDraft();
      if (draft.mode === 'buynow') {
        await clearBuyNow();
      } else {
        await clearCart();
      }

      pushToast({
        title: 'Order placed!',
        description: 'Status set to Payment verification pending.',
        variant: 'success',
      });
      navigate(successPath, { replace: true });
    } catch (err) {
      pushToast({
        title: 'Could not place order',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Manual UPI Verification
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-wine sm:text-4xl">
            Complete Payment
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            Scan the QR or tap <strong>Pay using UPI</strong>, pay <strong>{formatINR(total)}</strong>, and share your UPI transaction ID (UTR).
          </p>
        </header>

        <div className="grid gap-8 md:grid-cols-[340px_1fr]">
          <QrPlaceholder amount={total} />

          <form
            onSubmit={handleSubmit}
            className="glass-card space-y-5 rounded-3xl p-6 shadow-luxury sm:p-8"
          >
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <p>
                For your safety, Zevora <strong>never marks orders paid automatically</strong>. Your order status will start as <strong>&ldquo;Payment verification pending&rdquo;</strong> until an admin approves your UTR.
              </p>
            </div>

            <div>
              <label htmlFor="utr" className="label-text">
                UPI Transaction ID (UTR) *
              </label>
              <input
                id="utr"
                type="text"
                value={utr}
                onChange={(e) => {
                  setUtr(e.target.value);
                  if (utrError) setUtrError(null);
                }}
                placeholder="e.g. 636120994411"
                className="input-field font-mono uppercase tracking-wider"
              />
              {utrError && <p className="mt-1.5 text-xs text-rose-700">{utrError}</p>}
            </div>

            {user && (
              <div>
                <span className="label-text">Payment Screenshot (Optional)</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleScreenshot(e.target.files?.[0])}
                />
                {screenshotMediaId ? (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-gold/40 bg-white px-4 py-3">
                    <span className="truncate text-xs font-medium text-wine">
                      {screenshotFileName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setScreenshotMediaId(undefined);
                        setScreenshotFileName(undefined);
                      }}
                      className="rounded-full p-1 text-rose-700 hover:bg-rose-50"
                      aria-label="Remove screenshot"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-wine/30 bg-white/80 px-4 py-4 text-xs font-semibold text-wine transition hover:border-gold hover:bg-blush/40"
                  >
                    <ImagePlus className="h-4 w-4" />
                    Upload payment screenshot (private encrypted storage)
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-3.5 text-sm"
            >
              <CheckCircle2 className="h-4 w-4 text-gold-light" />
              {submitting ? 'Submitting Order...' : `Submit Proof & Place Order (${formatINR(total)})`}
            </button>
          </form>
        </div>
      </div>
    </CustomerLayout>
  );
}
