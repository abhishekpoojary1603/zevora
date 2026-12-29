import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import {
  getCurrentAdmin,
  getCurrentUser,
  getMfaStatus,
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
  login: (email: string, password: string) => Promise<{ user: User; requiresMfaSetup: boolean; requiresMfaVerify: boolean }>;
  signup: (input: { name: string; email: string; phone: string; password: string }) => Promise<User | null>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  saveProfile: (patch: Pick<User, 'name' | 'phone'>) => Promise<User>;
  adminLogin: (email: string, password: string) => Promise<{ admin: User; requiresMfaSetup: boolean; requiresMfaVerify: boolean }>;
  adminLogout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  admin: null,
  hydrated: false,
  adminHydrated: false,

  hydrate: async () => {
    try {
      const user = await getCurrentUser();
      set({ user, hydrated: true });
    } catch {
      set({ user: null, hydrated: true });
    }
  },

  hydrateAdmin: async () => {
    try {
      const admin = await getCurrentAdmin();
      set({ admin, adminHydrated: true });
    } catch {
      set({ admin: null, adminHydrated: true });
    }
  },

  login: async (email, password) => {
    const user = await loginCustomer(email, password);
    let requiresMfaSetup = false;
    let requiresMfaVerify = false;
    if (user.role === 'admin') {
      const mfa = await getMfaStatus();
      requiresMfaSetup = mfa.requiresMfaSetup;
      requiresMfaVerify = mfa.requiresMfaVerify;
      set({ user, admin: user, hydrated: true, adminHydrated: true });
    } else {
      set({ user, hydrated: true });
    }
    return { user, requiresMfaSetup, requiresMfaVerify };
  },

  signup: async (input) => {
    const res = await signupCustomer(input);
    if (res.user) {
      set({ user: res.user, hydrated: true });
    }
    return res.user;
  },

  logout: async () => {
    await logoutCustomer();
    set({ user: null, admin: null });
  },

  refreshUser: async () => {
    try {
      const user = await getCurrentUser();
      set({ user });
    } catch {
      set({ user: null });
    }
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
    const mfa = await getMfaStatus();
    set({ admin, user: admin, adminHydrated: true, hydrated: true });
    return {
      admin,
      requiresMfaSetup: mfa.requiresMfaSetup,
      requiresMfaVerify: mfa.requiresMfaVerify,
    };
  },

  adminLogout: async () => {
    await logoutAdmin();
    set({ admin: null, user: null });
  },
}));

// Sync auth state automatically with Supabase Auth events (login, logout, token refresh, cross-tab)
if (supabase) {
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      useAuthStore.setState({ user: null, admin: null });
    } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      void useAuthStore.getState().refreshUser();
      void useAuthStore.getState().hydrateAdmin();
    }
  });
}

// Keep customer session synced if admin blocks the user in another tab/panel
subscribeTopic('users', () => {
  void useAuthStore.getState().refreshUser();
});
