import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Gift, KeyRound, LogIn, Star, Sparkles, Zap } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useCatalogStore } from "../../store/catalogStore";
import { useToastStore } from "../../store/toastStore";
import { supabase } from "../../lib/supabase";
import { useSEO } from "../../lib/useSEO";
import { captureSpinLocation, recordSpinLocation, trackSpinEvent, type SpinLocation } from "../../lib/spinAnalytics";
import { storeSpinRewardId, type SpinRewardSummary } from "../../lib/spinRewards";

type Segment = { id: string; label: string; reward_type: string; probability_basis_points: number; sort_order: number; icon: string | null; image_url: string | null; product_id: string | null };
type SpinResult = SpinRewardSummary & { spin_id: string; next_eligible_at: string };

const fallbackSegments: Segment[] = [
  { id: "1", label: "₹100 OFF", reward_type: "fixed_discount", probability_basis_points: 3333, sort_order: 1, icon: "🎟️", image_url: null, product_id: null },
  { id: "2", label: "COUPON CODE", reward_type: "coupon", probability_basis_points: 3333, sort_order: 2, icon: "%", image_url: null, product_id: null },
  { id: "3", label: "BETTER LUCK NEXT TIME", reward_type: "no_reward", probability_basis_points: 3334, sort_order: 3, icon: "☹", image_url: null, product_id: null },
  { id: "4", label: "₹500 OFF", reward_type: "fixed_discount", probability_basis_points: 0, sort_order: 4, icon: "🎁", image_url: null, product_id: null },
  { id: "5", label: "FREE SNEAKER", reward_type: "free_product", probability_basis_points: 0, sort_order: 5, icon: "👟", image_url: null, product_id: null },
];

function remainingTime(timestamp: string) {
  const remaining = Math.max(0, new Date(timestamp).getTime() - Date.now());
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  return `${days}d ${hours}h ${minutes}m`;
}

