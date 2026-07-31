import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "./authStore";

interface WishlistState {
  productIds: string[];
  loaded: boolean;
  /** Loads the signed-in user's real wishlist from Supabase. Call after login. */
  fetchForUser: () => Promise<void>;
  toggle: (productId: string) => Promise<void>;
  isWishlisted: (productId: string) => boolean;
  remove: (productId: string) => Promise<void>;
  /** Cross-device wishlist sync for signed-in customers — add a product on
   *  one device, see it on another without a refresh. Guests aren't
   *  covered (their wishlist is local-only, no server row to subscribe to,
   *  same reasoning as the cart). Server-side filtered to this one user's
   *  rows, so nobody's browser receives anyone else's wishlist activity. */
  subscribeRealtime: (userId: string) => () => void;
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      productIds: [],
      loaded: false,

      fetchForUser: async () => {
        const userId = useAuthStore.getState().user?.id;
        if (!userId) return;
        const { data, error } = await supabase.from("wishlist_items").select("product_id").eq("user_id", userId);
        if (error) {
          console.error("fetchForUser wishlist failed:", error.message);
          return;
        }
        set({ productIds: (data || []).map((r) => r.product_id), loaded: true });
      },

      toggle: async (productId) => {
        const userId = useAuthStore.getState().user?.id;
        const isWishlisted = get().productIds.includes(productId);
        if (userId) {
          if (isWishlisted) {
            const { error } = await supabase.from("wishlist_items").delete().eq("user_id", userId).eq("product_id", productId);
            if (error) throw error;
          } else {
            const { error } = await supabase.from("wishlist_items").insert({ user_id: userId, product_id: productId });
            if (error) throw error;
          }
        }
        set((s) => ({
          productIds: isWishlisted ? s.productIds.filter((id) => id !== productId) : [...s.productIds, productId],
        }));
      },

      isWishlisted: (productId) => get().productIds.includes(productId),

      remove: async (productId) => {
        const userId = useAuthStore.getState().user?.id;
        if (userId) {
          const { error } = await supabase.from("wishlist_items").delete().eq("user_id", userId).eq("product_id", productId);
          if (error) throw error;
        }
        set((s) => ({ productIds: s.productIds.filter((id) => id !== productId) }));
      },

      subscribeRealtime: (userId) => {
        const channel = supabase
          .channel(`wishlist-realtime-${userId}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "wishlist_items", filter: `user_id=eq.${userId}` },
            (payload) => {
              if (payload.eventType === "INSERT") {
                const productId = (payload.new as { product_id: string }).product_id;
                set((s) => (s.productIds.includes(productId) ? s : { productIds: [...s.productIds, productId] }));
              } else if (payload.eventType === "DELETE") {
                const productId = (payload.old as { product_id: string }).product_id;
                set((s) => ({ productIds: s.productIds.filter((id) => id !== productId) }));
              }
            }
          )
          .subscribe();
        return () => { supabase.removeChannel(channel); };
      },
    }),
    { name: "urbankicks-wishlist", partialize: () => ({}) }
  )
);