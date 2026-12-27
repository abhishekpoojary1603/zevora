import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, MapPin, Package, Plus, Trash2, User } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';
import { EmptyState, Modal } from '../components/ui';
import { useAuthStore } from '../store/useAuthStore';
import { useToastStore } from '../store/useToastStore';
import { deleteAddress, saveAddress } from '../services/authService';
import type { Address } from '../types';

export default function ProfilePage() {
  const { user, saveProfile, logout, refreshUser } = useAuthStore();
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [addrModal, setAddrModal] = useState(false);
  const [newAddr, setNewAddr] = useState<Omit<Address, 'id'>>({
    label: 'Home',
    recipientName: user?.name ?? '',
    phone: user?.phone ?? '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pinCode: '',
    isDefault: true,
  });

  if (!user) {
    return (
      <CustomerLayout>
        <div className="mx-auto max-w-xl px-4 py-20">
          <EmptyState
            icon={<User className="h-6 w-6" />}
            title="You are not signed in"
            description="Sign in to manage your profile details, saved addresses, and hamper orders."
            action={
              <Link to="/login?returnTo=/profile" className="btn-primary">
                Sign In
              </Link>
            }
          />
        </div>
      </CustomerLayout>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingProfile(true);
    try {
      await saveProfile({ name, phone });
      pushToast({ title: 'Profile updated', variant: 'success' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddr.line1.trim() || !newAddr.city.trim() || !/^\d{6}$/.test(newAddr.pinCode)) {
      pushToast({ title: 'Enter address, city and valid 6-digit PIN', variant: 'error' });
      return;
    }
    await saveAddress(user.id, newAddr);
    await refreshUser();
    setAddrModal(false);
    setNewAddr({
      label: 'Home',
      recipientName: user.name,
      phone: user.phone,
      line1: '',
      line2: '',
      city: '',
      state: '',
      pinCode: '',
      isDefault: false,
    });
    pushToast({ title: 'Address saved', variant: 'success' });
  };

  const handleRemoveAddress = async (id: string) => {
    await deleteAddress(user.id, id);
    await refreshUser();
    pushToast({ title: 'Address removed', variant: 'info' });
  };

  const handleLogout = async () => {
    await logout();
    pushToast({ title: 'Signed out', variant: 'info' });
    navigate('/collections');
  };

  return (
    <CustomerLayout>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
              Your Account
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold text-wine sm:text-4xl">
              {user.name}
            </h1>
            <p className="text-xs text-ink-muted">{user.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/orders" className="btn-secondary px-4 py-2 text-xs">
              <Package className="h-3.5 w-3.5" />
              My Orders
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="grid gap-7 md:grid-cols-2">
          {/* Profile details */}
          <form onSubmit={handleSaveProfile} className="glass-card space-y-4 rounded-3xl p-6 shadow-soft">
            <h2 className="font-display text-2xl font-bold text-wine">Personal Details</h2>
            <div>
              <label htmlFor="pf-name" className="label-text">Name</label>
              <input
                id="pf-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="pf-phone" className="label-text">Phone</label>
              <input
                id="pf-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input-field"
              />
            </div>
            <button type="submit" disabled={savingProfile} className="btn-primary">
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </form>

          {/* Saved addresses */}
          <div className="glass-card rounded-3xl p-6 shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold text-wine">Saved Addresses</h2>
              <button
                type="button"
                onClick={() => setAddrModal(true)}
                className="inline-flex items-center gap-1 rounded-full bg-blush px-3.5 py-1.5 text-xs font-semibold text-wine hover:bg-blush-deep"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            {user.addresses.length === 0 ? (
              <p className="mt-5 text-sm text-ink-muted">
                No saved addresses yet. Add one for faster hamper gifting.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {user.addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-gold/25 bg-ivory/80 p-4 text-xs"
                  >
                    <div>
                      <p className="inline-flex items-center gap-1.5 font-bold text-wine">
                        <MapPin className="h-3.5 w-3.5 text-gold-dark" />
                        {addr.label}
                        {addr.isDefault && (
                          <span className="rounded-full bg-gold/25 px-2 py-0.5 text-[10px]">
                            Default
                          </span>
                        )}
                      </p>
                      <p className="mt-1 font-medium text-ink">{addr.recipientName}</p>
                      <p className="text-ink-muted">
                        {addr.line1}, {addr.city}, {addr.state} — {addr.pinCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete address"
                      onClick={() => void handleRemoveAddress(addr.id)}
                      className="rounded-full p-1.5 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal open={addrModal} onClose={() => setAddrModal(false)} title="Add Address">
        <form onSubmit={handleAddAddress} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Label</label>
              <input
                value={newAddr.label}
                onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                placeholder="Home / Office / Partner"
                className="input-field py-2.5"
              />
            </div>
            <div>
              <label className="label-text">Recipient Name</label>
              <input
                value={newAddr.recipientName}
                onChange={(e) => setNewAddr({ ...newAddr, recipientName: e.target.value })}
                className="input-field py-2.5"
              />
            </div>
          </div>
          <div>
            <label className="label-text">Phone</label>
            <input
              value={newAddr.phone}
              onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
              className="input-field py-2.5"
            />
          </div>
          <div>
            <label className="label-text">Address Line 1</label>
            <input
              value={newAddr.line1}
              onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
              className="input-field py-2.5"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              value={newAddr.city}
              onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
              placeholder="City"
              className="input-field py-2.5"
            />
            <input
              value={newAddr.state}
              onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
              placeholder="State"
              className="input-field py-2.5"
            />
            <input
              value={newAddr.pinCode}
              maxLength={6}
              onChange={(e) => setNewAddr({ ...newAddr, pinCode: e.target.value })}
              placeholder="PIN Code"
              className="input-field py-2.5"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddrModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Address
            </button>
          </div>
        </form>
      </Modal>
    </CustomerLayout>
  );
}
