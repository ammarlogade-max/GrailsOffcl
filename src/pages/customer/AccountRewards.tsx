import { useEffect, useState } from "react";
import { Gift, Loader2, ShoppingBag, TicketCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useToastStore } from "../../store/toastStore";
import { formatDateTime, formatINR } from "../../lib/format";
import { isSpinRewardUsable, spinRewardValueText, storeSpinRewardId, type SpinRewardSummary } from "../../lib/spinRewards";

export default function AccountRewards() {
  const showToast = useToastStore((s) => s.show);
  const navigate = useNavigate();
  const [rewards, setRewards] = useState<SpinRewardSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadRewards() {
      setLoading(true);
      const { data, error } = await supabase.rpc("get_my_spin_rewards");
      if (cancelled) return;
      if (error) {
        showToast(error.message || "Could not load rewards", "error");
        setRewards([]);
      } else {
        setRewards((data || []).map((reward) => ({
          ...reward,
          discount_amount: reward.discount_amount == null ? null : Number(reward.discount_amount),
          minimum_cart_value: Number(reward.minimum_cart_value || 0),
        })));
      }
      setLoading(false);
    }
    loadRewards();
    return () => { cancelled = true; };
  }, [showToast]);

  function applyReward(reward: SpinRewardSummary) {
    if (!isSpinRewardUsable(reward)) {
      showToast("This reward is no longer available.", "error");
      return;
    }
    storeSpinRewardId(reward.reward_id);
    showToast("Reward selected. It will apply once at checkout.", "success");
    navigate("/products");
  }

  if (loading) return <p className="flex items-center gap-2 text-sm text-neutral-400"><Loader2 size={15} className="animate-spin" /> Loading rewards...</p>;

  if (rewards.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 p-8 text-center">
        <Gift size={34} className="mx-auto text-neutral-300" />
        <h2 className="mt-3 font-display text-2xl">No Rewards Yet</h2>
        <p className="mt-1 text-sm text-neutral-500">Spin the wheel to unlock a reward for your next order.</p>
        <Link to="/spin-and-win" className="btn btn-primary mt-5 inline-flex">Spin Now</Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">My Rewards</h2>
          <p className="text-sm text-neutral-500">Apply one available reward before checkout. Rewards are one-time use.</p>
        </div>
        <Link to="/spin-and-win" className="btn btn-outline btn-sm">Spin Again</Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rewards.map((reward) => {
          const usable = isSpinRewardUsable(reward);
          const expired = new Date(reward.expires_at).getTime() <= Date.now();
          return (
            <div key={reward.reward_id} className={`rounded-xl border p-4 ${usable ? "border-amber-200 bg-amber-50/40" : "border-neutral-200 bg-white"}`}>
              <div className="flex items-start gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white border border-neutral-200">
                  {reward.image_url ? <img src={reward.image_url} alt="" className="h-full w-full object-cover" /> : <span className="text-2xl">{reward.icon || "🎁"}</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-semibold">{reward.label}</p>
                  <p className="mt-0.5 text-sm text-neutral-600">{spinRewardValueText(reward)}</p>
                  {reward.reward_type === "fixed_discount" && Number(reward.discount_amount || 0) > 0 && (
                    <p className="mt-1 text-xs text-green-700">Saves {formatINR(Number(reward.discount_amount || 0))} at checkout</p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 text-xs text-neutral-500">
                <span>{reward.status === "used" ? "Used" : expired ? "Expired" : `Expires ${formatDateTime(reward.expires_at)}`}</span>
                <span className={`rounded-full px-2 py-1 ${usable ? "bg-green-100 text-green-700" : "bg-neutral-100 text-neutral-500"}`}>{usable ? "Available" : reward.status}</span>
              </div>
              {usable ? (
                <button onClick={() => applyReward(reward)} className="btn btn-primary mt-4 w-full justify-center"><TicketCheck size={15} /> Apply Reward</button>
              ) : (
                <button disabled className="btn btn-outline mt-4 w-full justify-center opacity-60"><ShoppingBag size={15} /> Not Available</button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
