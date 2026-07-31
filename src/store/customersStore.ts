import { create } from "zustand";
import { supabase } from "../lib/supabase";

/** A real registered customer, assembled server-side from profiles + auth.users + orders. */
export interface AdminCustomer {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  avatarInitials: string;
  joinedAt: string;
  totalOrders: number;
  totalSpent: number;
}

interface CustomersState {
  customers: AdminCustomer[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  fetchAll: () => Promise<void>;
  /** Live signup/profile-change sync for the admin Customers page and
   *  Dashboard count — admin-only (RLS/permission-gated RPC underneath
   *  anyway). Uses get_single_customer for a targeted merge, never re-runs
   *  the full admin_list_customers() list on every event. */
  subscribeRealtime: () => () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapCustomer(row: any): AdminCustomer {
  const fullName = row.full_name || "";
  return {
    id: row.id,
    fullName,
    email: row.email || "",
    phone: row.phone || "",
    avatarInitials:
      row.avatar_initials ||
      fullName
        .split(" ")
        .filter(Boolean)
        .map((n: string) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() ||
      "?",
    joinedAt: row.joined_at,
    totalOrders: Number(row.total_orders) || 0,
    totalSpent: Number(row.total_spent) || 0,
  };
}

/** Real, Supabase-backed customer directory. No mock/demo data — every row is a real signed-up account. */
export const useCustomersStore = create<CustomersState>()((set) => ({
  customers: [],
  loading: false,
  loaded: false,
  error: null,

  fetchAll: async () => {
    set({ loading: true, error: null });
    const { data, error } = await supabase.rpc("admin_list_customers");
    if (error) {
      console.error("fetchAll customers failed:", error.message);
      set({ loading: false, loaded: true, error: error.message, customers: [] });
      return;
    }
    set({ customers: (data || []).map(mapCustomer), loading: false, loaded: true });
  },

  subscribeRealtime: () => {
    const channel = supabase
      .channel("customers-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, async (payload) => {
        if (payload.eventType === "DELETE") {
          const oldId = (payload.old as { id: string }).id;
          set((s) => ({ customers: s.customers.filter((c) => c.id !== oldId) }));
          return;
        }
        const id = (payload.new as { id: string }).id;
        const { data } = await supabase.rpc("get_single_customer", { p_id: id });
        const row = data?.[0];
        if (!row) return;
        const mapped = mapCustomer(row);
        set((s) => ({
          customers: s.customers.some((c) => c.id === mapped.id)
            ? s.customers.map((c) => (c.id === mapped.id ? mapped : c))
            : [mapped, ...s.customers],
        }));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  },
}));
