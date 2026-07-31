import { useEffect } from "react";
import { useCatalogStore } from "../store/catalogStore";

/** Subscribes to live product/category/collection changes once at app
 *  startup — this is what makes admin catalog edits (stock, price, a new
 *  product, a renamed category) show up for anyone already browsing without
 *  a refresh. Runs for every visitor, not just admins; RLS already limits
 *  what a given session actually receives. */
export function useCatalogRealtime() {
  useEffect(() => {
    const unsubscribe = useCatalogStore.getState().subscribeRealtime();
    return unsubscribe;
  }, []);
}
