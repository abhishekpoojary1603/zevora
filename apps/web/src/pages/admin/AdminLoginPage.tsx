import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useToastStore } from '../../store/useToastStore';
import { BRAND_INFO } from '../../data/catalog';

export default function AdminLoginPage() {
  const adminLogin = useAuthStore((s) => s.adminLogin);
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await adminLogin(email, password);
      pushToast({ title: 'Welcome to Admin Studio', variant: 'success' });
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F3F0] px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#E5DBD6] bg-[#FCFAF8] p-8 shadow-luxury">
        <div className="flex flex-col items-center text-center">
          <img
            src={BRAND_INFO.logoPath}
            alt="Zevora logo"
            className="h-16 w-16 rounded-full border border-gold/60 object-cover"
          />
          <h1 className="mt-4 font-display text-2xl font-bold text-[#2B171B]">
            Zevora Admin Portal
          </h1>
          <p className="mt-1 text-xs text-[#7A666C]">
            Mock admin sign-in (real auth &amp; RBAC require a backend).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="adm-email" className="label-text">Admin Email</label>
            <input
              id="adm-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@zevora.example"
              className="input-field bg-white"
            />
          </div>
          <div>
            <label htmlFor="adm-pw" className="label-text">Password</label>
            <input
              id="adm-pw"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-field bg-white"
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3.5">
            <ShieldCheck className="h-4 w-4" />
            {submitting ? 'Verifying...' : 'Sign In to Dashboard'}
          </button>

          <button
            type="button"
            onClick={() => {
              setEmail('admin@zevora.example');
              setPassword('admin123');
              setError(null);
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#DFD2CC] bg-[#F6EFEA] px-4 py-2.5 text-xs font-semibold text-[#541320] hover:bg-[#EFE4DD]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Fill Demo Admin Credentials
          </button>
        </form>

        <Link
          to="/collections"
          className="mt-6 inline-flex w-full items-center justify-center gap-1.5 text-xs font-medium text-[#7A666C] hover:text-[#541320]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Return to Customer Storefront
        </Link>
      </div>
    </div>
  );
}
