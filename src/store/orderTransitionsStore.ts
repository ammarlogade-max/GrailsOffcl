import { create } from "zustand";
import { supabase } from "../lib/supabase";
import type { OrderStatus } from "../data/types";

interface OrderTransitionsState {
  /** from_status -> allowed next statuses. Empty map until loaded() — callers
   *  should treat "not loaded yet" as "don't know," not "nothing's allowed";
   *  see getNextStatuses below. */
  graph: Partial<Record<OrderStatus, OrderStatus[]>>;
  loaded: boolean;
  fetchAll: () => Promise<void>;
  /** Valid next statuses for an order currently in `current`, always
   *  including `current` itself so a <select> can show the existing value.
   *  Reads the graph fetched from order_status_transitions — the same table
   *  the database trigger enforces against, so the dropdown can never offer
   *  a transition the backend will actually reject. */
  getNextStatuses: (current: OrderStatus) => OrderStatus[];
}

export const useOrderTransitionsStore = create<OrderTransitionsState>()((set, get) => ({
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
    const { graph, loaded } = get();
    // Not loaded yet: fall back to just the current status rather than
    // pretending every status is reachable — never show options the
    // backend hasn't confirmed are valid.
    if (!loaded) return [current];
    return [current, ...(graph[current] || [])];
  },
}));
