import { Check, Clock, PackageCheck, Sparkles, Truck, XCircle } from 'lucide-react';
import type { Order, OrderStatus } from '../../types';
import { ORDER_STATUS_META, ORDER_TIMELINE_STEPS } from '../../utils/pricing';
import { formatDateTime } from '../../utils/dates';

const STEP_RANK: Record<OrderStatus, number> = {
  placed: 0,
  payment_pending: 0,
  payment_rejected: 0,
  payment_verified: 1,
  being_crafted: 2,
  packed: 3,
  shipped: 4,
  delivered: 5,
  cancelled: -1,
};

export function OrderTimeline({ order }: { order: Order }) {
  const rank = STEP_RANK[order.status];
  const isCancelled = order.status === 'cancelled';
  const isRejected = order.status === 'payment_rejected';
  const isPendingPayment = order.status === 'payment_pending';

  const getStepIcon = (status: OrderStatus) => {
    switch (status) {
      case 'placed':
        return Clock;
      case 'payment_verified':
        return Check;
      case 'being_crafted':
        return Sparkles;
      case 'packed':
        return PackageCheck;
      case 'shipped':
        return Truck;
      case 'delivered':
        return Check;
      default:
        return Clock;
    }
  };

  if (isCancelled) {
    return (
      <div className="rounded-3xl border border-stone-300 bg-stone-50 p-6">
        <div className="flex items-center gap-3">
          <XCircle className="h-7 w-7 text-stone-600" />
          <div>
            <h4 className="font-display text-lg font-bold text-stone-800">Order Cancelled</h4>
            <p className="text-xs text-stone-600">
              Cancelled on {formatDateTime(order.updatedAt)} before crafting began.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isPendingPayment && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900">
          <strong>Payment verification pending:</strong> We have received UTR{' '}
          <span className="font-mono font-semibold">{order.payment.utr}</span>. Orders are never marked paid automatically — once verified by our team, crafting begins!
        </div>
      )}

      {isRejected && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
          <strong>Payment Rejected:</strong>{' '}
          {order.payment.rejectionReason || 'We could not verify this UTR.'} Please resubmit your payment details below.
        </div>
      )}

      <ol className="relative space-y-5 pl-2">
        {ORDER_TIMELINE_STEPS.map((step, idx) => {
          const Icon = getStepIcon(step.status);
          const completed = rank >= idx && !(idx === 0 && isRejected);
          const current = rank === idx;
          const matchingEvent = [...order.statusHistory]
            .reverse()
            .find((e) => e.status === step.status);

          return (
            <li key={step.status} className="relative flex items-start gap-4">
              {idx < ORDER_TIMELINE_STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[15px] top-8 h-[calc(100%+4px)] w-[2px] ${
                    rank > idx ? 'bg-gold' : 'bg-wine/15'
                  }`}
                />
              )}
              <span
                className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition ${
                  completed
                    ? 'border-gold bg-wine text-gold-light shadow-sm'
                    : current
                    ? 'border-gold bg-blush text-wine'
                    : 'border-wine/20 bg-ivory-card text-ink-soft'
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p
                    className={`text-sm font-semibold ${
                      completed ? 'text-wine' : 'text-ink-muted'
                    }`}
                  >
                    {step.label}
                  </p>
                  {matchingEvent && (
                    <span className="text-[11px] text-ink-soft">
                      {formatDateTime(matchingEvent.timestamp)}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {matchingEvent?.note || ORDER_STATUS_META[step.status].description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
