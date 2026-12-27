import { create } from 'zustand';
import {
  getCurrentAdmin,
  getCurrentUser,
  loginAdmin,
  loginCustomer,
  logoutAdmin,
  logoutCustomer,
  signupCustomer,
  updateProfile,
} from '../services/authService';
import { subscribeTopic } from '../services/storage';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  admin: User | null;
  hydrated: boolean;
  adminHydrated: boolean;
  hydrate: () => Promise<void>;
  hydrateAdmin: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  signup: (input: { name: string; email: string; phone: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  saveProfile: (patch: Pick<User, 'name' | 'phone'>) => Promise<User>;
  adminLogin: (email: string, password: string) => Promise<User>;
  adminLogout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  admin: null,
  hydrated: false,
  adminHydrated: false,

  hydrate: async () => {
    const user = await getCurrentUser();
    set({ user, hydrated: true });
  },

  hydrateAdmin: async () => {
    const admin = await getCurrentAdmin();
    set({ admin, adminHydrated: true });
  },

  login: async (email, password) => {
    const user = await loginCustomer(email, password);
    set({ user });
    return user;
  },

  signup: async (input) => {
    const user = await signupCustomer(input);
    set({ user });
    return user;
  },

  logout: async () => {
    await logoutCustomer();
    set({ user: null });
  },

  refreshUser: async () => {
    const user = await getCurrentUser();
    set({ user });
  },

  saveProfile: async (patch) => {
    const current = get().user;
    if (!current) throw new Error('Not signed in');
    const updated = await updateProfile(current.id, patch);
    set({ user: updated });
    return updated;
  },

  adminLogin: async (email, password) => {
    const admin = await loginAdmin(email, password);
    set({ admin });
    return admin;
  },

  adminLogout: async () => {
    await logoutAdmin();
    set({ admin: null });
  },
}));

// Keep customer session synced if admin blocks the user in another tab/panel
subscribeTopic('users', () => {
  void useAuthStore.getState().refreshUser();
});
