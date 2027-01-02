import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, ImagePlus, RefreshCw, XCircle } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { OrderTimeline } from '../components/orders/OrderTimeline';
import { FeedbackForm } from '../components/orders/FeedbackForm';
import { Badge, ConfirmDialog, EmptyState, Skeleton } from '../components/ui';
import { useAuthStore } from '../store/useAuthStore';
import { useToastStore } from '../store/useToastStore';
import {
  cancelGuestOrderByToken,
  cancelOrder,
  getGuestReceipt,
  getOrderById,
  resubmitGuestPaymentProof,
  resubmitPaymentProof,
  trackOrderByToken,
} from '../services/orderService';
import { saveMediaFile } from '../services/mediaStore';
import { subscribeTopic } from '../services/storage';
import { useMediaUrl } from '../hooks/useMediaUrl';
import { CAN_CANCEL_STATUSES, ORDER_STATUS_META } from '../utils/pricing';
import { formatINR } from '../utils/currency';
import { formatDate } from '../utils/dates';
import type { Order } from '../types';

function ScreenshotPreview({ mediaId }: { mediaId?: string }) {
  const { url } = useMediaUrl(mediaId);
  if (!url) return null;
  return (
    <img
      src={url}
      alt="Uploaded payment proof"
      className="mt-2 h-28 w-auto rounded-xl border border-gold/25 object-cover"
    />
  );
}

