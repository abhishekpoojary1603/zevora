import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, EyeOff, Lock, MapPin } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { EmptyState } from '../components/ui';
import { useAuthStore } from '../store/useAuthStore';
import { useCartStore } from '../store/useCartStore';
import { calculateDeliveryFee } from '../services/orderService';
import { formatINR } from '../utils/currency';
import { getTodayISO, getTomorrowISO } from '../utils/dates';
import type { DeliveryDetails } from '../types';

const checkoutSchema = z.object({
  recipientName: z.string().min(2, 'Please enter recipient name'),
  phone: z
    .string()
    .regex(/^[+\d\s-]{10,15}$/, 'Enter a valid 10-digit phone number'),
  line1: z.string().min(5, 'Please enter street / house address'),
  line2: z.string().optional(),
  city: z.string().min(2, 'Enter city'),
  state: z.string().min(2, 'Enter state'),
  pinCode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  deliveryDate: z
    .string()
    .min(1, 'Choose a delivery date')
    .refine((val) => val >= getTodayISO(), 'Delivery date cannot be in the past'),
  giftMessage: z.string().max(240, 'Max 240 characters').optional(),
  hidePrice: z.boolean(),
});

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

export default function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const isBuyNow = searchParams.get('mode') === 'buynow';
  const navigate = useNavigate();

  const { user, hydrated: authReady } = useAuthStore();
  const { items, buyNowItem, hydrated: cartReady } = useCartStore();
  const [step, setStep] = useState<'details' | 'review'>('details');
  const [savedDetails, setSavedDetails] = useState<DeliveryDetails | null>(null);

  const checkoutItems = isBuyNow && buyNowItem ? [buyNowItem] : items;
  const subtotal = checkoutItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const deliveryFee = checkoutItems.length > 0 ? calculateDeliveryFee(subtotal) : 0;
  const total = subtotal + deliveryFee;

  const defaultAddr = user?.addresses.find((a) => a.isDefault) ?? user?.addresses[0];

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      recipientName: defaultAddr?.recipientName ?? user?.name ?? '',
      phone: defaultAddr?.phone ?? user?.phone ?? '',
      line1: defaultAddr?.line1 ?? '',
      line2: defaultAddr?.line2 ?? '',
      city: defaultAddr?.city ?? '',
      state: defaultAddr?.state ?? '',
      pinCode: defaultAddr?.pinCode ?? '',
      deliveryDate: getTomorrowISO(),
      giftMessage: '',
      hidePrice: true,
    },
  });

  useEffect(() => {
    if (defaultAddr) {
      setValue('recipientName', defaultAddr.recipientName);
      setValue('phone', defaultAddr.phone);
      setValue('line1', defaultAddr.line1);
      setValue('line2', defaultAddr.line2 ?? '');
      setValue('city', defaultAddr.city);
      setValue('state', defaultAddr.state);
      setValue('pinCode', defaultAddr.pinCode);
    }
  }, [defaultAddr, setValue]);

  // Require mock login before checkout, returning cleanly afterward
  useEffect(() => {
    if (authReady && !user) {
      const returnTo = encodeURIComponent(`/checkout${isBuyNow ? '?mode=buynow' : ''}`);
      navigate(`/login?returnTo=${returnTo}`, { replace: true });
    }
  }, [authReady, isBuyNow, navigate, user]);

  if (!authReady || !cartReady || !user) return null;

  if (checkoutItems.length === 0) {
    return (
      <CustomerLayout>
        <div className="mx-auto max-w-xl px-4 py-20">
          <EmptyState
            title="Nothing to check out yet"
            description="Add a hamper to your bag first, then come back to schedule delivery."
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

  const onDetailsSubmit = (values: CheckoutFormValues) => {
    setSavedDetails(values);
    setStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProceedToPayment = () => {
    if (!savedDetails) return;
    window.sessionStorage.setItem(
      'zevora_checkout_draft',
      JSON.stringify({
        mode: isBuyNow ? 'buynow' : 'cart',
        delivery: savedDetails,
      })
    );
    navigate('/payment');
  };

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
              {isBuyNow ? 'Express Order Now' : 'Checkout'} · Step {step === 'details' ? '1' : '2'} of 2
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold text-wine sm:text-4xl">
              {step === 'details' ? 'Delivery Details' : 'Review Your Order'}
            </h1>
          </div>
          <Link to="/cart" className="btn-secondary px-4 py-2 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Cart
          </Link>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          {step === 'details' ? (
            <form
              onSubmit={handleSubmit(onDetailsSubmit)}
              className="glass-card space-y-5 rounded-3xl p-6 shadow-soft sm:p-8"
              noValidate
            >
              {user.addresses.length > 0 && (
                <div>
                  <span className="label-text">Use Saved Address</span>
                  <div className="flex flex-wrap gap-2">
                    {user.addresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setValue('recipientName', addr.recipientName);
                          setValue('phone', addr.phone);
                          setValue('line1', addr.line1);
                          setValue('line2', addr.line2 ?? '');
                          setValue('city', addr.city);
                          setValue('state', addr.state);
                          setValue('pinCode', addr.pinCode);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-blush/50 px-3.5 py-1.5 text-xs font-semibold text-wine hover:bg-blush"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        {addr.label} · {addr.city}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="recipientName" className="label-text">
                    Recipient Name *
                  </label>
                  <input id="recipientName" {...register('recipientName')} className="input-field" />
                  {errors.recipientName && (
                    <p className="mt-1 text-xs text-rose-700">{errors.recipientName.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="phone" className="label-text">
                    Recipient Phone *
                  </label>
                  <input id="phone" {...register('phone')} placeholder="+91 98765 43210" className="input-field" />
                  {errors.phone && (
                    <p className="mt-1 text-xs text-rose-700">{errors.phone.message}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="line1" className="label-text">
                  Delivery Address *
                </label>
                <input id="line1" {...register('line1')} placeholder="House/Flat no., Street, Area" className="input-field" />
                {errors.line1 && (
                  <p className="mt-1 text-xs text-rose-700">{errors.line1.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="line2" className="label-text">
                  Landmark (Optional)
                </label>
                <input id="line2" {...register('line2')} placeholder="Near park, apartment wing..." className="input-field" />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="city" className="label-text">
                    City *
                  </label>
                  <input id="city" {...register('city')} className="input-field" />
                  {errors.city && (
                    <p className="mt-1 text-xs text-rose-700">{errors.city.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="state" className="label-text">
                    State *
                  </label>
                  <input id="state" {...register('state')} className="input-field" />
                  {errors.state && (
                    <p className="mt-1 text-xs text-rose-700">{errors.state.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="pinCode" className="label-text">
                    PIN Code *
                  </label>
                  <input id="pinCode" maxLength={6} {...register('pinCode')} className="input-field" />
                  {errors.pinCode && (
                    <p className="mt-1 text-xs text-rose-700">{errors.pinCode.message}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="deliveryDate" className="label-text">
                  Preferred Delivery Date *
                </label>
                <input
                  id="deliveryDate"
                  type="date"
                  min={getTodayISO()}
                  {...register('deliveryDate')}
                  className="input-field sm:max-w-xs"
                />
                {errors.deliveryDate && (
                  <p className="mt-1 text-xs text-rose-700">{errors.deliveryDate.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="giftMessage" className="label-text">
                  Gift Card Message (Optional)
                </label>
                <textarea
                  id="giftMessage"
                  rows={3}
                  {...register('giftMessage')}
                  placeholder="Write a heartfelt note to be printed on the keepsake card..."
                  className="input-field resize-none"
                />
                {errors.giftMessage && (
                  <p className="mt-1 text-xs text-rose-700">{errors.giftMessage.message}</p>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-gold/30 bg-blush/50 px-4 py-3.5">
                <input
                  type="checkbox"
                  {...register('hidePrice')}
                  className="h-4 w-4 accent-wine"
                />
                <EyeOff className="h-4 w-4 text-wine" />
                <span className="text-xs font-medium text-wine">
                  Hide price from recipient (no invoice or tags inside the box)
                </span>
              </label>

              <button type="submit" className="btn-primary w-full py-3.5 sm:w-auto sm:px-10">
                Review Order
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Address summary */}
              {savedDetails && (
                <div className="glass-card rounded-3xl p-6 shadow-soft">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-widest text-gold-dark">
                        Delivering To
                      </p>
                      <h3 className="mt-1 font-display text-xl font-bold text-wine">
                        {savedDetails.recipientName}
                      </h3>
                      <p className="mt-1 text-sm text-ink-muted">
                        {savedDetails.line1}
                        {savedDetails.line2 ? `, ${savedDetails.line2}` : ''}, {savedDetails.city},{' '}
                        {savedDetails.state} — {savedDetails.pinCode}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        Phone: {savedDetails.phone} · Delivery Date: {savedDetails.deliveryDate}
                      </p>
                      {savedDetails.giftMessage && (
                        <p className="mt-2 rounded-xl bg-blush/60 px-3 py-2 text-xs italic text-wine">
                          &ldquo;{savedDetails.giftMessage}&rdquo;
                        </p>
                      )}
                      {savedDetails.hidePrice && (
                        <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <EyeOff className="h-3.5 w-3.5" /> Price will be hidden inside the hamper
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep('details')}
                      className="text-xs font-semibold text-wine underline"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              )}

              {/* Items review */}
              <div className="glass-card space-y-4 rounded-3xl p-6 shadow-soft">
                <h3 className="font-display text-xl font-bold text-wine">Items &amp; Customisations</h3>
                {checkoutItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-gold/20 bg-ivory/75 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-lg font-bold text-wine">
                          {item.hamperName} × {item.quantity}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {item.customisation.products
                            .map(
                              (p) =>
                                `${p.productName}${p.nameText ? ` ("${p.nameText}")` : ''}${
                                  p.selectedColor ? ` - ${p.selectedColor.name}` : ''
                                }`
                            )
                            .join(' · ')}
                        </p>
                      </div>
                      <span className="font-display text-lg font-bold text-wine">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                    {item.addOnSnapshots.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-gold/15 pt-2 text-xs text-ink-muted">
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

                <button
                  type="button"
                  onClick={handleProceedToPayment}
                  className="btn-primary mt-2 w-full py-3.5"
                >
                  <Lock className="h-4 w-4 text-gold-light" />
                  Continue to UPI QR Payment · {formatINR(total)}
                </button>
              </div>
            </div>
          )}

          {/* Sidebar summary */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="glass-card rounded-3xl p-6 shadow-luxury">
              <h2 className="font-display text-xl font-bold text-wine">Order Summary</h2>
              <div className="mt-4 space-y-3 border-b border-gold/20 pb-4">
                {checkoutItems.map((item) => (
                  <div key={item.id} className="flex items-center gap-3">
                    <img
                      src={item.hamperImage}
                      alt={item.hamperName}
                      className="h-12 w-12 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-wine">
                        {item.hamperName}
                      </p>
                      <p className="text-[11px] text-ink-muted">Qty {item.quantity}</p>
                    </div>
                    <span className="text-xs font-bold text-wine">
                      {formatINR(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-ink-muted">
                  <dt>Subtotal</dt>
                  <dd>{formatINR(subtotal)}</dd>
                </div>
                <div className="flex justify-between text-ink-muted">
                  <dt>Delivery</dt>
                  <dd>{deliveryFee === 0 ? 'Free' : formatINR(deliveryFee)}</dd>
                </div>
                <div className="flex justify-between border-t border-gold/25 pt-3 font-display text-xl font-bold text-wine">
                  <dt>Total</dt>
                  <dd>{formatINR(total)}</dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      </div>
    </CustomerLayout>
  );
}
