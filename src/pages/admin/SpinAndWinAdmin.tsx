import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useCatalogStore } from "../../store/catalogStore";
import { usePromoStore } from "../../store/promoStore";
import { useToastStore } from "../../store/toastStore";
import Toggle from "../../components/ui/Toggle";
import ProductImage from "../../components/customer/ProductImage";

type Campaign = { id: string; name: string; active: boolean; starts_at: string | null; ends_at: string | null; cooldown_hours: number };
type Segment = {
  id: string;
  label: string;
  reward_type: "fixed_discount" | "coupon" | "no_reward" | "free_product";
  probability_basis_points: number;
  active: boolean;
  sort_order: number;
  icon: string | null;
  image_url: string | null;
  coupon_id: string | null;
  product_id: string | null;
  discount_amount: number | null;
  minimum_cart_value: number;
};

type SpinLocation = {
  id: string;
  spin_id: string;
  user_id: string;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  created_at: string;
  expires_at: string;
};

export default function SpinAndWinAdmin() {
  const products = useCatalogStore((s) => s.products);
  const coupons = usePromoStore((s) => s.coupons);
  const fetchCoupons = usePromoStore((s) => s.fetchAll);
  const showToast = useToastStore((s) => s.show);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [saving, setSaving] = useState(false);
  const [analytics, setAnalytics] = useState({ pageViews: 0, clicks: 0, spins: 0, rewards: 0 });
  const [spinLocations, setSpinLocations] = useState<SpinLocation[]>([]);

  async function load() {
    const [{ data: c }, { data: s }, { count: pageViews }, { count: clicks }, { count: spins }, { count: rewards }, { data: locations }] = await Promise.all([
      supabase.from("spin_campaigns").select("id,name,active,starts_at,ends_at,cooldown_hours").order("created_at", { ascending: false }).limit(1).single(),
      supabase.from("spin_segments").select("id,label,reward_type,probability_basis_points,active,sort_order,icon,image_url,coupon_id,product_id,discount_amount,minimum_cart_value").order("sort_order"),
      supabase.from("spin_events").select("id", { count: "exact", head: true }).eq("event_name", "spin_page_view"),
      supabase.from("spin_events").select("id", { count: "exact", head: true }).eq("event_name", "spin_widget_click"),
      supabase.from("spin_records").select("id", { count: "exact", head: true }),
      supabase.from("spin_rewards").select("id", { count: "exact", head: true }),
      supabase.from("spin_locations").select("id,spin_id,user_id,latitude,longitude,accuracy_meters,created_at,expires_at").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(100),
    ]);
    setCampaign(c as Campaign | null);
    setSegments((s || []) as Segment[]);
    setAnalytics({ pageViews: pageViews || 0, clicks: clicks || 0, spins: spins || 0, rewards: rewards || 0 });
    setSpinLocations((locations || []) as SpinLocation[]);
  }

  useEffect(() => { load(); fetchCoupons(); }, [fetchCoupons]);

  const total = segments.filter((s) => s.active).reduce((sum, s) => sum + Number(s.probability_basis_points || 0), 0);
  const valid = total === 10000;

  function updateSegment(id: string, patch: Partial<Segment>) {
    setSegments((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function save() {
    if (!campaign || !valid) {
      showToast("Active probabilities must total exactly 10000 basis points.", "error");
      return;
    }
    setSaving(true);
    try {
      const { error: campaignError } = await supabase
        .from("spin_campaigns")
        .update({ active: campaign.active, name: campaign.name, starts_at: campaign.starts_at, ends_at: campaign.ends_at, updated_at: new Date().toISOString() })
        .eq("id", campaign.id);
      if (campaignError) throw campaignError;

      for (const segment of segments) {
        const productImage = products.find((product) => product.id === segment.product_id)?.images[0] || null;
        const payload = {
          label: segment.label,
          reward_type: segment.reward_type,
          probability_basis_points: Number(segment.probability_basis_points),
          active: segment.active,
          sort_order: Number(segment.sort_order),
          icon: segment.icon,
          image_url: productImage || segment.image_url || null,
          coupon_id: segment.reward_type === "coupon" ? segment.coupon_id || null : null,
          product_id: segment.reward_type === "free_product" ? segment.product_id || null : null,
          discount_amount: segment.reward_type === "fixed_discount" ? Number(segment.discount_amount || 0) : null,
          minimum_cart_value: Number(segment.minimum_cart_value || 0),
          updated_at: new Date().toISOString(),
        };
        const { error } = segment.id.startsWith("new-")
          ? await supabase.from("spin_segments").insert({ ...payload, campaign_id: campaign.id }).select().single()
          : await supabase.from("spin_segments").update(payload).eq("id", segment.id);
        if (error) throw error;
      }
      await load();
      showToast("Spin & Win settings saved", "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not save settings", "error");
    } finally {
      setSaving(false);
    }
  }

  function addSegment() {
    setSegments((current) => [
      ...current,
      {
        id: `new-${Date.now()}`,
        label: "NEW REWARD",
        reward_type: "no_reward",
        probability_basis_points: 0,
        active: false,
        sort_order: current.length + 1,
        icon: "🎁",
        image_url: null,
        coupon_id: null,
        product_id: null,
        discount_amount: null,
        minimum_cart_value: 0,
      },
    ]);
  }

  async function removeSegment(segment: Segment) {
    if (segment.id.startsWith("new-")) {
      setSegments((current) => current.filter((item) => item.id !== segment.id));
      return;
    }
    const { error } = await supabase.from("spin_segments").delete().eq("id", segment.id);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    setSegments((current) => current.filter((item) => item.id !== segment.id));
    showToast("Wheel segment removed", "success");
  }

  if (!campaign) return <p className="text-neutral-400">Loading Spin & Win...</p>;

  return (
    <div className="max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Spin &amp; Win</h1>
          <p className="mt-1 text-sm text-neutral-500">Manage wheel rewards, odds, and checkout values. Cooldown is fixed at 7 days.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/coupons" className="btn btn-outline btn-sm"><ExternalLink size={14} /> Coupon Codes</Link>
          <button onClick={save} disabled={saving || !valid} className="btn btn-primary btn-sm"><Save size={14} /> {saving ? "Saving..." : "Save Changes"}</button>
        </div>
      </div>

      <div className="card mb-6 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Campaign Status</h2>
            <p className="mt-1 text-xs text-neutral-500">{campaign.active ? "Spin & Win is available to eligible customers." : "Spin & Win is currently unavailable."}</p>
          </div>
          <Toggle on={campaign.active} onChange={(active) => setCampaign({ ...campaign, active })} />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><label className="field-label">Campaign Name</label><input value={campaign.name} onChange={(e) => setCampaign({ ...campaign, name: e.target.value })} className="input" /></div>
          <div><label className="field-label">Cooldown</label><input value="7 days / 168 hours" readOnly className="input bg-neutral-50" /></div>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Page Views", analytics.pageViews], ["Widget Clicks", analytics.clicks], ["Successful Spins", analytics.spins], ["Rewards Generated", analytics.rewards]].map(([label, value]) => (
          <div key={String(label)} className="card p-4"><p className="text-xs text-neutral-500">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>
        ))}
      </div>

      <div className="card mb-6 overflow-x-auto">
        <div className="flex items-center justify-between p-5">
          <div>
            <h2 className="font-semibold">Spin Locations</h2>
            <p className="mt-1 text-xs text-neutral-500">Consent-based locations retained for 24 hours.</p>
          </div>
          <span className="text-sm font-medium text-neutral-500">{spinLocations.length} record(s)</span>
        </div>
        {spinLocations.length === 0 ? (
          <p className="border-t border-neutral-100 px-5 py-8 text-center text-sm text-neutral-500">No recent spin locations.</p>
        ) : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-neutral-50 text-xs text-neutral-500">
              <tr>
                <th className="px-4 py-3 text-left">Captured</th>
                <th className="px-4 py-3 text-left">User</th>
                <th className="px-4 py-3 text-left">Coordinates</th>
                <th className="px-4 py-3 text-left">Accuracy</th>
                <th className="px-4 py-3 text-left">Expires</th>
                <th className="px-4 py-3 text-right">Map</th>
              </tr>
            </thead>
            <tbody>
              {spinLocations.map((item) => (
                <tr key={item.id} className="border-t border-neutral-100">
                  <td className="px-4 py-3">{new Date(item.created_at).toLocaleString()}</td>
                  <td className="max-w-52 px-4 py-3"><code className="text-xs">{item.user_id}</code></td>
                  <td className="px-4 py-3">{item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}</td>
                  <td className="px-4 py-3">±{Math.round(item.accuracy_meters)} m</td>
                  <td className="px-4 py-3">{new Date(item.expires_at).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right">
                    <a href={`https://www.openstreetmap.org/?mlat=${item.latitude}&mlon=${item.longitude}#map=16/${item.latitude}/${item.longitude}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-amber-700 hover:underline">
                      <ExternalLink size={13} /> View
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card overflow-x-auto">
        <div className="flex items-center justify-between p-5">
          <h2 className="font-semibold">Wheel Segments</h2>
          <div className="flex items-center gap-3">
            <span className={`text-sm font-medium ${valid ? "text-green-600" : "text-rose-600"}`}>Total: {(total / 100).toFixed(2)}% {valid ? "✓" : "⚠"}</span>
            <button onClick={addSegment} className="btn btn-outline btn-sm"><Plus size={14} /> Add Segment</button>
          </div>
        </div>
        <table className="w-full min-w-[1250px] text-sm">
          <thead className="bg-neutral-50 text-xs text-neutral-500">
            <tr>
              <th className="px-4 py-3 text-left">Reward</th>
              <th className="px-4 py-3 text-left">Type</th>
              <th className="px-4 py-3 text-left">Odds</th>
              <th className="px-4 py-3 text-left">Value / Min Cart</th>
              <th className="px-4 py-3 text-left">Coupon / Product</th>
              <th className="px-4 py-3 text-left">Active</th>
              <th className="px-4 py-3 text-right">Remove</th>
            </tr>
          </thead>
          <tbody>
            {segments.map((segment) => {
              const product = products.find((p) => p.id === segment.product_id);
              return (
                <tr key={segment.id} className="border-t border-neutral-100 align-top">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <input value={segment.icon || ""} onChange={(e) => updateSegment(segment.id, { icon: e.target.value })} className="input w-14 text-center" />
                      <input value={segment.label} onChange={(e) => updateSegment(segment.id, { label: e.target.value })} className="input min-w-44" />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select value={segment.reward_type} onChange={(e) => updateSegment(segment.id, { reward_type: e.target.value as Segment["reward_type"] })} className="select">
                      <option value="fixed_discount">Fixed Discount</option>
                      <option value="coupon">Coupon</option>
                      <option value="no_reward">No Reward</option>
                      <option value="free_product">Free Product</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <input type="number" min="0" max="10000" value={segment.probability_basis_points} onChange={(e) => updateSegment(segment.id, { probability_basis_points: Number(e.target.value) })} className="input w-32" />
                    <p className="mt-1 text-xs text-neutral-400">{(Number(segment.probability_basis_points || 0) / 100).toFixed(2)}%</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="grid grid-cols-2 gap-2">
                      <input type="number" min="0" disabled={segment.reward_type !== "fixed_discount"} value={segment.discount_amount ?? 0} onChange={(e) => updateSegment(segment.id, { discount_amount: Number(e.target.value) })} className="input w-28 disabled:bg-neutral-50" placeholder="Off" />
                      <input type="number" min="0" value={segment.minimum_cart_value || 0} onChange={(e) => updateSegment(segment.id, { minimum_cart_value: Number(e.target.value) })} className="input w-28" placeholder="Min cart" />
                    </div>
                    <p className="mt-1 text-xs text-neutral-400">Amount off / minimum cart</p>
                  </td>
                  <td className="px-4 py-3">
                    {segment.reward_type === "coupon" ? (
                      <select value={segment.coupon_id || ""} onChange={(e) => updateSegment(segment.id, { coupon_id: e.target.value || null })} className="select min-w-56">
                        <option value="">Select existing coupon</option>
                        {coupons.map((coupon) => <option key={coupon.id} value={coupon.id}>{coupon.code} - {coupon.type === "fixed" ? `₹${coupon.value} off` : coupon.type === "percentage" ? `${coupon.value}% off` : "Free shipping"}</option>)}
                      </select>
                    ) : segment.reward_type === "free_product" ? (
                      <div className="flex items-center gap-2">
                        <select value={segment.product_id || ""} onChange={(e) => updateSegment(segment.id, { product_id: e.target.value || null, image_url: products.find((product) => product.id === e.target.value)?.images[0] || null })} className="select min-w-56">
                          <option value="">Select product</option>
                          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        {product && <ProductImage src={product.images[0]} alt="" className="h-12 w-12 rounded object-cover" />}
                      </div>
                    ) : (
                      <span className="text-neutral-400">No linked item needed</span>
                    )}
                  </td>
                  <td className="px-4 py-3"><Toggle on={segment.active} onChange={(active) => updateSegment(segment.id, { active })} /></td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => removeSegment(segment)} aria-label={`Remove ${segment.label}`} className="text-neutral-400 hover:text-rose-500"><Trash2 size={15} /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="flex items-center gap-2 p-5 text-xs text-neutral-500"><Sparkles size={14} className="text-amber-500" /> Active probabilities must total 10000 basis points. Zero-probability rewards stay visible in admin but cannot be won.</p>
      </div>
    </div>
  );
}