export default function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);

  const trackingToken =
    searchParams.get('token') ||
    (orderId ? getGuestReceipt(orderId)?.trackingToken : undefined) ||
    '';

  const [order, setOrder] = useState<Order | undefined>();
  const [loading, setLoading] = useState(true);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const [newUtr, setNewUtr] = useState('');
  const [newMediaId, setNewMediaId] = useState<string | undefined>();
  const [newFileName, setNewFileName] = useState<string | undefined>();
  const [resubmitting, setResubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    if (!orderId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (trackingToken) {
        const guestOrder = await trackOrderByToken(orderId, trackingToken);
        setOrder(guestOrder);
      } else if (user) {
        const data = await getOrderById(orderId);
        setOrder(data);
      } else {
        setOrder(undefined);
      }
    } catch {
      setOrder(undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    return subscribeTopic('orders', () => void load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, trackingToken, user?.id]);

  const handleCancel = async () => {
    if (!order) return;
    try {
      const updated = trackingToken && order.isGuest
        ? await cancelGuestOrderByToken({
            orderNumber: order.orderNumber ?? orderId ?? '',
            trackingToken,
          })
        : await cancelOrder(order.id);
      setOrder(updated);
      setShowCancelConfirm(false);
      pushToast({ title: 'Order cancelled', variant: 'info' });
    } catch (err) {
      pushToast({
        title: 'Cannot cancel',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'error',
      });
    }
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    if (!/^[A-Za-z0-9]{8,22}$/.test(newUtr.trim())) {
      pushToast({ title: 'Enter a valid UTR (8–22 characters)', variant: 'error' });
      return;
    }
    setResubmitting(true);
    try {
      const updated = trackingToken && order.isGuest
        ? await resubmitGuestPaymentProof({
            orderNumber: order.orderNumber ?? orderId ?? '',
            trackingToken,
            utr: newUtr,
          })
        : await resubmitPaymentProof({
            orderId: order.id,
            utr: newUtr,
            screenshotMediaId: newMediaId,
            screenshotFileName: newFileName,
          });
      setOrder(updated);
      setNewUtr('');
      pushToast({
        title: 'Payment proof resubmitted',
        description: 'Status reset to Payment verification pending.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Could not resubmit proof',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setResubmitting(false);
    }
  };

  const handleCopyId = async () => {
    const label = order?.orderNumber ?? order?.id;
    if (!label) return;
    try {
      await navigator.clipboard.writeText(label);
      setCopiedId(true);
      pushToast({ title: 'Order ID copied!', description: label, variant: 'success' });
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      pushToast({ title: 'Copy failed', variant: 'error' });
    }
  };

  if (loading) {
    return (
      <CustomerLayout>
        <div className="mx-auto max-w-4xl px-4 py-12">
          <Skeleton className="h-96 rounded-3xl" />
        </div>
      </CustomerLayout>
    );
  }

  if (!order) {
    return (
      <CustomerLayout>
        <div className="mx-auto max-w-xl px-4 py-20">
          <EmptyState
            title="Order not found"
            description="Check your order ID or view all orders in your account."
            action={
              <Link to="/orders" className="btn-primary">
                Back to My Orders
              </Link>
            }
          />
        </div>
      </CustomerLayout>
    );
  }

  const meta = ORDER_STATUS_META[order.status];
  const canCancel = CAN_CANCEL_STATUSES.includes(order.status);

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Link to="/orders" className="btn-secondary mb-6 px-4 py-2 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Orders
        </Link>

        <div className="glass-card rounded-3xl p-6 shadow-luxury sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gold/20 pb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-gold-dark">
                <span>{order.orderNumber ?? order.id}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  aria-label="Copy Order ID"
                  className="rounded p-0.5 text-wine/70 hover:bg-blush hover:text-wine"
                >
                  {copiedId ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <h1 className="mt-1 font-display text-3xl font-bold text-wine">
                Order Tracking
              </h1>
              <p className="mt-1 text-xs text-ink-muted">
                Placed on {formatDate(order.createdAt)} · Expected delivery:{' '}
                {formatDate(order.delivery.deliveryDate)}
              </p>
            </div>
            <Badge className={meta.colorClass}>{meta.label}</Badge>
          </div>

          <div className="mt-6">
            <OrderTimeline order={order} />
          </div>

          {/* Resubmit form if Payment Rejected */}
          {order.status === 'payment_rejected' && (
            <form
              onSubmit={handleResubmit}
              className="mt-6 space-y-4 rounded-3xl border border-rose-200 bg-rose-50/60 p-5"
            >
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-rose-900">
                <RefreshCw className="h-4 w-4" />
                Resubmit Payment Proof
              </h3>
              <input
                type="text"
                value={newUtr}
                onChange={(e) => setNewUtr(e.target.value)}
                placeholder="Enter correct UPI Transaction ID (UTR)"
                className="input-field bg-white font-mono uppercase"
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const id = await saveMediaFile(file);
                  setNewMediaId(id);
                  setNewFileName(file.name);
                }}
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="btn-secondary px-4 py-2 text-xs"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  {newFileName ? newFileName : 'Attach new screenshot'}
                </button>
                <button type="submit" disabled={resubmitting} className="btn-primary px-5 py-2 text-xs">
                  {resubmitting ? 'Submitting...' : 'Submit New Proof'}
                </button>
              </div>
            </form>
          )}

          {/* Snapshotted items */}
          <div className="mt-8 space-y-4 border-t border-gold/20 pt-6">
            <h2 className="font-display text-xl font-bold text-wine">Hamper Details (Snapshot)</h2>
            {order.items.map((item) => (
              <div key={item.id} className="rounded-2xl border border-gold/20 bg-ivory/75 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-lg font-bold text-wine">
                      {item.hamperName} × {item.quantity}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {item.customisation.products
                        .map(
                          (p) =>
                            `${p.productName}${p.nameText ? ` ("${p.nameText}")` : ''}${
                              p.selectedColor ? ` · ${p.selectedColor.name}` : ''
                            }`
                        )
                        .join(' | ')}
                    </p>
                  </div>
                  <span className="font-display text-lg font-bold text-wine">
                    {formatINR(item.lineTotal)}
                  </span>
                </div>
                {item.addOnSnapshots.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-ink-muted">
                    {item.addOnSnapshots.map((a) => (
                      <li key={a.id}>
                        <strong className="text-wine">+ {a.name}</strong> ({formatINR(a.price)}):{' '}
                        {a.summary}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {/* Payment & Delivery info */}
          <div className="mt-6 grid gap-5 border-t border-gold/20 pt-6 sm:grid-cols-2">
            <div className="rounded-2xl bg-blush/45 p-4 text-xs">
              <p className="font-semibold uppercase tracking-widest text-gold-dark">Delivery</p>
              <p className="mt-2 font-semibold text-wine">{order.delivery.recipientName}</p>
              <p className="mt-0.5 text-ink-muted">
                {order.delivery.line1}
                {order.delivery.line2 ? `, ${order.delivery.line2}` : ''}, {order.delivery.city},{' '}
                {order.delivery.state} — {order.delivery.pinCode}
              </p>
              <p className="mt-1 text-ink-muted">{order.delivery.phone}</p>
              {order.delivery.giftMessage && (
                <p className="mt-2 italic text-wine">&ldquo;{order.delivery.giftMessage}&rdquo;</p>
              )}
            </div>
            <div className="rounded-2xl bg-blush/45 p-4 text-xs">
              <p className="font-semibold uppercase tracking-widest text-gold-dark">Payment</p>
              <p className="mt-2 text-ink-muted">
                Amount: <strong className="text-wine">{formatINR(order.totalAmount)}</strong>
              </p>
              <p className="mt-1 text-ink-muted">
                UTR: <span className="font-mono font-semibold text-wine">{order.payment.utr}</span>
              </p>
              <p className="mt-1 text-ink-muted capitalize">
                Verification: <strong>{order.payment.status}</strong>
              </p>
              <ScreenshotPreview mediaId={order.payment.screenshotMediaId} />
            </div>
          </div>

          {/* Cancel allowed ONLY before Being Crafted */}
          {canCancel && (
            <div className="mt-6 flex justify-end border-t border-gold/20 pt-5">
              <button
                type="button"
                onClick={() => setShowCancelConfirm(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <XCircle className="h-4 w-4" />
                Cancel Order
              </button>
            </div>
          )}
        </div>

        {/* Post-delivery feedback form */}
        {order.status === 'delivered' && user && (
          <div className="mt-8">
            <FeedbackForm orderId={order.id} user={user} stage="delivered" />
          </div>
        )}
      </div>

      <ConfirmDialog
        open={showCancelConfirm}
        title="Cancel this order?"
        message="You can cancel only before crafting begins. Are you sure you want to cancel this hamper order?"
        confirmLabel="Yes, Cancel Order"
        destructive
        onCancel={() => setShowCancelConfirm(false)}
        onConfirm={() => void handleCancel()}
      />
    </CustomerLayout>
  );
}
