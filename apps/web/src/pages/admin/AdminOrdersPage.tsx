import { useCallback, useEffect, useState } from 'react';
import { Check, Eye, RefreshCw, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  approvePayment,
  getAllOrders,
  rejectPayment,
  updateOrderStatus,
} from '../../services/orderService';
import { subscribeTopic } from '../../services/storage';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { Badge, Modal } from '../../components/ui';
import { useToastStore } from '../../store/useToastStore';
import { formatINR } from '../../utils/currency';
import { formatDate, formatDateTime } from '../../utils/dates';
import { ORDER_STATUS_META } from '../../utils/pricing';
import type { Order, OrderStatus } from '../../types';

function ProofImage({ mediaId, label }: { mediaId?: string; label: string }) {
  const { url } = useMediaUrl(mediaId);
  if (!mediaId) return <span className="text-[11px] text-[#8F7177]">No {label} attached</span>;
  if (!url) return <span className="text-[11px] text-[#8F7177]">Loading {label}...</span>;
  return (
    <img src={url} alt={label} className="mt-1.5 max-h-48 rounded-xl border border-[#E5DBD6] object-contain" />
  );
}

const NEXT_STATUSES: OrderStatus[] = [
  'payment_verified',
  'being_crafted',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
];

export default function AdminOrdersPage() {
  const pushToast = useToastStore((s) => s.push);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [bankChecked, setBankChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const list = await getAllOrders();
      setOrders(list);
      setSelected((prev) => (prev ? (list.find((o) => o.id === prev.id) ?? null) : null));
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Could not load orders', variant: 'error' });
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void load();
    const unsub = subscribeTopic('orders', () => void load());

    // Live cross-device updates via Supabase Realtime (RLS-enforced)
    const channel = supabase
      ? supabase
          .channel('admin-orders-page')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => void load())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, () => void load())
          .subscribe()
      : null;

    // Fallback polling every 20s while tab is visible
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 20000);

    return () => {
      unsub();
      window.clearInterval(poll);
      if (channel && supabase) void supabase.removeChannel(channel);
    };
  }, [load]);

  const handleApprove = async (orderId: string) => {
    try {
      await approvePayment(orderId, bankChecked);
      setBankChecked(false);
      pushToast({ title: 'Payment approved', description: 'Customer tracking updated.', variant: 'success' });
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Approval failed', variant: 'error' });
    }
  };

  const handleReject = async (orderId: string) => {
    try {
      await rejectPayment(orderId, rejectReason || 'UTR could not be matched in bank statement.');
      setRejectReason('');
      setBankChecked(false);
      pushToast({ title: 'Payment rejected', description: 'Customer can now resubmit proof.', variant: 'info' });
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Rejection failed', variant: 'error' });
    }
  };

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      await updateOrderStatus(orderId, status);
      pushToast({ title: `Status updated to ${ORDER_STATUS_META[status].label}`, variant: 'success' });
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Status update blocked', variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#2B171B]">Manage Orders</h1>
          <p className="mt-1 text-sm text-[#7A666C]">
            Verify UPI transaction IDs, inspect customisations, and update fulfilment stages.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DBD6] bg-[#FCFAF8] px-3.5 py-2 text-xs font-semibold text-[#541320] transition hover:bg-[#EFE6E1] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="bg-[#F5EFEA] text-[11px] uppercase tracking-wider text-[#7A666C]">
              <tr>
                <th className="px-5 py-3">Order</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">UTR</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7E2]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-[#7A666C]">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-xs text-[#7A666C]">
                    No orders yet. Orders placed from any mobile or desktop device appear here automatically.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                <tr key={order.id} className="hover:bg-[#FAF5F1]">
                  <td className="px-5 py-3.5">
                    <p className="font-mono font-bold text-[#541320]">{order.orderNumber ?? order.id}</p>
                    <p className="text-[11px] text-[#7A666C]">{formatDate(order.createdAt)}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium">
                      {order.customerName}{' '}
                      {order.isGuest && (
                        <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Guest
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#7A666C]">{order.delivery.phone || order.delivery.recipientName}</p>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-[11px]">{order.payment.utr}</td>
                  <td className="px-5 py-3.5 font-semibold">{formatINR(order.totalAmount)}</td>
                  <td className="px-5 py-3.5">
                    <Badge className={ORDER_STATUS_META[order.status].colorClass}>
                      {ORDER_STATUS_META[order.status].label}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => setSelected(order)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5DBD6] px-3 py-1.5 text-xs font-semibold text-[#541320] hover:bg-[#EFE6E1]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Open
                    </button>
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Order ${selected.orderNumber ?? selected.id}` : ''}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-5 text-xs">
            {/* Customer & Delivery Details */}
            <div className="rounded-2xl border border-[#E5DBD6] bg-white p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold uppercase tracking-wider text-[#7A666C]">
                  Customer &amp; Delivery Details
                </p>
                <span className="text-[11px] text-[#7A666C]">
                  {formatDateTime(selected.createdAt)}
                </span>
              </div>
              <p className="text-sm font-bold text-[#2B171B]">
                {selected.customerName}{' '}
                {selected.isGuest && (
                  <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    Guest Order
                  </span>
                )}
              </p>
              <p className="text-[#4A3B3F]">
                <strong>Phone:</strong> {selected.delivery.phone || '—'}
                {selected.customerEmail && !selected.isGuest ? ` · ${selected.customerEmail}` : ''}
              </p>
              <p className="text-[#4A3B3F]">
                <strong>Address:</strong> {selected.delivery.line1}
                {selected.delivery.line2 ? `, ${selected.delivery.line2}` : ''}, {selected.delivery.city}, {selected.delivery.state} — {selected.delivery.pinCode}
              </p>
              <p className="text-[#4A3B3F]">
                <strong>Delivery Date:</strong> {formatDate(selected.delivery.deliveryDate)} ·{' '}
                <strong>Hide Price:</strong> {selected.delivery.hidePrice ? 'Yes' : 'No'}
              </p>
              {selected.delivery.giftMessage && (
                <p className="pt-1 italic text-[#541320]">
                  &ldquo;{selected.delivery.giftMessage}&rdquo;
                </p>
              )}
            </div>

            {/* Payment Verification box */}
            <div className="rounded-2xl border border-[#E5DBD6] bg-[#FAF5F1] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold uppercase tracking-wider text-[#7A666C]">
                    UPI Payment Proof
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#541320]">
                    UTR: {selected.payment.utr} · {formatINR(selected.totalAmount)}
                  </p>
                </div>
                <Badge className={ORDER_STATUS_META[selected.status].colorClass}>
                  {ORDER_STATUS_META[selected.status].label}
                </Badge>
              </div>
              <ProofImage mediaId={selected.payment.screenshotMediaId} label="payment screenshot" />

              {selected.payment.status === 'pending' && (
                <div className="space-y-2.5 border-t border-[#E5DBD6] pt-3">
                  <label className="flex cursor-pointer items-start gap-2 text-[11px] text-[#4A3B3F]">
                    <input
                      type="checkbox"
                      checked={bankChecked}
                      onChange={(e) => setBankChecked(e.target.checked)}
                      className="mt-0.5 accent-emerald-700"
                    />
                    <span>I checked my bank statement directly and confirmed the credit (a screenshot alone is not proof).</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!bankChecked}
                      onClick={() => void handleApprove(selected.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve Payment
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Rejection reason (optional)"
                      className="input-field flex-1 bg-white py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleReject(selected.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Update fulfilment stage */}
            <div className="space-y-2">
              <p className="font-semibold uppercase tracking-wider text-[#7A666C]">
                Update Order Status
              </p>
              <div className="flex flex-wrap gap-2">
                {NEXT_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void handleStatusChange(selected.id, st)}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                      selected.status === st
                        ? 'border-[#541320] bg-[#541320] text-white'
                        : 'border-[#DDD2CC] bg-white text-[#4A3B3F] hover:bg-[#F5EFEA]'
                    }`}
                  >
                    {ORDER_STATUS_META[st].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Customisation & Resin photo */}
            <div className="space-y-3">
              <p className="font-semibold uppercase tracking-wider text-[#7A666C]">
                Items &amp; Customisations
              </p>
              {selected.items.map((item) => (
                <div key={item.id} className="rounded-xl border border-[#E5DBD6] bg-white p-3.5">
                  <p className="font-semibold text-[#2B171B]">
                    {item.hamperName} × {item.quantity} ({formatINR(item.lineTotal)})
                  </p>
                  <ul className="mt-1.5 space-y-1 text-[#5A494E]">
                    {item.customisation.products.map((p) => (
                      <li key={p.productId}>
                        <strong>{p.productName}:</strong> {p.nameText || '—'}
                        {p.note ? ` · Note: "${p.note}"` : ''}
                      </li>
                    ))}
                  </ul>
                  {item.addOnSnapshots.map((a) => (
                    <p key={a.id} className="mt-1 text-[#541320]">
                      + {a.name}: {a.summary}
                    </p>
                  ))}
                  {item.customisation.resinArt?.variant === 'frame' &&
                    item.customisation.resinArt?.photoMediaId && (
                    <div className="mt-2">
                      <ProofImage
                        mediaId={item.customisation.resinArt.photoMediaId}
                        label="Resin Art photo"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
