import { create } from "zustand";
import { supabase } from "../lib/supabase";

export interface PaymentProof {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  storagePath: string;
  amountClaimed: number | null;
  orderTotal: number;
  upiIdUsed: string | null;
  status: "pending" | "approved" | "rejected";
  adminNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

interface PaymentProofsState {
  proofs: PaymentProof[];
  loading: boolean;
  loaded: boolean;
  fetchPending: () => Promise<void>;
  fetchForOrder: (orderId: string) => Promise<PaymentProof[]>;
  getSignedUrl: (path: string) => Promise<string | null>;
  review: (proofId: string, approve: boolean, note?: string) => Promise<void>;
  /** Live updates for the verification queue — a new screenshot appears for
   *  every admin watching without a refresh, and a decision made in one
   *  admin's tab removes it from everyone else's queue instantly (avoids
   *  two staff reviewing/approving the same proof at once). */
  subscribeRealtime: () => () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapProof(row: any): PaymentProof {
  return {
    id: row.id,
    orderId: row.order_id,
    orderNumber: row.orders?.order_number || "",
    customerName: row.orders?.shipping_name || "",
    storagePath: row.storage_path,
    amountClaimed: row.amount_claimed === null ? null : Number(row.amount_claimed),
    orderTotal: Number(row.order_total),
    upiIdUsed: row.upi_id_used,
    status: row.status,
    adminNote: row.admin_note,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  };
}

export const usePaymentProofsStore = create<PaymentProofsState>()((set, get) => ({
  proofs: [],
  loading: false,
  loaded: false,

  fetchPending: async () => {
    set({ loading: true });
    const { data, error } = await supabase
      .from("payment_proofs")
      .select("*, orders(order_number, shipping_name)")
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    if (error) {
      console.error("fetchPending payment proofs failed:", error.message);
      set({ loading: false, loaded: true, proofs: [] });
      return;
    }
    set({ proofs: (data || []).map(mapProof), loading: false, loaded: true });
  },

  fetchForOrder: async (orderId) => {
    const { data, error } = await supabase
      .from("payment_proofs")
      .select("*, orders(order_number, shipping_name)")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false });
    if (error) {
      console.error("fetchForOrder payment proofs failed:", error.message);
      return [];
    }
    return (data || []).map(mapProof);
  },

  getSignedUrl: async (path) => {
    const { data, error } = await supabase.storage.from("payment-proofs").createSignedUrl(path, 3600);
    if (error) {
      console.error("createSignedUrl failed:", error.message);
      return null;
    }
    return data?.signedUrl ?? null;
  },

  review: async (proofId, approve, note) => {
    const { error } = await supabase.rpc("review_payment_proof", {
      p_proof_id: proofId,
      p_approve: approve,
      p_admin_note: note ?? null,
    });
    if (error) throw error;
    set((s) => ({ proofs: s.proofs.filter((p) => p.id !== proofId) }));
    get().fetchPending();
  },

  subscribeRealtime: () => {
    const channel = supabase
      .channel("payment-proofs-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "payment_proofs" }, async (payload) => {
        const row = payload.new as { id: string; status: string };
        if (row.status !== "pending") return;
        const { data } = await supabase
          .from("payment_proofs")
          .select("*, orders(order_number, shipping_name)")
          .eq("id", row.id)
          .single();
        if (!data) return;
        set((s) => ({ proofs: [...s.proofs, mapProof(data)] }));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "payment_proofs" }, (payload) => {
        const row = payload.new as { id: string; status: string };
        // Reviewed elsewhere (or by this same admin in another tab) — drop
        // it from the pending queue rather than leaving a stale entry.
        if (row.status !== "pending") {
          set((s) => ({ proofs: s.proofs.filter((p) => p.id !== row.id) }));
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  },
}));
