import { useEffect, useState } from 'react';
import { Ban, CheckCircle2, Eye } from 'lucide-react';
import { getAllUsers, toggleUserBlocked } from '../../services/userService';
import { subscribeTopic } from '../../services/storage';
import { Modal } from '../../components/ui';
import { useToastStore } from '../../store/useToastStore';
import { formatDate } from '../../utils/dates';
import type { User } from '../../types';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<User | null>(null);
  const pushToast = useToastStore((s) => s.push);

  const load = async () => {
    setUsers(await getAllUsers());
  };

  useEffect(() => {
    void load();
    return subscribeTopic('users', () => void load());
  }, []);

  const handleToggleBlock = async (user: User) => {
    try {
      const updated = await toggleUserBlocked(user.id);
      pushToast({
        title: updated.isBlocked ? 'User blocked' : 'User unblocked',
        description: updated.email,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: err instanceof Error ? err.message : 'Action not allowed',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#2B171B]">Manage Users</h1>
        <p className="mt-1 text-sm text-[#7A666C]">
          Inspect customer profiles and block or unblock accounts.
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#E5DBD6] bg-[#FCFAF8] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-[#F5EFEA] text-[11px] uppercase tracking-wider text-[#7A666C]">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Joined</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE7E2]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAF5F1]">
                  <td className="px-5 py-3.5 font-semibold text-[#2B171B]">{u.name}</td>
                  <td className="px-5 py-3.5 text-[#5A494E]">{u.email}</td>
                  <td className="px-5 py-3.5 capitalize">{u.role}</td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        u.isBlocked
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {u.isBlocked ? 'Blocked' : 'Active'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-[#7A666C]">{formatDate(u.createdAt)}</td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => setSelected(u)}
                        className="rounded-lg border border-[#E5DBD6] p-1.5 text-[#541320] hover:bg-[#EFE6E1]"
                        aria-label={`View ${u.name}`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => void handleToggleBlock(u)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            u.isBlocked
                              ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                          }`}
                        >
                          {u.isBlocked ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Unblock
                            </>
                          ) : (
                            <>
                              <Ban className="h-3.5 w-3.5" /> Block
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.name}>
        {selected && (
          <div className="space-y-3 text-xs">
            <p><strong>Email:</strong> {selected.email}</p>
            <p><strong>Phone:</strong> {selected.phone}</p>
            <p><strong>Role:</strong> {selected.role}</p>
            <p><strong>Saved Addresses:</strong> {selected.addresses.length}</p>
            {selected.addresses.map((a) => (
              <div key={a.id} className="rounded-xl border border-[#E5DBD6] bg-[#FAF5F1] p-3">
                <p className="font-semibold">{a.label} — {a.recipientName}</p>
                <p className="text-[#5A494E]">{a.line1}, {a.city}, {a.state} {a.pinCode}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
