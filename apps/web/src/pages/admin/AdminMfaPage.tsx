import { useEffect, useState } from 'react';
import { Check, Copy, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getMfaStatus } from '../../services/authService';
import { apiRequest } from '../../services/apiClient';
import { useToastStore } from '../../store/useToastStore';

const PENDING_FACTOR_KEY = 'zevora_pending_mfa_factor_id';

interface MfaSetupData {
  otpauthUrl: string;
  manualKey: string;
  qrCode?: string;
  factorId?: string;
}

export default function AdminMfaPage() {
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();
  const [setupData, setSetupData] = useState<MfaSetupData | null>(null);
  const [existingFactorId, setExistingFactorId] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(PENDING_FACTOR_KEY);
    } catch {
      return null;
    }
  });
  const [hasPendingUnverified, setHasPendingUnverified] = useState(false);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [verifiedNow, setVerifiedNow] = useState(false);
  const [code, setCode] = useState('');
  const [settingUp, setSettingUp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    void getMfaStatus().then((status) => {
      if (!active) return;
      if (status.hasVerifiedTotp && status.factorId) {
        setExistingFactorId(status.factorId);
        setHasPendingUnverified(false);
        setNeedsVerify(status.requiresMfaVerify);
        setVerifiedNow(!status.requiresMfaVerify);
        try {
          window.sessionStorage.removeItem(PENDING_FACTOR_KEY);
        } catch {
          // ignore storage errors
        }
      } else if (status.hasUnverifiedTotp && status.unverifiedFactorId) {
        setExistingFactorId(status.unverifiedFactorId);
        setHasPendingUnverified(true);
        setNeedsVerify(false);
        setVerifiedNow(false);
        try {
          window.sessionStorage.setItem(PENDING_FACTOR_KEY, status.unverifiedFactorId);
        } catch {
          // ignore storage errors
        }
      } else {
        setExistingFactorId(null);
        setHasPendingUnverified(false);
        setNeedsVerify(false);
        setVerifiedNow(false);
        try {
          window.sessionStorage.removeItem(PENDING_FACTOR_KEY);
        } catch {
          // ignore storage errors
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const copyManualKey = async () => {
    if (!setupData?.manualKey) return;
    try {
      await navigator.clipboard.writeText(setupData.manualKey);
      setCopiedKey(true);
      pushToast({ title: 'Authenticator key copied', variant: 'success' });
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      pushToast({ title: 'Select and copy the key manually', variant: 'info' });
    }
  };

  const startSetup = async () => {
    setErrorMessage(null);
    setSettingUp(true);
    try {
      const res = await apiRequest<MfaSetupData>('/auth/2fa/setup', {
        method: 'POST',
      });
      setSetupData(res);
      setHasPendingUnverified(true);
      setVerifiedNow(false);
      setCopiedKey(false);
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
      const message = err instanceof Error ? err.message : 'Setup failed';
      setErrorMessage(message);
      pushToast({ title: message, variant: 'error' });
    } finally {
      setSettingUp(false);
    }
  };

  const confirmEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      const message = 'Enter the 6-digit code from your authenticator app.';
      setErrorMessage(message);
      pushToast({ title: message, variant: 'error' });
      return;
    }

    setErrorMessage(null);
    setVerifying(true);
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
        body: { code: cleaned, factorId: activeFactorId },
      });
      try {
        window.sessionStorage.removeItem(PENDING_FACTOR_KEY);
      } catch {
        // ignore storage errors
      }
      if (res.factorId) setExistingFactorId(res.factorId);
      setSetupData(null);
      setHasPendingUnverified(false);
      setRecoveryCodes(res.recoveryCodes);
      setNeedsVerify(false);
      setVerifiedNow(true);
      setCode('');
      pushToast({ title: '2FA verified successfully', variant: 'success' });
      if (needsVerify) {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid code';
      setErrorMessage(message);
      pushToast({ title: message, variant: 'error' });
    } finally {
      setVerifying(false);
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
        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {errorMessage}
          </div>
        )}

        {verifiedNow && !setupData && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
            <span>
              Two-factor authentication is <strong>active and verified</strong> for this session.
            </span>
            <Link to="/admin" className="font-semibold text-emerald-900 underline underline-offset-4">
              Go to Admin Dashboard
            </Link>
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
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="6-digit code"
                className="input-field w-40 bg-white font-mono tracking-[0.2em]"
              />
              <button type="submit" disabled={verifying} className="btn-primary">
                {verifying ? 'Verifying...' : 'Verify Session'}
              </button>
            </div>
            <p className="text-[11px] text-amber-800">
              To add or replace an authenticator key, verify this session first.
            </p>
          </form>
        )}

        {!needsVerify && hasPendingUnverified && existingFactorId && !setupData && (
          <form onSubmit={confirmEnable} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs">
            <p className="font-semibold text-amber-900">
              You have an unconfirmed authenticator setup. Enter the 6-digit code from your authenticator app to confirm it, or generate a new key below:
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="6-digit code"
                className="input-field w-40 bg-white font-mono tracking-[0.2em]"
              />
              <button type="submit" disabled={verifying} className="btn-primary">
                {verifying ? 'Confirming...' : 'Confirm & Enable 2FA'}
              </button>
            </div>
          </form>
        )}

        {!needsVerify && (
          <button
            type="button"
            onClick={() => void startSetup()}
            disabled={settingUp || verifying}
            className="btn-primary"
          >
            <ShieldCheck className="h-4 w-4" />
            {settingUp ? 'Generating Key...' : 'Generate New Authenticator Key'}
          </button>
        )}

        {setupData && (
          <div className="space-y-4 rounded-xl border border-[#E5DBD6] bg-white p-4 text-xs">
            <p className="font-semibold text-[#2B171B]">
              Scan this QR code or add the key manually in your authenticator app (Google Authenticator, Authy, 1Password, etc.):
            </p>
            {setupData.qrCode && (
              <div className="flex justify-center rounded-xl border border-[#E5DBD6] bg-[#FCFAF8] p-3">
                <img
                  src={setupData.qrCode}
                  alt="Scan this QR code with your authenticator app"
                  className="h-44 w-44 rounded-lg bg-white p-1"
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              <code className="block flex-1 break-all rounded-lg bg-[#F6EFEA] px-3 py-2 font-mono text-sm font-bold text-[#541320]">
                {setupData.manualKey}
              </code>
              <button
                type="button"
                onClick={() => void copyManualKey()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E5DBD6] bg-[#FCFAF8] px-3 py-2 text-xs font-semibold text-[#541320] hover:bg-[#EFE6E1]"
              >
                {copiedKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey ? 'Copied' : 'Copy'}
              </button>
            </div>
            <form onSubmit={confirmEnable} className="space-y-2">
              <label htmlFor="mfa-code" className="block font-medium text-[#4A3B3F]">
                Enter the 6-digit code shown in your app to confirm:
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="mfa-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  placeholder="6-digit code"
                  className="input-field w-40 bg-white font-mono tracking-[0.2em]"
                />
                <button type="submit" disabled={verifying} className="btn-primary">
                  {verifying ? 'Verifying...' : 'Verify & Enable 2FA'}
                </button>
              </div>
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