export default function SpinAndWin() {
  useSEO({ title: "Grail's Spin & Win | Exclusive Sneaker Rewards", description: "Spin Grail's reward wheel for a chance to unlock exclusive sneaker offers and rewards.", index: false });
  const user = useAuthStore((s) => s.user);
  const products = useCatalogStore((s) => s.products);
  const location = useLocation();
  const showToast = useToastStore((s) => s.show);
  const [segments, setSegments] = useState<Segment[]>(fallbackSegments);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [nextEligibleAt, setNextEligibleAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [loginOpen, setLoginOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [locationConsentOpen, setLocationConsentOpen] = useState(false);
  const [locationError, setLocationError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadWheelSegments() {
      const nowIso = new Date().toISOString();
      const { data: campaigns, error: campaignError } = await supabase
        .from("spin_campaigns")
        .select("id")
        .eq("active", true)
        .or(`starts_at.is.null,starts_at.lte.${nowIso}`)
        .or(`ends_at.is.null,ends_at.gt.${nowIso}`)
        .order("created_at", { ascending: false })
        .limit(1);
      if (cancelled || campaignError || !campaigns?.[0]) return;

      const { data, error } = await supabase
        .from("spin_segments")
        .select("id,label,reward_type,probability_basis_points,sort_order,icon,image_url,product_id")
        .eq("campaign_id", campaigns[0].id)
        .eq("active", true)
        .gt("probability_basis_points", 0)
        .order("sort_order")
        .order("id");
      if (!cancelled && !error && data?.length) setSegments(data as Segment[]);
    }
    void loadWheelSegments();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { trackSpinEvent("spin_page_view"); }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const orderedSegments = useMemo(() => [...segments].sort((a, b) => a.sort_order - b.sort_order), [segments]);
  const wheelColors = ["#f0444b", "#7938e8", "#12a4df", "#f8bd2c", "#11a64a"];
  const wheelStops = orderedSegments.map((_, index) => {
    const start = (index * 100) / Math.max(orderedSegments.length, 1);
    const end = ((index + 1) * 100) / Math.max(orderedSegments.length, 1);
    return `${wheelColors[index % wheelColors.length]} ${start}% ${end}%`;
  }).join(", ");
  const wheelBackground = `conic-gradient(${wheelStops})`;
  const cooldown = nextEligibleAt && new Date(nextEligibleAt).getTime() > now;
  const winningProductImage = result?.image_url || (result?.product_id ? products.find((product) => product.id === result.product_id)?.images[0] : null);

  async function spin() {
    if (!user) { trackSpinEvent("spin_login_required"); setLoginOpen(true); return; }
    if (cooldown || busy) return;
    setLocationError("");
    setLocationConsentOpen(true);
  }

  async function confirmLocationAndSpin() {
    if (busy) return;
    setBusy(true);
    setLocationConsentOpen(false);
    trackSpinEvent("spin_started");
    let location: SpinLocation | null = null;
    try {
      location = await captureSpinLocation();
      const { data, error } = await supabase.rpc("spin_and_win", { p_request_id: crypto.randomUUID() });
      if (error) throw error;
      const spinResult = data as SpinResult;
      try {
        await recordSpinLocation(spinResult.spin_id, location);
      } catch {
        trackSpinEvent("spin_location_record_failed", { spinId: spinResult.spin_id });
      }
      const selectedIndex = orderedSegments.findIndex((segment) => segment.id === spinResult.segment_id);
      if (selectedIndex < 0) throw new Error("The selected reward is not available on the wheel. Please refresh and try again.");
      const segmentAngle = 360 / orderedSegments.length;
      // CSS conic-gradient starts at 12 o'clock; positive element rotation is
      // clockwise. Center this segment's midpoint on the fixed top pointer.
      const targetRotation = 360 - (selectedIndex + 0.5) * segmentAngle;
      const currentRotation = wheelRotation % 360;
      const rotationToTarget = ((targetRotation - currentRotation) % 360 + 360) % 360;
      setWheelRotation((current) => current + 1440 + rotationToTarget);
      await new Promise((resolve) => window.setTimeout(resolve, 4200));
      setResult(spinResult);
      setNextEligibleAt(spinResult.next_eligible_at);
      if (spinResult.reward_type !== "no_reward") storeSpinRewardId(spinResult.reward_id);
      trackSpinEvent("spin_completed", { rewardType: spinResult.reward_type });
      trackSpinEvent("reward_revealed", { rewardType: spinResult.reward_type });
      showToast(spinResult.reward_type === "no_reward" ? "Better luck next time." : "Your reward has been saved to your account.", spinResult.reward_type === "no_reward" ? "error" : "success");
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : typeof error === "object" && error && "message" in error
          ? String(error.message)
          : "Spin unavailable";
      if (location === null) {
        setLocationError(message);
        setLocationConsentOpen(true);
        return;
      }
      if (/already used|cooldown|week/i.test(message)) showToast("You've already used this week's spin.", "error");
      else showToast(message, "error");
    } finally { setBusy(false); }
  }

  return (
    <div className="min-h-[calc(100svh-7rem)] overflow-x-hidden bg-[#080706] text-white">
      <div className="mx-auto flex min-h-[calc(100svh-7rem)] max-w-6xl flex-col px-4 py-3 sm:px-8 sm:py-4">
        <div className="flex shrink-0 items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-amber-100 hover:text-amber-300"><ArrowLeft size={16} /> Back to Store</Link>
          <span className="font-label text-sm tracking-[0.3em] text-amber-300">GRAIL'S</span>
          <button className="hidden rounded-full border border-amber-300/50 px-4 py-2 text-xs text-amber-100 sm:block">How It Works ?</button>
        </div>

        <header className="mx-auto max-w-3xl shrink-0 py-3 text-center sm:py-4">
          <p className="font-label text-[10px] tracking-[0.3em] text-amber-300 sm:text-xs">EXCLUSIVE CUSTOMER REWARDS</p>
          <h1 className="text-display mt-1 text-[clamp(2.75rem,6vw,4.75rem)] leading-none text-white">Spin <span className="text-amber-300">&amp;</span> Win</h1>
          <p className="mt-1 text-sm text-neutral-300 sm:text-base">Exciting rewards are waiting for you!</p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
            {[{ icon: Gift, title: "100% FREE", text: "TO PLAY" }, { icon: Star, title: "WIN AMAZING", text: "REWARDS" }, { icon: Zap, title: "1 SPIN", text: "PER WEEK" }].map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex h-[68px] flex-col items-center justify-center rounded-xl border border-amber-300/25 bg-white/[0.03] px-2 text-center sm:h-[82px] sm:p-3"><Icon size={18} className="text-amber-300 sm:h-5 sm:w-5" /><p className="mt-1 text-[9px] font-bold leading-tight text-amber-100 sm:text-[11px]">{title}<br />{text}</p></div>
            ))}
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center text-center">
          <div className="relative mx-auto aspect-square w-[min(90vw,430px)] min-w-[260px] rounded-full border-4 border-amber-200/80 bg-[#171106] p-2 shadow-[0_0_18px_rgba(251,191,36,0.55),0_0_60px_rgba(251,191,36,0.22)] sm:w-[520px] sm:border-8 sm:p-3">
            <div className="absolute left-1/2 -top-5 z-10 -translate-x-1/2 text-3xl text-amber-300 sm:-top-6 sm:text-4xl">▼</div>
            <div className="relative h-full w-full rounded-full border-2 border-amber-300/80 p-2 shadow-[inset_0_0_0_3px_rgba(0,0,0,0.75),inset_0_0_24px_rgba(0,0,0,0.7)] sm:p-3">
              <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-black/70 transition-transform duration-[4200ms] ease-out" style={{ background: wheelBackground, transform: `rotate(${wheelRotation}deg)` }}>
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.22),transparent_36%),linear-gradient(135deg,rgba(255,255,255,0.12),transparent_35%,rgba(0,0,0,0.22))]" />
                {orderedSegments.map((segment, index) => {
                  const angle = index * (360 / Math.max(orderedSegments.length, 1)) + 360 / Math.max(orderedSegments.length, 1) / 2;
                  const productImage = segment.product_id ? products.find((product) => product.id === segment.product_id)?.images[0] : null;
                  return (
                    <span key={segment.id} className="absolute left-1/2 top-1/2 z-10 w-32 -translate-x-1/2 -translate-y-1/2 [transform:rotate(var(--angle))_translateY(-88px)] sm:w-40 sm:[transform:rotate(var(--angle))_translateY(-150px)]" style={{ "--angle": `${angle}deg` } as React.CSSProperties}>
                      <span className="flex min-h-20 w-full flex-col items-center justify-center text-center text-[8px] font-bold uppercase leading-[1.05] text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)] [transform:rotate(calc(var(--angle)*-1))] sm:text-[11px]">
                        {segment.image_url || productImage ? <img src={segment.image_url || productImage || ""} alt="" className="mb-1.5 h-14 w-14 rounded-full border-2 border-white object-cover shadow-lg sm:h-24 sm:w-24" /> : segment.icon && <span className="mb-1.5 block text-3xl sm:text-4xl">{segment.icon}</span>}
                        <span className="max-w-[124px] whitespace-normal rounded bg-black/55 px-2 py-1 shadow-md sm:max-w-[150px]">{segment.label}</span>
                      </span>
                    </span>
                  );
                })}
                <div className="relative z-30 flex h-20 w-20 flex-col items-center justify-center rounded-full border-4 border-amber-300 bg-[#090806] font-label text-center text-[10px] tracking-[0.18em] text-amber-200 shadow-[0_0_18px_rgba(251,191,36,0.55)] sm:h-24 sm:w-24 sm:text-xs"><span className="mb-1 text-base text-amber-300">♛</span>GRAIL'S</div>
              </div>
            </div>
          </div>
          <button onClick={spin} disabled={busy || Boolean(cooldown)} className="mt-3 w-full max-w-sm rounded-full border-2 border-amber-200 bg-gradient-to-r from-amber-200 to-yellow-400 px-6 py-3 text-base font-bold text-neutral-950 shadow-[0_0_24px_rgba(251,191,36,0.5)] transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60 sm:mt-4 sm:py-3.5 sm:text-lg">{busy ? "SPINNING..." : cooldown ? "NEXT SPIN AVAILABLE SOON" : "↻  SPIN NOW"}</button>
          <p className="mt-1 text-xs text-neutral-400 sm:mt-2 sm:text-sm">{cooldown ? `Next spin available in ${remainingTime(nextEligibleAt!)}` : "1 spin per week · No cost · Instant rewards"}</p>

          {result && <section aria-live="polite" className="mt-6 rounded-2xl border border-amber-300/40 bg-white/[0.04] p-5"><Sparkles className="mx-auto text-amber-300" /><p className="mt-2 font-label text-sm tracking-[0.25em] text-amber-300">{result.reward_type === "no_reward" ? "BETTER LUCK NEXT TIME" : "YOU WON!"}</p><h2 className="mt-2 text-2xl font-bold">{result.label}</h2><p className="mt-2 text-sm text-neutral-300">{result.reward_type === "no_reward" ? "Come back next week for another spin." : `Reward expires ${new Date(result.expires_at).toLocaleString()}`}</p>{result.reward_type !== "no_reward" && <Link onClick={() => trackSpinEvent("shop_after_spin", { rewardType: result.reward_type })} to={`/products?spin_reward_id=${result.reward_id}`} className="btn btn-primary mt-5 inline-flex">SHOP NOW</Link>}</section>}
        </main>

        <div className="mx-auto mt-6 w-full max-w-4xl shrink-0 rounded-2xl border border-amber-300/20 bg-white/[0.03] p-4 sm:mt-8 sm:p-5">
          <h2 className="font-label text-sm tracking-[0.25em] text-amber-200">TODAY'S REWARDS</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:grid-cols-5 sm:gap-3">
            {orderedSegments.map((segment) => {
              const productImage = segment.product_id ? products.find((product) => product.id === segment.product_id)?.images[0] : null;
              const image = segment.image_url || productImage;
              return (
                <div key={segment.id} className="flex min-h-[96px] flex-col items-center justify-center rounded-lg border border-white/10 p-2 text-center text-[11px] text-neutral-300 sm:p-3 sm:text-xs">
                  {image ? <img src={image} alt="" className="mb-2 h-12 w-12 rounded-lg object-cover sm:h-16 sm:w-16" /> : <span className="block text-2xl sm:text-3xl">{segment.icon}</span>}
                  <span className="leading-tight">{segment.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {locationConsentOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 px-4" role="dialog" aria-modal="true" aria-labelledby="location-consent-title"><div className="w-full max-w-md rounded-2xl border border-amber-300/40 bg-neutral-950 p-7 text-center shadow-2xl"><KeyRound className="mx-auto text-amber-300" size={30} /><h2 id="location-consent-title" className="mt-3 text-2xl font-bold">Share Location to Spin</h2><p className="mt-2 text-sm text-neutral-400">Grail's will collect your precise device location once for this spin to help prevent misuse. It is visible only to authorized staff and automatically deleted after 24 hours.</p>{locationError && <p className="mt-3 rounded-lg border border-rose-400/30 bg-rose-950/30 px-3 py-2 text-sm text-rose-200">{locationError}</p>}<button onClick={confirmLocationAndSpin} disabled={busy} className="btn btn-primary mt-6 inline-flex w-full justify-center">{busy ? "Requesting..." : "Allow Location & Spin"}</button><button onClick={() => { setLocationConsentOpen(false); setLocationError(""); }} disabled={busy} className="mt-3 w-full rounded-lg border border-white/15 px-4 py-3 text-sm text-neutral-300">Cancel</button></div></div>}
      {loginOpen && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 px-4" role="dialog" aria-modal="true"><div className="w-full max-w-md rounded-2xl border border-amber-300/40 bg-neutral-950 p-7 text-center shadow-2xl"><KeyRound className="mx-auto text-amber-300" size={30} /><h2 className="mt-3 text-2xl font-bold">Login to Spin &amp; Win</h2><p className="mt-2 text-sm text-neutral-400">Sign in to your Grail's account to try your luck and unlock your reward.</p><Link to="/login" state={{ from: location.pathname }} className="btn btn-primary mt-6 inline-flex w-full justify-center"><LogIn size={16} /> Login / Sign Up</Link><button onClick={() => setLoginOpen(false)} className="mt-3 w-full rounded-lg border border-white/15 px-4 py-3 text-sm text-neutral-300">Continue Shopping</button></div></div>}
      {result && <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/85 p-4" role="dialog" aria-modal="true" aria-live="polite"><div className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-amber-300/60 bg-neutral-950 p-5 text-center text-white shadow-2xl sm:p-7"><Sparkles className="mx-auto text-amber-300" size={38} /><p className="mt-3 font-label text-sm tracking-[0.25em] text-amber-300">{result.reward_type === "no_reward" ? "BETTER LUCK NEXT TIME" : "YOU WON"}</p><h2 className="mt-2 break-words text-3xl font-bold leading-tight sm:text-4xl">{result.label}</h2>{winningProductImage && <img src={winningProductImage} alt={result.label} className="mx-auto mt-4 h-32 w-32 rounded-xl border border-white/20 bg-white object-contain sm:h-40 sm:w-40" />}<p className="mt-3 text-sm leading-relaxed text-neutral-200">{result.reward_type === "no_reward" ? "Your next spin unlocks next week." : <>Reward saved to <Link to="/account/rewards" className="font-semibold text-amber-300 underline underline-offset-2">My Rewards</Link>. Expires {new Date(result.expires_at).toLocaleString()}.</>}</p><div className="mt-5 flex flex-col gap-3">{result.reward_type !== "no_reward" && <Link onClick={() => trackSpinEvent("shop_after_spin", { rewardType: result.reward_type })} to={`/products?spin_reward_id=${result.reward_id}`} className="btn btn-primary justify-center">Shop With Reward</Link>}<Link to="/account/rewards" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white hover:bg-white/15"><Gift size={17} className="mr-2" />View My Rewards</Link><button onClick={() => setResult(null)} className="min-h-12 rounded-lg border border-white/20 px-4 py-3 text-sm text-neutral-200 hover:bg-white/5">Close</button></div></div></div>}
    </div>
  );
}
