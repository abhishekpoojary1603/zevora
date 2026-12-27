import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, UserPlus } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { apiRequest } from '../services/apiClient';
import { BRAND_INFO } from '../data/catalog';

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name'),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z.string().trim().regex(/^[+\d\s-]{10,16}$/, 'Enter a valid phone number'),
  password: z.string().min(10, 'Password must be at least 10 characters with letters and a number/symbol'),
  adultConfirmed: z.boolean().refine((v) => v === true, 'Accounts are only for people aged 18 or over'),
  accountNoticeAccepted: z.boolean().refine((v) => v === true, 'Please acknowledge the privacy notice'),
  marketingConsent: z.boolean().optional(),
});

type SignupFormValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      adultConfirmed: false,
      accountNoticeAccepted: false,
      marketingConsent: false, // Separate, optional, unticked by default (DPDP Act 2023)
    },
  });

  const onSubmit = async (values: SignupFormValues) => {
    setFormError(null);
    try {
      const res = await apiRequest<{ message: string }>('/auth/register', {
        method: 'POST',
        body: values,
      });
      setSubmittedMsg(res.message);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create account.');
    }
  };

  return (
    <CustomerLayout>
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-12 sm:py-16">
        <img
          src={BRAND_INFO.logoPath}
          alt="Zevora logo"
          className="h-20 w-20 rounded-full border-2 border-gold/60 object-cover shadow-soft"
        />
        <h1 className="mt-4 font-display text-3xl font-bold text-wine">Join Zevora</h1>
        <p className="mt-1 text-center text-sm text-ink-muted">
          Create your account securely. We collect only what is needed to craft and deliver your hampers.
        </p>

        {submittedMsg ? (
          <div className="glass-card mt-7 w-full rounded-3xl p-8 text-center shadow-luxury">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
            <h2 className="mt-4 font-display text-2xl font-bold text-wine">Check your inbox</h2>
            <p className="mt-2 text-sm text-ink-muted">{submittedMsg}</p>
            <Link to="/login" className="btn-primary mt-6">
              Go to Sign In
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="glass-card mt-7 w-full space-y-4 rounded-3xl p-6 shadow-luxury sm:p-8"
            noValidate
          >
            {formError && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="su-name" className="label-text">Full Name</label>
              <input id="su-name" {...register('name')} placeholder="Aarav Kapoor" className="input-field" />
              {errors.name && <p className="mt-1 text-xs text-rose-700">{errors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="su-email" className="label-text">Email</label>
              <input id="su-email" type="email" {...register('email')} placeholder="you@example.com" className="input-field" />
              {errors.email && <p className="mt-1 text-xs text-rose-700">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="su-phone" className="label-text">Phone Number</label>
              <input id="su-phone" {...register('phone')} placeholder="+91 98765 43210" className="input-field" />
              {errors.phone && <p className="mt-1 text-xs text-rose-700">{errors.phone.message}</p>}
            </div>

            <div>
              <label htmlFor="su-password" className="label-text">Password (10+ characters)</label>
              <input id="su-password" type="password" {...register('password')} placeholder="Min 10 chars, letters & number/symbol" className="input-field" />
              {errors.password && <p className="mt-1 text-xs text-rose-700">{errors.password.message}</p>}
            </div>

            {/* Plain-language DPDP notice */}
            <div className="rounded-2xl border border-gold/25 bg-blush/45 p-4 text-[11px] leading-relaxed text-ink-muted">
              <p className="font-semibold text-wine">How we use your data (Plain-language notice):</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li><strong>Name, email &amp; phone:</strong> to manage your account, verify emails, and send order updates.</li>
                <li><strong>Recipient &amp; delivery address:</strong> used solely to deliver your hamper — never for marketing.</li>
                <li><strong>Uploaded photos:</strong> kept privately in India, EXIF location stripped, and auto-deleted after retention.</li>
              </ul>
              <p className="mt-1.5">
                Read the full <Link to="/privacy" className="font-semibold text-wine underline">Privacy Policy</Link> or manage rights anytime in Privacy Settings.
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-ink">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input type="checkbox" {...register('adultConfirmed')} className="mt-0.5 accent-wine" />
                <span>I confirm that I am <strong>18 years of age or older</strong>. *</span>
              </label>
              {errors.adultConfirmed && <p className="text-xs text-rose-700">{errors.adultConfirmed.message}</p>}

              <label className="flex cursor-pointer items-start gap-2.5">
                <input type="checkbox" {...register('accountNoticeAccepted')} className="mt-0.5 accent-wine" />
                <span>I have read and accept the notice for account &amp; delivery processing. *</span>
              </label>
              {errors.accountNoticeAccepted && <p className="text-xs text-rose-700">{errors.accountNoticeAccepted.message}</p>}

              <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-ink-muted">
                <input type="checkbox" {...register('marketingConsent')} className="mt-0.5 accent-wine" />
                <span>(Optional) Send me occasional festive offers. You can withdraw consent in one click anytime.</span>
              </label>
            </div>

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-3.5">
              <UserPlus className="h-4 w-4" />
              {isSubmitting ? 'Creating...' : 'Create Account'}
            </button>

            <p className="pt-2 text-center text-xs text-ink-muted">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-wine underline underline-offset-4">
                Sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </CustomerLayout>
  );
}
