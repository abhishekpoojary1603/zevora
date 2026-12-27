import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { formatDateTime } from '../../utils/dates';

interface AuditRow {
  id: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadataRedacted: Record<string, unknown> | null;
  createdAt: string;
}

export default function AdminAuditLogsPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ items: AuditRow[] }>('/admin/audit-logs?limit=50')
      .then((res) => setRows(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load audit logs from API.'));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="inline-flex items-center gap-2 font-display text-3xl font-bold text-[#2B171B]">
          <Shield className="h-6 w-6 text-[#541320]" />
          Audit Logs (Append-Only)
        </h1>
        <p className="mt-1 text-sm text-[#7A666C]">
          Immutable record of admin, authentication, payment, and privacy events retained for at least 1 year.
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
          {error} *(Start the NestJS API + PostgreSQL stack to inspect live audit events.)*
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="bg-[#F5EFEA] text-[11px] uppercase tracking-wider text-[#7A666C]">
                <tr>
                  <th className="px-4 py-3">Time (IST)</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7E2]">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                    <td className="px-4 py-3 font-semibold">{r.actorRole}</td>
                    <td className="px-4 py-3 font-mono text-[#541320]">{r.action}</td>
                    <td className="px-4 py-3">{r.resourceType}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#6A5A5E]">
                      {r.metadataRedacted ? JSON.stringify(r.metadataRedacted) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
