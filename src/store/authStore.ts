import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "../lib/supabase";
import { enforceRateLimit } from "../lib/rateLimit";
import { sanitizeText } from "../lib/sanitize";
import { needsMfaChallenge, verifyLoginChallenge } from "../lib/mfa";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
}

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  /** Pending registration awaiting email confirmation. */
  pendingEmail: string | null;
  /** Call once at app startup (see src/lib/useAuthInit.ts) to restore/subscribe to the real Supabase session. */
  init: () => Promise<void>;
  login: (email: string, password?: string) => Promise<void>;
  signInWithGoogle: (from?: string) => Promise<void>;
  /** Creates an account with email/password, then sends OTP for email verification. */
  register: (fullName: string, email: string, phone: string, password: string) => Promise<void>;
  /** Verifies OTP and signs in the newly created account. */
  verifyEmailOtp: (email: string, token: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      loading: false,
      error: null,
      pendingEmail: null,

      init: async () => {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) await hydrateFromSession(data.session.user.id, data.session.user.email || "", set);

        supabase.auth.onAuthStateChange(async (_event, session) => {
          if (session?.user) {
            await hydrateFromSession(session.user.id, session.user.email || "", set);
          } else {
            set({ user: null });
          }
        });
      },

      login: async (email, password) => {
        set({ loading: true, error: null });
        try {
          await enforceRateLimit(`login:${email.toLowerCase()}`, 8, 300);
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : "Too many attempts" });
          throw err;
        }
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: password || "" });
        if (error) {
          set({ loading: false, error: error.message });
          throw error;
        }
        if (data.user) await hydrateFromSession(data.user.id, data.user.email || "", set);
        set({ loading: false });
      },

      signInWithGoogle: async (from) => {
        set({ loading: true, error: null });
        try {
          const baseUrl = (import.meta.env.VITE_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "https://www.grailsofficial.in")).replace(/\/$/, "");
          const redirectTo = `${baseUrl}/auth/callback${from ? `?from=${encodeURIComponent(from)}` : ""}`;
          const { error } = await supabase.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo },
          });
          if (error) {
            set({ loading: false, error: error.message });
            throw error;
          }
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : "Google sign in failed" });
          throw err;
        }
      },

      register: async (fullName, email, phone, password) => {
        const cleanName = sanitizeText(fullName);
        set({ loading: true, error: null });
        try {
          await enforceRateLimit(`register:${email.toLowerCase()}`, 5, 600);
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : "Too many attempts" });
          throw err;
        }

        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: cleanName,
              phone,
            },
          },
        });

        if (signUpError) {
          set({ loading: false, error: signUpError.message });
          throw signUpError;
        }

        const { error: otpError } = await supabase.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: false,
          },
        });

        if (otpError) {
          set({ loading: false, error: otpError.message });
          throw otpError;
        }

        set({ loading: false, pendingEmail: email });
      },

      verifyEmailOtp: async (email, token) => {
        set({ loading: true, error: null });

        const { data, error } = await supabase.auth.verifyOtp({
          email,
          token,
          type: "email",
        });

        if (error) {
          set({ loading: false, error: error.message });
          throw error;
        }
        if (!data?.session) {
          set({ loading: false, error: "OTP verification failed" });
          throw new Error("OTP verification failed");
        }

        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) {
          set({ loading: false, error: userError?.message || "Verification failed" });
          throw userError || new Error("Verification failed");
        }

        await hydrateFromSession(userData.user.id, userData.user.email || email, set);
        set({ loading: false, pendingEmail: null });
      },

      logout: async () => {
        await supabase.auth.signOut();
        set({ user: null });
      },
    }),
    { name: "urbankicks-auth", partialize: (s) => ({ pendingEmail: s.pendingEmail }) }
  )
);

async function hydrateFromSession(userId: string, email: string, set: (partial: Partial<AuthState>) => void) {
  const { data: profile } = await supabase.from("profiles").select("full_name, phone").eq("id", userId).single();
  set({
    user: { id: userId, fullName: profile?.full_name || "", email, phone: profile?.phone || "" },
    error: null,
  });
}

// ---------------------------------------------------------------------------
// Admin auth — same Supabase session, but requires an active staff_members row
// ---------------------------------------------------------------------------
interface AdminAuthState {
  isAdmin: boolean;
  adminUser: { name: string; email: string; roleId: string } | null;
  loading: boolean;
  error: string | null;
  mfaPending: { factorId: string } | null;
  init: () => Promise<void>;
  login: (email: string, password?: string) => Promise<void>;
  verifyMfa: (code: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAdminAuthStore = create<AdminAuthState>()(
  persist(
    (set, get) => ({
      isAdmin: false,
      adminUser: null,
      loading: false,
      error: null,
      mfaPending: null,

      init: async () => {
        set({ loading: true });
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          await hydrateStaff(data.session.user.id, set);
        } else {
          set({ isAdmin: false, adminUser: null, mfaPending: null, error: null });
        }
        set({ loading: false });
      },

      login: async (email, password) => {
        set({ loading: true, error: null });
        try {
          await enforceRateLimit(`admin-login:${email.toLowerCase()}`, 5, 300);
        } catch (err) {
          set({ loading: false, error: err instanceof Error ? err.message : "Too many attempts" });
          throw err;
        }
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: password || "" });
        if (error) {
          set({ loading: false, error: error.message });
          throw error;
        }
        if (data.user) {
          const mfaCheck = await needsMfaChallenge();
          if (mfaCheck.required && mfaCheck.factorId) {
            set({ loading: false, mfaPending: { factorId: mfaCheck.factorId } });
            return;
          }
          await hydrateStaff(data.user.id, set, true);
        }
        set({ loading: false });
      },

      verifyMfa: async (code) => {
        const pending = get().mfaPending;
        if (!pending) return;
        set({ loading: true, error: null });
        try {
          await verifyLoginChallenge(pending.factorId, code);
          set({ mfaPending: null });
          const { data } = await supabase.auth.getUser();
          if (data.user) await hydrateStaff(data.user.id, set, true);
        } catch (err) {
          set({ error: err instanceof Error ? err.message : "Invalid code" });
          throw err;
        } finally {
          set({ loading: false });
        }
      },

      logout: async () => {
        await supabase.auth.signOut();
        set({ isAdmin: false, adminUser: null, mfaPending: null });
      },
    }),
    { name: "urbankicks-admin-auth", partialize: () => ({}) }
  )
);

async function hydrateStaff(userId: string, set: (partial: Partial<AdminAuthState>) => void, logLogin = false) {
  const { data: staff, error } = await supabase
    .from("staff_members")
    .select("name, email, role_id, active")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.warn("staff_members lookup failed during admin hydration:", error.message);
    set({ isAdmin: false, adminUser: null, error: null });
    return;
  }

  if (!staff || !staff.active) {
    set({ isAdmin: false, adminUser: null, error: null });
    return;
  }

  set({ isAdmin: true, adminUser: { name: staff.name, email: staff.email, roleId: staff.role_id }, error: null });
  if (logLogin) {
    supabase.rpc("log_admin_login", { p_email: staff.email, p_role: staff.role_id }).then(({ error: logErr }) => {
      if (logErr) console.error("log_admin_login failed:", logErr.message);
    });
  }
}