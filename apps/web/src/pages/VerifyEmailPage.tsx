import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MailWarning } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { apiRequest } from '../services/apiClient';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const tokenHash = params.get('token_hash') || params.get('token') || '';
  const type = params.get('type') || 'email';
  const code = params.get('code') || '';
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email link...');

  useEffect(() => {
    apiRequest<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: { tokenHash, type, code },
    })
      .then((res) => {
        setState('success');
        setMessage(res.message);
      })
      .catch((err) => {
        setState('error');
        setMessage(err instanceof Error ? err.message : 'Invalid or expired link.');
      });
  }, [code, tokenHash, type]);

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <div className="glass-card rounded-3xl p-8 shadow-luxury">
          {state === 'success' ? (
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
          ) : state === 'error' ? (
            <MailWarning className="mx-auto h-12 w-12 text-rose-700" />
          ) : (
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-gold/30 border-t-wine" />
          )}
          <h1 className="mt-4 font-display text-2xl font-bold text-wine">
            {state === 'success' ? 'Email Verified' : state === 'error' ? 'Link Invalid' : 'Checking Link'}
          </h1>
          <p className="mt-2 text-sm text-ink-muted">{message}</p>
          <Link to="/login" className="btn-primary mt-6">
            Continue to Sign In
          </Link>
        </div>
      </div>
    </CustomerLayout>
  );
}
