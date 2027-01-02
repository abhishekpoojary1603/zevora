import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Check, CheckCircle2, Copy, Heart, Package, Sparkles } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { FeedbackForm } from '../components/orders/FeedbackForm';
import { useAuthStore } from '../store/useAuthStore';
import { useToastStore } from '../store/useToastStore';
import { getGuestReceipt, getOrderById, type GuestOrderReceipt } from '../services/orderService';
import { useReducedMotionPref } from '../hooks/useReducedMotionPref';
import { formatINR } from '../utils/currency';
import { ORDER_STATUS_META } from '../utils/pricing';
import type { Order } from '../types';

export default function OrderSuccessPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);
  const reduced = useReducedMotionPref();
  const [order, setOrder] = useState<Order | undefined>();
  const [guestReceipt, setGuestReceipt] = useState<GuestOrderReceipt | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    const receipt = getGuestReceipt(orderId);
    setGuestReceipt(receipt);
    if (user) {
      void getOrderById(orderId).then(setOrder);
    }
  }, [orderId, user]);

  const displayOrderId = order?.orderNumber ?? guestReceipt?.orderNumber ?? orderId ?? '';
  const displayTotal = order?.totalAmount ?? guestReceipt?.totalAmount;
  const displayStatus = order?.status ?? guestReceipt?.status ?? 'payment_pending';
  const displayUtr = order?.payment.utr ?? (guestReceipt?.utrLast4 ? `••••${guestReceipt.utrLast4}` : undefined);

  const trackUrl =
    guestReceipt?.trackingToken && displayOrderId
      ? `/orders/${displayOrderId}?token=${encodeURIComponent(guestReceipt.trackingToken)}`
      : `/orders/${order?.orderNumber ?? orderId}`;

  const handleCopyId = async () => {
    if (!displayOrderId) return;
    try {
      await navigator.clipboard.writeText(displayOrderId);
      setCopiedId(true);
      pushToast({ title: 'Order ID copied!', description: displayOrderId, variant: 'success' });
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      pushToast({ title: 'Copy failed', variant: 'error' });
    }
  };

  const handleCopyTrackingLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${trackUrl}`);
      setCopiedLink(true);
      pushToast({
        title: 'Private tracking link copied!',
        description: 'Save this link to check your order status anytime.',
        variant: 'success',
      });
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      pushToast({ title: 'Copy failed', variant: 'error' });
    }
  };

  const confetti = Array.from({ length: 20 }, (_, i) => ({
    id: i,
    x: (i % 2 === 0 ? 1 : -1) * (30 + (i * 19) % 160),
    y: -40 - ((i * 27) % 120),
    rotate: i * 40,
    color: i % 3 === 0 ? '#C9A45C' : i % 3 === 1 ? '#C84B65' : '#541320',
  }));

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="glass-card relative overflow-hidden rounded-[2rem] p-7 text-center shadow-luxury sm:p-10">
          {!reduced &&
            confetti.map((c) => (
              <motion.span
                key={c.id}
                className="pointer-events-none absolute left-1/2 top-24 h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: c.color }}
                initial={{ opacity: 1, x: 0, y: 0, scale: 0.6 }}
                animate={{ opacity: 0, x: c.x, y: c.y, rotate: c.rotate, scale: 1.2 }}
                transition={{ duration: 1.4, ease: 'easeOut' }}
              />
            ))}

          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16 }}
            className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-wine to-roseaccent text-gold-light shadow-luxury"
          >
            <CheckCircle2 className="h-10 w-10" />
          </motion.div>

          <p className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-blush px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-wine">
            <Sparkles className="h-3.5 w-3.5 text-gold-dark" />
            Order Received
          </p>
          <h1 className="mt-3 font-display text-3xl font-bold text-wine sm:text-4xl">
            Thank you for gifting with love!
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            Your order ID is{' '}
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-blush px-2.5 py-0.5 font-mono font-bold text-wine">
              {displayOrderId}
              <button
                type="button"
                onClick={() => void handleCopyId()}
                aria-label="Copy Order ID"
                className="inline-flex items-center rounded p-0.5 text-wine/80 transition hover:bg-white/70 hover:text-wine"
              >
                {copiedId ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </span>
          </p>

          {(displayTotal !== undefined || displayUtr) && (
            <div className="mt-6 rounded-2xl border border-gold/25 bg-ivory/85 p-4 text-left text-xs">
              {displayTotal !== undefined && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-wine">Total Amount</span>
                  <span className="font-display text-lg font-bold text-wine">
                    {formatINR(displayTotal)}
                  </span>
                </div>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-ink-muted">Current Status</span>
                <span
                  className={`rounded-full border px-3 py-0.5 text-[11px] font-semibold ${
                    ORDER_STATUS_META[displayStatus].colorClass
                  }`}
                >
                  {ORDER_STATUS_META[displayStatus].label}
                </span>
              </div>
              {displayUtr && (
                <p className="mt-2 text-ink-muted">
                  UTR Submitted: <span className="font-mono font-semibold text-ink">{displayUtr}</span>
                </p>
              )}
            </div>
          )}

          {guestReceipt?.trackingToken && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/85 p-3.5 text-xs text-amber-900">
              <p className="font-semibold">Save your private tracking link</p>
              <p className="mt-0.5 text-[11px]">
                For your privacy, guest orders can only be tracked using this secure link — it cannot be guessed from the Order ID alone.
              </p>
              <button
                type="button"
                onClick={() => void handleCopyTrackingLink()}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-white px-3.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLink ? 'Tracking Link Copied!' : 'Copy Private Tracking Link'}
              </button>
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link to={trackUrl} className="btn-primary">
              <Package className="h-4 w-4" />
              Track Order
            </Link>
            <Link to="/collections" className="btn-secondary">
              <Heart className="h-4 w-4" />
              Send Another Gift
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {user && order?.id && (
          <div className="mt-8">
            <FeedbackForm orderId={order.id} user={user} stage="confirmation" />
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
