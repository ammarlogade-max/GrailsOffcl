import { create } from "zustand";
import { supabase } from "../lib/supabase";
import type { OrderStatus } from "../data/types";

const ALL_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "return_requested",
  "returned",
  "refunded",
];

interface OrderTransitionsState {
  graph: Partial<Record<OrderStatus, OrderStatus[]>>;
  loaded: boolean;
  fetchAll: () => Promise<void>;
  /** Valid next statuses for an order currently in `current`, always
   *  including every state so admins can change orders freely. */
  getNextStatuses: (current: OrderStatus) => OrderStatus[];
}

export const useOrderTransitionsStore = create<OrderTransitionsState>()((set) => ({
  graph: {},
  loaded: false,

  fetchAll: async () => {
    const { data, error } = await supabase.from("order_status_transitions").select("from_status, to_status");
    if (error) {
      console.error("fetchAll order_status_transitions failed:", error.message);
      set({ loaded: true });
      return;
    }
    const graph: Partial<Record<OrderStatus, OrderStatus[]>> = {};
    for (const row of data || []) {
      const from = row.from_status as OrderStatus;
      const to = row.to_status as OrderStatus;
      if (!graph[from]) graph[from] = [];
      graph[from]!.push(to);
    }
    set({ graph, loaded: true });
  },

  getNextStatuses: (current) => {
    return [current, ...ALL_STATUSES.filter((status) => status !== current)];
  },
}));
