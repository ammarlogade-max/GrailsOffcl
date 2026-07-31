import { useEffect } from "react";
import { useCMSStore } from "../store/cmsStore";

/** Subscribes to live homepage/CMS changes once at app startup — a hero,
 *  banner, section, announcement, or settings edit reflects for anyone
 *  already on the site without a refresh. Footer content is intentionally
 *  not covered; see the realtime-expansion phase report. */
export function useCMSRealtime() {
  useEffect(() => {
    const unsubscribe = useCMSStore.getState().subscribeRealtime();
    return unsubscribe;
  }, []);
}
