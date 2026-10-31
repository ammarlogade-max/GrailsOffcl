import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "./supabase";

export function useLegacyUrlRedirect(enabled: boolean) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("resolve_legacy_url", { p_source_path: pathname });
        if (error) {
          console.error("resolve legacy URL failed:", error.message);
          return;
        }
        if (active && typeof data === "string" && data.startsWith("/") && !data.startsWith("//")) {
          navigate(data, { replace: true });
        }
      } catch (error: unknown) {
        console.error("resolve legacy URL failed:", error);
      }
    })();

    return () => {
      active = false;
    };
  }, [enabled, navigate, pathname]);
}
