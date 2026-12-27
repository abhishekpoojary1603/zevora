import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, ShieldCheck, Trash2, AlertCircle } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { apiRequest, setCsrfToken } from '../services/apiClient';
import { useToastStore } from '../store/useToastStore';

interface MyDataSummary {
  noticeVersion: string;
  grievanceOfficer: { name: string; email: string };
  retentionPolicy: {
    unusedUploadsHours: number;
    orderPhotosAfterDeliveryDays: number;
    securityLogsDays: number;
    statutoryOrderRecordsYears: number;
  };
  profile: { name: string; email: string; phone: string; adultConfirmed: boolean } | null;
  savedAddressCount: number;
  orderCount: number;
  consents: { id: string; purpose: string; granted: boolean; grantedAt: string; withdrawnAt: string | null }[];
  requests: { id: string; type: string; status: string; details: string; createdAt: string }[];
  note: string;
}

export default function PrivacySettingsPage() {
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();

  const [summary, setSummary] = useState<MyDataSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [complaint, setComplaint] = useState('');
  const [correction, setCorrection] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [ackRetention, setAckRetention] = useState(false);

  const load = async () => {
    try {
      const data = await apiRequest<MyDataSummary>('/privacy/my-data');
      setSummary(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in to manage your privacy settings.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleExport = async () => {
    try {
      const payload = await apiRequest<Record<string, unknown>>('/privacy/export', { method: 'POST' });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'zevora-my-data-export.json';
      a.click();
      URL.revokeObjectURL(url);
      pushToast({ title: 'Data export downloaded', variant: 'success' });
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Export failed', variant: 'error' });
    }
  };

  const handleWithdrawMarketing = async () => {
    try {
      await apiRequest('/privacy/consents/withdraw', { method: 'POST' });
      pushToast({ title: 'Marketing consent withdrawn', variant: 'success' });
      void load();
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Failed', variant: 'error' });
    }
  };

  const handleComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (complaint.trim().length < 5) return;
    await apiRequest('/privacy/complaints', { method: 'POST', body: { details: complaint } });
    setComplaint('');
    pushToast({ title: 'Privacy complaint submitted', variant: 'success' });
    void load();
  };

  const handleCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (correction.trim().length < 5) return;
    await apiRequest('/privacy/correction', { method: 'POST', body: { details: correction } });
    setCorrection('');
    pushToast({ title: 'Correction request submitted', variant: 'success' });
    void load();
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ackRetention || !deletePassword) {
      pushToast({ title: 'Enter password and confirm retention disclosure', variant: 'error' });
      return;
    }
    try {
      await apiRequest('/privacy/delete-account', {
        method: 'POST',
        body: { password: deletePassword, acknowledgeRetention: true },
      });
      setCsrfToken(null);
      pushToast({ title: 'Account erased / anonymised', variant: 'info' });
      navigate('/collections');
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Deletion failed', variant: 'error' });
    }
  };

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            India DPDP Act 2023
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-wine sm:text-4xl">
            Privacy Settings &amp; Data Controls
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            View, export, correct, withdraw consent, raise a complaint, or permanently anonymise your account.
          </p>
        </div>

        {error && (
          <div className="glass-card flex items-start gap-3 rounded-3xl p-6 text-sm text-wine">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-roseaccent" />
            <div>
              <p>{error}</p>
              <Link to="/login?returnTo=/privacy-settings" className="btn-primary mt-4 px-5 py-2 text-xs">
                Sign In
              </Link>
            </div>
          </div>
        )}

        {summary && (
          <>
            <section className="glass-card space-y-3 rounded-3xl p-6 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="inline-flex items-center gap-2 font-display text-xl font-bold text-wine">
                  <ShieldCheck className="h-5 w-5 text-gold-dark" />
                  Your Stored Data
                </h2>
                <button type="button" onClick={() => void handleExport()} className="btn-secondary px-4 py-2 text-xs">
                  <Download className="h-3.5 w-3.5" />
                  Export JSON
                </button>
              </div>
              <p className="text-xs text-ink-muted">{summary.note}</p>
              <div className="grid gap-3 pt-2 text-xs sm:grid-cols-3">
                <div className="rounded-2xl bg-blush/50 p-3">
                  <p className="text-ink-soft">Saved Addresses</p>
                  <p className="font-display text-xl font-bold text-wine">{summary.savedAddressCount}</p>
                </div>
                <div className="rounded-2xl bg-blush/50 p-3">
                  <p className="text-ink-soft">Orders</p>
                  <p className="font-display text-xl font-bold text-wine">{summary.orderCount}</p>
                </div>
                <div className="rounded-2xl bg-blush/50 p-3">
                  <p className="text-ink-soft">Grievance Officer</p>
                  <p className="font-semibold text-wine">{summary.grievanceOfficer.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button type="button" onClick={() => void handleWithdrawMarketing()} className="btn-secondary px-4 py-2 text-xs">
                  Withdraw Optional Marketing Consent
                </button>
              </div>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <form onSubmit={handleCorrection} className="glass-card space-y-3 rounded-3xl p-6 shadow-soft">
                <h3 className="font-display text-lg font-bold text-wine">Request Data Correction</h3>
                <textarea rows={3} value={correction} onChange={(e) => setCorrection(e.target.value)} placeholder="Describe what needs correcting..." className="input-field resize-none text-xs" />
                <button type="submit" className="btn-primary px-5 py-2 text-xs">Submit Request</button>
              </form>

              <form onSubmit={handleComplaint} className="glass-card space-y-3 rounded-3xl p-6 shadow-soft">
                <h3 className="font-display text-lg font-bold text-wine">Raise a Privacy Complaint</h3>
                <textarea rows={3} value={complaint} onChange={(e) => setComplaint(e.target.value)} placeholder="Share your privacy concern for our Grievance Officer..." className="input-field resize-none text-xs" />
                <button type="submit" className="btn-primary px-5 py-2 text-xs">Submit Complaint</button>
              </form>
            </div>

            <form onSubmit={handleDeleteAccount} className="rounded-3xl border border-rose-200 bg-rose-50/70 p-6 space-y-4">
              <h3 className="inline-flex items-center gap-2 font-display text-xl font-bold text-rose-900">
                <Trash2 className="h-5 w-5" />
                Delete Account &amp; Erase Personal Data
              </h3>
              <p className="text-xs leading-relaxed text-rose-900/90">
                Your name, email, phone, saved addresses, cart, and wishlist will be permanently erased or anonymised and all active sessions revoked. Note: anonymised financial order totals ({summary.retentionPolicy.statutoryOrderRecordsYears} yrs) and immutable security logs ({summary.retentionPolicy.securityLogsDays} days) are retained where required by Indian law.
              </p>
              <label className="flex items-start gap-2.5 text-xs text-rose-900">
                <input type="checkbox" checked={ackRetention} onChange={(e) => setAckRetention(e.target.checked)} className="mt-0.5 accent-rose-700" />
                <span>I understand that legally required anonymised transaction and security logs are retained.</span>
              </label>
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Confirm your current password"
                className="input-field max-w-sm bg-white text-xs"
              />
              <button type="submit" className="rounded-full bg-rose-700 px-6 py-2.5 text-xs font-semibold text-white hover:bg-rose-800">
                Permanently Delete My Account
              </button>
            </form>
          </>
        )}
      </div>
    </CustomerLayout>
  );
}
