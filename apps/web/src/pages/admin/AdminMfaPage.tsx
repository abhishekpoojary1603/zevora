import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getMfaStatus } from '../../services/authService';
import { apiRequest } from '../../services/apiClient';
import { useToastStore } from '../../store/useToastStore';

const PENDING_FACTOR_KEY = 'zevora_pending_mfa_factor_id';

export default function AdminMfaPage() {
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const [setupData, setSetupData] = useState<{ otpauthUrl: string; manualKey: string; factorId?: string } | null>(null);
  const [existingFactorId, setExistingFactorId] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(PENDING_FACTOR_KEY);
    } catch {
      return null;
    }
  });
  const [needsVerify, setNeedsVerify] = useState(false);
  const [verifiedNow, setVerifiedNow] = useState(false);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  useEffect(() => {
    void getMfaStatus().then((status) => {
      if (status.hasVerifiedTotp && status.factorId) {
        setExistingFactorId(status.factorId);
        setNeedsVerify(status.requiresMfaVerify);
        setVerifiedNow(!status.requiresMfaVerify);
        try {
          window.sessionStorage.removeItem(PENDING_FACTOR_KEY);
        } catch {
          // ignore storage errors
        }
      }
    });
  }, []);

  const startSetup = async () => {
    try {
      const res = await apiRequest<{ otpauthUrl: string; manualKey: string; factorId?: string }>('/auth/2fa/setup', {
        method: 'POST',
      });
      setSetupData(res);
      if (res.factorId) {
        setExistingFactorId(res.factorId);
        try {
          window.sessionStorage.setItem(PENDING_FACTOR_KEY, res.factorId);
        } catch {
          // ignore storage errors
        }
      }
      setCode('');
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Setup failed', variant: 'error' });
    }
  };

  const confirmEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let pendingId: string | null = null;
      try {
        pendingId = window.sessionStorage.getItem(PENDING_FACTOR_KEY);
      } catch {
        pendingId = null;
      }
      const activeFactorId = setupData?.factorId ?? existingFactorId ?? pendingId ?? undefined;

      const res = await apiRequest<{ recoveryCodes: string[]; factorId?: string }>('/auth/2fa/enable', {
        method: 'POST',
        body: { code, factorId: activeFactorId },
      });
      try {
        window.sessionStorage.removeItem(PENDING_FACTOR_KEY);
      } catch {
        // ignore storage errors
      }
      if (res.factorId) setExistingFactorId(res.factorId);
      setSetupData(null);
      setRecoveryCodes(res.recoveryCodes);
      setNeedsVerify(false);
      setVerifiedNow(true);
      setCode('');
      pushToast({ title: '2FA verified successfully', variant: 'success' });
      if (needsVerify) {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Invalid code', variant: 'error' });
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#2B171B]">
          Two-Factor Authentication (2FA)
        </h1>
        <p className="mt-1 text-sm text-[#7A666C]">
          Mandatory authenticator-app TOTP protection for all Admin &amp; Staff accounts.
        </p>
      </div>

      <div className="rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] p-6 shadow-sm space-y-4">
        {verifiedNow && !setupData && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
            Two-factor authentication is <strong>active and verified</strong> for this session.
          </div>
        )}

        {needsVerify && existingFactorId && !setupData && (
          <form onSubmit={confirmEnable} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs">
            <p className="font-semibold text-amber-900">
              Enter the 6-digit code from your authenticator app to verify this admin session:
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={6}
                placeholder="6-digit code"
                className="input-field w-40 bg-white font-mono"
              />
              <button type="submit" className="btn-primary">
                Verify Session
              </button>
            </div>
          </form>
        )}

        <button type="button" onClick={() => void startSetup()} className="btn-primary">
          <ShieldCheck className="h-4 w-4" />
          Generate New Authenticator Key
        </button>

        {setupData && (
          <div className="space-y-4 rounded-xl border border-[#E5DBD6] bg-white p-4 text-xs">
            <p className="font-semibold text-[#2B171B]">
              Add this key to your authenticator app (Google Authenticator, Authy, 1Password, etc.):
            </p>
            <code className="block break-all rounded-lg bg-[#F6EFEA] px-3 py-2 font-mono text-sm font-bold text-[#541320]">
              {setupData.manualKey}
            </code>
            <form onSubmit={confirmEnable} className="flex flex-wrap gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={6}
                placeholder="6-digit code"
                className="input-field w-40 bg-white font-mono"
              />
              <button type="submit" className="btn-primary">
                Verify &amp; Enable 2FA
              </button>
            </form>
          </div>
        )}

        {recoveryCodes && recoveryCodes.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <p className="font-bold">Save these single-use recovery codes somewhere safe now — they will not be shown again:</p>
            <div className="mt-3 grid grid-cols-2 gap-2 font-mono">
              {recoveryCodes.map((c) => (
                <span key={c} className="rounded bg-white px-2.5 py-1.5 text-center font-bold">
                  {c}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
