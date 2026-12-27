import { useState } from 'react';
import { QrCode } from 'lucide-react';
import { BRAND_INFO } from '../../data/catalog';
import { formatINR } from '../../utils/currency';

/**
 * Displays the user's real payment QR image at public/assets/payment-qr.png once supplied.
 * Until then, shows a clearly labelled placeholder (never fabricates a scannable QR code).
 */
export function QrPlaceholder({ amount }: { amount: number }) {
  const [imageMissing, setImageMissing] = useState(false);

  return (
    <div className="flex flex-col items-center rounded-3xl border border-gold/35 bg-ivory-card p-6 text-center shadow-soft">
      {!imageMissing ? (
        <img
          src={BRAND_INFO.paymentQrPath}
          alt="Zevora UPI Payment QR Code"
          onError={() => setImageMissing(true)}
          className="h-56 w-56 rounded-2xl border border-gold/30 bg-white object-contain p-2"
        />
      ) : (
        <div
          className="flex h-56 w-56 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-wine/30 bg-blush/45 p-5 text-center"
          role="img"
          aria-label="Payment QR placeholder — public/assets/payment-qr.png not provided yet"
        >
          <QrCode className="h-14 w-14 text-wine/50" />
          <p className="mt-3 text-xs font-bold uppercase tracking-wider text-wine">
            Payment QR Placeholder
          </p>
          <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
            Add your UPI QR image at <code className="rounded bg-white px-1 py-0.5 text-[10px]">public/assets/payment-qr.png</code>
          </p>
        </div>
      )}

      <div className="mt-4 w-full rounded-2xl bg-blush/55 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
          Pay Exact Amount
        </p>
        <p className="mt-0.5 font-display text-3xl font-bold text-wine">
          {formatINR(amount)}
        </p>
        <p className="mt-1 text-[11px] text-ink-soft">
          UPI ID: {BRAND_INFO.upiIdPlaceholder}
        </p>
      </div>
    </div>
  );
}
