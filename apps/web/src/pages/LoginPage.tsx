import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { LogIn } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { apiRequest, setCsrfToken } from '../services/apiClient';
import { useToastStore } from '../store/useToastStore';
import { BRAND_INFO } from '../data/catalog';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo') || '/collections';
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    try {
      const res = await apiRequest<{
        user: {
          id: string;
          name: string;
          role: string;
          requiresMfaSetup: boolean;
          requiresMfaVerify: boolean;
        };
        csrfToken: string;
      }>('/auth/login', {
        method: 'POST',
        body: values,
      });

      setCsrfToken(res.csrfToken);
      pushToast({
        title: `Welcome back, ${res.user.name.split(' ')[0]}!`,
        variant: 'success',
      });

      if (res.user.requiresMfaSetup || res.user.requiresMfaVerify) {
        navigate('/admin/2fa', { replace: true });
        return;
      }
      navigate(decodeURIComponent(returnTo), { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  return (
    <CustomerLayout>
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-12 sm:py-16">
        <img
          src={BRAND_INFO.logoPath}
          alt="Zevora logo"
          className="h-20 w-20 rounded-full border-2 border-gold/60 object-cover shadow-soft"
        />
        <h1 className="mt-4 font-display text-3xl font-bold text-wine">Welcome Back</h1>
        <p className="mt-1 text-center text-sm text-ink-muted">
          Sign in securely with an HttpOnly session cookie — never stored in localStorage.
        </p>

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
            <label htmlFor="login-email" className="label-text">Email Address</label>
            <input id="login-email" type="email" autoComplete="email" {...register('email')} className="input-field" />
            {errors.email && <p className="mt-1 text-xs text-rose-700">{errors.email.message}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="label-text mb-0">Password</label>
              <Link to="/reset-password" className="text-[11px] font-semibold text-wine hover:underline">
                Forgot password?
              </Link>
            </div>
            <input id="login-password" type="password" autoComplete="current-password" {...register('password')} className="input-field mt-1.5" />
            {errors.password && <p className="mt-1 text-xs text-rose-700">{errors.password.message}</p>}
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-3.5">
            <LogIn className="h-4 w-4" />
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>

          <p className="pt-2 text-center text-xs text-ink-muted">
            New to Zevora?{' '}
            <Link to={`/signup?returnTo=${encodeURIComponent(returnTo)}`} className="font-semibold text-wine underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </form>
      </div>
    </CustomerLayout>
  );
}
