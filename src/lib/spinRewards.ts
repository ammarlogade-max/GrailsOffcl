import { formatINR } from "./format";

export const SPIN_REWARD_STORAGE_KEY = "grails_spin_reward_id";

export type SpinRewardType = "fixed_discount" | "coupon" | "no_reward" | "free_product";

export type SpinRewardSummary = {
  reward_id: string;
  spin_id?: string;
  segment_id: string;
  label: string;
  reward_type: SpinRewardType;
  icon: string | null;
  image_url: string | null;
  product_id: string | null;
  coupon_code?: string | null;
  discount_amount: number | null;
  minimum_cart_value: number;
  status: "available" | "used" | "expired" | "claimed";
  created_at?: string;
  expires_at: string;
  used_at?: string | null;
  next_eligible_at?: string;
};

export function getStoredSpinRewardId() {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(SPIN_REWARD_STORAGE_KEY);
}

export function storeSpinRewardId(id: string) {
  if (typeof window !== "undefined") window.sessionStorage.setItem(SPIN_REWARD_STORAGE_KEY, id);
}

export function clearStoredSpinRewardId() {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(SPIN_REWARD_STORAGE_KEY);
}

export function isSpinRewardUsable(reward: Pick<SpinRewardSummary, "status" | "expires_at" | "reward_type"> | null | undefined) {
  if (!reward) return false;
  if (reward.status !== "available") return false;
  if (new Date(reward.expires_at).getTime() <= Date.now()) return false;
  return reward.reward_type === "fixed_discount" || reward.reward_type === "coupon";
}

export function spinRewardValueText(reward: Pick<SpinRewardSummary, "reward_type" | "discount_amount" | "coupon_code" | "minimum_cart_value" | "label">) {
  if (reward.reward_type === "fixed_discount") {
    return `${formatINR(Number(reward.discount_amount || 0))} off${reward.minimum_cart_value > 0 ? ` above ${formatINR(reward.minimum_cart_value)}` : ""}`;
  }
  if (reward.reward_type === "coupon") return reward.coupon_code ? `Coupon ${reward.coupon_code}` : "Coupon reward";
  if (reward.reward_type === "free_product") return "Free product reward";
  return reward.label;
}
