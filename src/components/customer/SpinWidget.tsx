import { useEffect, useState } from "react";
import { Gift, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { trackSpinEvent } from "../../lib/spinAnalytics";
import { supabase } from "../../lib/supabase";

export default function SpinWidget() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    void Promise.resolve(supabase.from("spin_campaigns").select("id").eq("active", true).limit(1)).then(({ data }) => setEnabled(Boolean(data?.length))).catch(() => setEnabled(false));
  }, []);

  if (!enabled) return null;

  return (
    <Link
      to="/spin-and-win"
      className="fixed bottom-4 left-4 right-auto z-50 flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-amber-300 bg-neutral-950 text-center text-[10px] font-semibold uppercase leading-tight tracking-wide text-amber-100 shadow-[0_0_24px_rgba(251,191,36,0.55)] transition-transform duration-200 hover:scale-105 hover:shadow-[0_0_34px_rgba(251,191,36,0.8)] motion-safe:animate-[pulse_4s_ease-in-out_infinite] sm:h-[84px] sm:w-[84px]"
      aria-label="Try Your Luck Spin and Win"
      onClick={() => trackSpinEvent("spin_widget_click")}
    >
      <Sparkles size={11} className="absolute right-3 top-2 text-amber-300" aria-hidden="true" />
      <Gift size={22} className="mb-1 text-amber-300" aria-hidden="true" />
      <span>Try Your</span>
      <span>Luck</span>
    </Link>
  );
}
