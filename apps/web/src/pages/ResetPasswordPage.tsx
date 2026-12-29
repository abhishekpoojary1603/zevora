import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KeyRound, Mail } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { supabase } from '../lib/supabase';
import { apiRequest } from '../services/apiClient';
import { useToastStore } from '../store/useToastStore';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const code = params.get('code') || '';
  const tokenHash = params.get('token_hash') || params.get('token') || '';
  const urlType = params.get('type') || '';
  const pushToast = useToastStore((s) => s.push);

  const [recoveryReady, setRecoveryReady] = useState(
    Boolean(code || tokenHash || urlType === 'recovery' || window.location.hash.includes('type=recovery'))
  );
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    if (code) {
      void supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
        if (!error) setRecoveryReady(true);
      });
    } else if (tokenHash && urlType === 'recovery') {
      void supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' }).then(({ error }) => {
        if (!error) setRecoveryReady(true);
      });
    }
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryReady(true);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [code, tokenHash, urlType]);

  const token = recoveryReady ? 'recovery' : '';

  const handleRequestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setDoneMessage(res.message);
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Request failed', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 10) {
      pushToast({ title: 'Password must be at least 10 characters', variant: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
      });
      setDoneMessage(res.message);
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Reset failed', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="glass-card rounded-3xl p-7 shadow-luxury">
          <div className="text-center">
            {token ? (
              <KeyRound className="mx-auto h-10 w-10 text-wine" />
            ) : (
              <Mail className="mx-auto h-10 w-10 text-wine" />
            )}
            <h1 className="mt-3 font-display text-3xl font-bold text-wine">
              {token ? 'Set New Password' : 'Forgot Password'}
            </h1>
            <p className="mt-1 text-xs text-ink-muted">
              {token
                ? 'Minimum 10 characters with letters and a number or symbol. Resets sign out all devices.'
                : 'We will send a single-use reset link if an account exists for that email.'}
            </p>
          </div>

          {doneMessage ? (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs text-emerald-900">
              <p>{doneMessage}</p>
              <Link to="/login" className="btn-primary mt-4">
                Back to Sign In
              </Link>
            </div>
          ) : token ? (
            <form onSubmit={handleReset} className="mt-6 space-y-4">
              <div>
                <label htmlFor="rp-pw" className="label-text">New Password</label>
                <input
                  id="rp-pw"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="input-field"
                  placeholder="At least 10 characters"
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
                {submitting ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRequestLink} className="mt-6 space-y-4">
              <div>
                <label htmlFor="fp-email" className="label-text">Email Address</label>
                <input
                  id="fp-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field"
                  placeholder="you@example.com"
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
                {submitting ? 'Sending...' : 'Send Reset Link'}
              </button>
            </form>
          )}
        </div>
      </div>
    </CustomerLayout>
  );
}
