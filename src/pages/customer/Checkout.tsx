import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Wallet, Smartphone, CreditCard, Truck, Zap, QrCode } from "lucide-react";
import { useCartStore } from "../../store/cartStore";
import { useCatalogStore } from "../../store/catalogStore";
import { useAuthStore } from "../../store/authStore";
import { useCMSStore } from "../../store/cmsStore";
import { useShippingStore } from "../../store/shippingStore";
import { useToastStore } from "../../store/toastStore";
import ProductImage from "../../components/customer/ProductImage";
import { formatINR } from "../../lib/format";
import type { Order } from "../../data/types";
import { supabase } from "../../lib/supabase";
import { loadRazorpayScript, openRazorpayCheckout } from "../../lib/razorpay";
import { useSEO } from "../../lib/useSEO";
import { clearStoredSpinRewardId, getStoredSpinRewardId } from "../../lib/spinRewards";
import { clearMetaInitiateCheckoutDeduplication, trackMetaInitiateCheckout } from "../../lib/metaPixel";

type SpinRewardPreview = { valid: boolean; message: string; reward_type: string; label: string; discount_amount: number; coupon_code: string | null; minimum_cart_value: number };

export default function Checkout() {
  useSEO({ title: "Checkout", index: false });

  const { lines, buyNowLine, clear, clearBuyNow, couponCode, discountAmount } = useCartStore();
  const { products } = useCatalogStore();
  const user = useAuthStore((s) => s.user);
  const settings = useCMSStore((s) => s.settings);
  const { zones, loaded: zonesLoaded, fetchAll: fetchZones } = useShippingStore();
  const showToast = useToastStore((s) => s.show);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const spinRewardId = searchParams.get("spin_reward_id") || getStoredSpinRewardId();
  const razorpayEnabled = Boolean(import.meta.env.VITE_RAZORPAY_KEY_ID);

  useEffect(() => {
    if (!zonesLoaded) fetchZones();
  }, [zonesLoaded, fetchZones]);

  const [form, setForm] = useState({
    name: user?.fullName || "", phone: user?.phone || "", email: user?.email || "",
    line1: "", line2: "", city: "", state: "Maharashtra", pincode: "",
  });
  const [payment, setPayment] = useState<Order["paymentMethod"]>("cod");
  const [express, setExpress] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [spinPreview, setSpinPreview] = useState<SpinRewardPreview | null>(null);
  const initiateCheckoutTrackedRef = useRef(false);
  const checkoutLines = buyNowLine ? [buyNowLine] : lines;

  // Real zone match for the selected state — same preference order as
  // place_order() itself (a zone that explicitly lists the state, else a
  // catch-all zone with an empty states list, else no zone at all). This is
  // a preview of what the server will actually charge, not the source of
  // truth — place_order() computes and charges the authoritative amount
  // itself from the same tables, so a customer can't affect the real charge
  // by messing with client state.
  const matchedZone =
    zones.find((z) => z.active && z.states.includes(form.state)) ??
    zones.find((z) => z.active && z.states.length === 0);
  const zoneRate = matchedZone?.rates[0];

  const items = checkoutLines.map((l) => ({ line: l, product: products.find((p) => p.id === l.productId) })).filter((i) => i.product);
  const subtotal = items.reduce((s, i) => s + i.product!.price * i.line.quantity, 0);
  const spinPreviewCartKey = JSON.stringify(items.map((i) => ({ product_id: i.product!.id, subtotal: i.product!.price * i.line.quantity })));
  const checkoutDiscount = buyNowLine || spinPreview?.reward_type === "coupon" ? 0 : discountAmount;
  const spinRewardDiscount = spinPreview?.valid ? Number(spinPreview.discount_amount || 0) : 0;
  const freeAbove = zoneRate?.freeAbove ?? settings.freeShippingThreshold;
  const baseShipping = zoneRate?.baseRate ?? settings.standardShippingCharge;
  const shipping = (subtotal - checkoutDiscount - spinRewardDiscount >= freeAbove ? 0 : baseShipping) + (express ? settings.expressShippingCharge : 0);
  const codCharge = payment === "cod" && settings.codAvailable ? settings.codCharge : 0;
  const total = Math.max(0, subtotal - checkoutDiscount - spinRewardDiscount + shipping + codCharge);

  useEffect(() => {
    if (initiateCheckoutTrackedRef.current || items.length === 0 || (!user && !settings.guestCheckoutEnabled)) return;
    trackMetaInitiateCheckout(
      items.map((item) => ({ product: item.product!, quantity: item.line.quantity })),
      total,
      settings.currencyCode,
    );
    initiateCheckoutTrackedRef.current = true;
  }, [items, total, settings.currencyCode, settings.guestCheckoutEnabled, user]);

  useEffect(() => {
    let cancelled = false;
    async function loadSpinPreview() {
      if (!spinRewardId || items.length === 0) {
        setSpinPreview(null);
        return;
      }
      const cartItems = items.map((i) => ({ product_id: i.product!.id, subtotal: i.product!.price * i.line.quantity }));
      const { data, error } = await supabase.rpc("preview_spin_reward", { p_spin_reward_id: spinRewardId, p_cart_items: cartItems });
      if (cancelled) return;
      if (error) {
        setSpinPreview({ valid: false, message: error.message || "Reward is unavailable", reward_type: "", label: "Spin reward", discount_amount: 0, coupon_code: null, minimum_cart_value: 0 });
        return;
      }
      const preview = Array.isArray(data) ? data[0] : data;
      setSpinPreview(preview ? { ...preview, discount_amount: Number(preview.discount_amount || 0), minimum_cart_value: Number(preview.minimum_cart_value || 0) } : null);
    }
    loadSpinPreview();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinRewardId, spinPreviewCartKey]);

  function updateField(key: string, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function buildOrderPayload() {
    return {
      p_customer_id: user?.id || null,
      p_guest_email: user ? null : form.email,
      p_guest_phone: user ? null : form.phone,
      p_shipping: { name: form.name, phone: form.phone, line1: form.line1, line2: form.line2, city: form.city, state: form.state, pincode: form.pincode },
      p_items: items.map((i) => ({
        product_id: i.product!.id,
        product_name: i.product!.name,
        brand: i.product!.brand,
        sku: i.product!.sku,
        size: i.line.size,
        color: i.line.color,
        unit_price: i.product!.price,
        original_price: i.product!.originalPrice,
        quantity: i.line.quantity,
        photo_url: i.product!.images[0],
      })),
      p_payment_method: payment,
      p_coupon_code: buyNowLine ? null : couponCode,
      p_razorpay_order_id: null as string | null,
      p_express: express,
    };
  }

  async function placeOrderReal() {
    if (payment === "cod" || payment === "qr") {
      const payload = buildOrderPayload();
      const { data: order, error } = spinRewardId
        ? await supabase.rpc("place_order_with_spin_reward", { ...payload, p_customer_id: user?.id || "", p_spin_reward_id: spinRewardId })
        : await supabase.rpc("place_order", payload);
      if (error) throw error;
      clearMetaInitiateCheckoutDeduplication();
      if (spinRewardId) clearStoredSpinRewardId();
      if (buyNowLine) clearBuyNow(); else clear();
      showToast(payment === "qr" ? "Order placed — complete your payment to confirm it." : "Order placed successfully!", "success");
      navigate(`/order-success/${order.id}`);
      return;
    }

    // Razorpay flow for upi/online — order is only created server-side after
    // the payment signature is verified (see verify-razorpay-payment function).
    if (!razorpayEnabled) {
      throw new Error("Online payments are not enabled yet. Please choose Cash on Delivery.");
    }

    const { data: rzpOrder, error: rzpError } = await supabase.functions.invoke("create-razorpay-order", {
      body: { amount: total, receipt: `ord_${Date.now()}` },
    });
    if (rzpError || rzpOrder?.error) throw new Error(rzpOrder?.error || rzpError?.message || "Could not start payment");

    await loadRazorpayScript();

    openRazorpayCheckout({
      key: import.meta.env.VITE_RAZORPAY_KEY_ID,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      order_id: rzpOrder.id,
      name: settings.brandName,
      description: `Order for ${items.length} item(s)`,
      prefill: { name: form.name, contact: form.phone, email: form.email || user?.email },
      theme: { color: settings.primaryColor },
      handler: async (response) => {
        try {
          const { data: verifyData, error: verifyError } = await supabase.functions.invoke("verify-razorpay-payment", {
            body: { ...response, order_payload: { ...buildOrderPayload(), p_spin_reward_id: spinRewardId } },
          });
          if (verifyError || verifyData?.error) throw new Error(verifyData?.error || verifyError?.message || "Payment verification failed");
          clearMetaInitiateCheckoutDeduplication();
          if (spinRewardId) clearStoredSpinRewardId();
          if (buyNowLine) clearBuyNow(); else clear();
          showToast("Payment successful — order placed!", "success");
          navigate(`/order-success/${verifyData.order.id}`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Payment verification failed", "error");
        } finally {
          setPlacing(false);
        }
      },
      modal: { ondismiss: () => setPlacing(false) },
    });
  }

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) return;
    if (!user) {
      navigate("/register", { state: { from: "/checkout" } });
      return;
    }
    if (spinRewardId && spinPreview && !spinPreview.valid) {
      showToast(spinPreview.message || "This reward cannot be applied to this cart.", "error");
      return;
    }
    setPlacing(true);
    try {
      await placeOrderReal();
      if (payment === "cod" || payment === "qr") setPlacing(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not place order", "error");
      setPlacing(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center">
        <p className="text-neutral-500">Your cart is empty.</p>
      </div>
    );
  }

  if (!user && !settings.guestCheckoutEnabled) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center">
        <p className="font-semibold text-lg mb-1">Please sign in to check out</p>
        <p className="text-neutral-500 text-sm mb-5">Guest checkout isn't available right now — sign in or create an account to continue. Your cart will be waiting for you.</p>
        <div className="flex gap-3 justify-center">
          <button onClick={() => navigate("/login", { state: { from: "/checkout" } })} className="btn btn-primary">Sign In</button>
          <button onClick={() => navigate("/register", { state: { from: "/checkout" } })} className="btn btn-outline">Create Account</button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="text-display text-3xl sm:text-4xl mb-6">Checkout</h1>
      <form onSubmit={placeOrder} className="grid lg:grid-cols-[1fr_360px] gap-8">
        <div className="space-y-6">
          <div className="card p-5">
            <div className="flex items-baseline justify-between gap-3 mb-4">
              <h3 className="font-semibold">Shipping Address</h3>
              <span className="text-xs text-neutral-400"><span className="text-rose-600">*</span> Required</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="field-label">Full Name <span className="text-rose-600">*</span></label>
                <input required value={form.name} onChange={(e) => updateField("name", e.target.value)} className="input" />
              </div>
              <div>
                <label className="field-label">Phone Number <span className="text-rose-600">*</span></label>
                <input required value={form.phone} onChange={(e) => updateField("phone", e.target.value)} className="input" />
              </div>
              {!user && (
                <div className="sm:col-span-2">
                  <label className="field-label">Email (for order updates) <span className="text-rose-600">*</span></label>
                  <input required type="email" value={form.email} onChange={(e) => updateField("email", e.target.value)} className="input" />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="field-label">Address Line 1 <span className="text-rose-600">*</span></label>
                <input required value={form.line1} onChange={(e) => updateField("line1", e.target.value)} className="input" placeholder="House no, Street, Area" />
              </div>
              <div className="sm:col-span-2">
                <label className="field-label">Address Line 2 <span className="font-normal normal-case text-neutral-400">(optional)</span></label>
                <input value={form.line2} onChange={(e) => updateField("line2", e.target.value)} className="input" placeholder="Landmark" />
              </div>
              <div>
                <label className="field-label">City <span className="text-rose-600">*</span></label>
                <input required value={form.city} onChange={(e) => updateField("city", e.target.value)} className="input" />
              </div>
              <div>
                <label className="field-label">State <span className="text-rose-600">*</span></label>
                <select required value={form.state} onChange={(e) => updateField("state", e.target.value)} className="select">
                  {[
                    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
                    "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra",
                    "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim",
                    "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
                    "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
                    "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
                  ].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Pincode <span className="text-rose-600">*</span></label>
                <input required value={form.pincode} onChange={(e) => updateField("pincode", e.target.value)} className="input" maxLength={6} />
              </div>
            </div>
            {zonesLoaded && zoneRate && (
              <p className="flex items-center gap-1.5 text-xs text-neutral-500 mt-3">
                <Truck size={13} /> Estimated delivery to {form.state}: {zoneRate.minDays}-{zoneRate.maxDays} days via {zoneRate.courier || "our delivery partner"}
              </p>
            )}
          </div>

          {settings.expressShippingCharge > 0 && (
            <div className="card p-5">
              <h3 className="font-semibold mb-4">Delivery Speed</h3>
              <div className="space-y-2.5">
                <label className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer ${!express ? "border-(--color-primary) bg-orange-50/40" : "border-neutral-200"}`}>
                  <input type="radio" checked={!express} onChange={() => setExpress(false)} className="accent-(--color-primary)" />
                  <Truck size={18} className="text-neutral-500" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">Standard Delivery</p>
                    <p className="text-xs text-neutral-500">{zoneRate ? `${zoneRate.minDays}-${zoneRate.maxDays} days` : "Regular delivery"}</p>
                  </div>
                </label>
                <label className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer ${express ? "border-(--color-primary) bg-orange-50/40" : "border-neutral-200"}`}>
                  <input type="radio" checked={express} onChange={() => setExpress(true)} className="accent-(--color-primary)" />
                  <Zap size={18} className="text-neutral-500" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">Express Delivery</p>
                    <p className="text-xs text-neutral-500">Faster dispatch · +{formatINR(settings.expressShippingCharge)}</p>
                  </div>
                </label>
              </div>
            </div>
          )}

          <div className="card p-5">
            <h3 className="font-semibold mb-4">Payment Method <span className="text-rose-600">*</span></h3>
            <div className="space-y-2.5">
              {[
                { id: "cod" as const, label: "Cash on Delivery", desc: `Pay ₹${settings.codCharge} extra on delivery`, icon: Wallet, disabled: !settings.codAvailable },
                ...(settings.activePaymentGateway === "qr"
                  ? [{ id: "qr" as const, label: "QR Code / UPI", desc: "Scan, pay, then upload your payment screenshot", icon: QrCode, disabled: false }]
                  : [
                      { id: "upi" as const, label: "UPI", desc: razorpayEnabled ? "Pay via Google Pay, PhonePe, Paytm" : "Scanner payment coming soon", icon: Smartphone, disabled: !razorpayEnabled },
                      { id: "online" as const, label: "Card / Net Banking", desc: razorpayEnabled ? "Secure payment gateway" : "Online payments coming soon", icon: CreditCard, disabled: !razorpayEnabled },
                    ]),
              ].map((opt) => (
                <label key={opt.id} className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer ${payment === opt.id ? "border-(--color-primary) bg-orange-50/40" : "border-neutral-200"} ${opt.disabled ? "opacity-40 cursor-not-allowed" : ""}`}>
                  <input type="radio" checked={payment === opt.id} disabled={opt.disabled} onChange={() => setPayment(opt.id)} className="accent-(--color-primary)" />
                  <opt.icon size={18} className="text-neutral-500" />
                  <div className="flex-1">
                    <p className="text-sm font-medium">{opt.label}</p>
                    <p className="text-xs text-neutral-500">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="card p-5 h-fit">
          <h3 className="font-semibold mb-4">Order Summary</h3>
          <div className="space-y-3 max-h-64 overflow-y-auto mb-4">
            {items.map(({ line, product }) => (
              <div key={`${line.productId}-${line.size}`} className="flex gap-3">
                <div className="w-14 h-14 bg-neutral-50 rounded-lg overflow-hidden shrink-0">
                  <ProductImage src={product!.images[0]} alt={product!.name} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium line-clamp-1">{product!.name}</p>
                  <p className="text-[11px] text-neutral-500">Size {line.size} · Qty {line.quantity}</p>
                </div>
                <span className="text-xs font-semibold">{formatINR(product!.price * line.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-2 text-sm border-t border-neutral-200 pt-3">
            <div className="flex justify-between"><span className="text-neutral-500">Subtotal</span><span>{formatINR(subtotal)}</span></div>
            {checkoutDiscount > 0 && <div className="flex justify-between text-green-600"><span>Discount ({couponCode})</span><span>-{formatINR(checkoutDiscount)}</span></div>}
            {spinPreview && (
              <div className={`rounded-lg border px-3 py-2 text-xs ${spinPreview.valid ? "border-green-200 bg-green-50 text-green-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
                <div className="flex justify-between gap-3">
                  <span>{spinPreview.valid ? `Spin reward (${spinPreview.label})` : "Spin reward"}</span>
                  {spinPreview.valid && spinRewardDiscount > 0 && <span>-{formatINR(spinRewardDiscount)}</span>}
                </div>
                {!spinPreview.valid && <p className="mt-1">{spinPreview.message}</p>}
              </div>
            )}
            <div className="flex justify-between"><span className="text-neutral-500">Shipping{express ? " (Express)" : ""}</span><span>{shipping === 0 ? "FREE" : formatINR(shipping)}</span></div>
            {codCharge > 0 && <div className="flex justify-between"><span className="text-neutral-500">COD Charge</span><span>{formatINR(codCharge)}</span></div>}
          </div>
          <div className="border-t border-neutral-200 mt-3 pt-3 flex justify-between font-semibold">
            <span>Total</span><span>{formatINR(total)}</span>
          </div>
          <button disabled={placing} className="btn btn-primary w-full mt-5">
            {placing ? "Placing Order..." : `Place Order · ${formatINR(total)}`}
          </button>
        </div>
      </form>
    </div>
  );
}
