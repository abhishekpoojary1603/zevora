import { useEffect, useRef, useState } from 'react';
import { Check, Copy, QrCode, Smartphone } from 'lucide-react';
import { BRAND_INFO } from '../../data/catalog';
import { formatINR } from '../../utils/currency';

/**
 * Builds a standard NPCI UPI payment intent URI using the exact payee details
 * decoded from the official Zevora payment QR code.
 * Uses %20 encoding (rather than `+`) for maximum compatibility across
 * Google Pay, PhonePe, Paytm, and BHIM.
 */
export function buildUpiPaymentUrl(amountInr: number): string {
  const safeAmount = Math.max(0, Number.isFinite(amountInr) ? amountInr : 0).toFixed(2);
  return (
    `upi://pay?pa=${BRAND_INFO.upiId}` +
    `&pn=${encodeURIComponent(BRAND_INFO.upiPayeeName)}` +
    `&am=${safeAmount}` +
    `&cu=INR` +
    `&tn=${encodeURIComponent('Zevora Gift Hamper Order')}`
  );
}

function isLikelyMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/**
 * Displays the official Zevora UPI payment QR code along with a standard
 * "Pay using UPI" mobile deep link. Never marks an order as paid automatically.
 */
export function QrPlaceholder({ amount }: { amount: number }) {
  const [imageMissing, setImageMissing] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [upiNotice, setUpiNotice] = useState<string | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

  const upiUrl = buildUpiPaymentUrl(amount);

  useEffect(() => {
    const clearPendingNotice = () => {
      if (document.visibilityState === 'hidden' && fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', clearPendingNotice);
    return () => {
      document.removeEventListener('visibilitychange', clearPendingNotice);
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(BRAND_INFO.upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setUpiNotice(`Copy manually: ${BRAND_INFO.upiId}`);
    }
  };

  const handlePayUsingUpi = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isLikelyMobileDevice()) {
      e.preventDefault();
      setUpiNotice(
        'Direct UPI app launch works on mobile devices. Please scan the QR code above with Google Pay, PhonePe, Paytm, or BHIM on your phone.'
      );
      return;
    }

    setUpiNotice(
      'After completing payment in your UPI app, return here and submit your UTR below so our team can verify it.'
    );

    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
    }
    fallbackTimerRef.current = window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        setUpiNotice(
          'If no UPI app opened automatically, please scan the QR code above using Google Pay, PhonePe, Paytm, or BHIM, or copy the UPI ID.'
        );
      }
      fallbackTimerRef.current = null;
    }, 1800);
  };

  return (
    <div className="flex flex-col items-center rounded-3xl border border-gold/35 bg-ivory-card p-5 text-center shadow-soft sm:p-6">
      {!imageMissing ? (
        <div className="w-full max-w-[272px] rounded-2xl border border-gold/35 bg-white p-2.5 shadow-sm">
          <img
            src={BRAND_INFO.paymentQrPath}
            alt="Official Zevora UPI Payment QR Code"
            onError={() => setImageMissing(true)}
            className="mx-auto aspect-square w-full rounded-xl bg-white object-contain"
          />
        </div>
      ) : (
        <div
          className="flex h-64 w-64 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-wine/30 bg-blush/45 p-5 text-center"
          role="img"
          aria-label="Payment QR placeholder — public/assets/payment-qr.jpeg not found"
        >
          <QrCode className="h-14 w-14 text-wine/50" />
          <p className="mt-3 text-xs font-bold uppercase tracking-wider text-wine">
            Payment QR Unavailable
          </p>
          <p className="mt-1.5 text-[11px] leading-snug text-ink-muted">
            Expected <code className="rounded bg-white px-1 py-0.5 text-[10px]">public/assets/payment-qr.jpeg</code>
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
        <p className="mt-1 text-[11px] font-medium text-ink-soft">
          Payee: {BRAND_INFO.upiPayeeName}
        </p>
        <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px] text-ink-soft">
          <span className="font-mono font-semibold text-wine">{BRAND_INFO.upiId}</span>
          <button
            type="button"
            onClick={() => void handleCopyUpi()}
            className="inline-flex items-center gap-1 rounded-md border border-gold/40 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-wine transition hover:bg-blush/50"
            aria-label="Copy UPI ID"
          >
            {copiedUpi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copiedUpi ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <a
        href={upiUrl}
        onClick={handlePayUsingUpi}
        className="btn-primary mt-4 w-full justify-center py-3 text-sm"
      >
        <Smartphone className="h-4 w-4 text-gold-light" />
        Pay using UPI
      </a>
      <p className="mt-2 text-[11px] text-ink-muted">
        Supports Google Pay, PhonePe, Paytm &amp; BHIM
      </p>

      {upiNotice && (
        <p className="mt-3 w-full rounded-xl border border-gold/30 bg-white/90 px-3 py-2 text-[11px] leading-snug text-ink-soft">
          {upiNotice}
        </p>
      )}
    </div>
  );
}
