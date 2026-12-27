import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { useToastStore } from '../../store/useToastStore';

export default function AdminMfaPage() {
  const pushToast = useToastStore((s) => s.push);
  const [setupData, setSetupData] = useState<{ otpauthUrl: string; manualKey: string } | null>(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const startSetup = async () => {
    try {
      const res = await apiRequest<{ otpauthUrl: string; manualKey: string }>('/auth/2fa/setup', {
        method: 'POST',
      });
      setSetupData(res);
    } catch (err) {
      pushToast({ title: err instanceof Error ? err.message : 'Setup failed', variant: 'error' });
    }
  };

  const confirmEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ recoveryCodes: string[] }>('/auth/2fa/enable', {
        method: 'POST',
        body: { code },
      });
      setRecoveryCodes(res.recoveryCodes);
      pushToast({ title: '2FA enabled successfully', variant: 'success' });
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

        {recoveryCodes && (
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
