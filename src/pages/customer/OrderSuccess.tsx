import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Package, MessageCircle, Clock, XCircle, Upload, RefreshCw, ShieldAlert, Mail, KeyRound, Send, Loader2 } from "lucide-react";
import QRCode from "qrcode";
import { useCMSStore } from "../../store/cmsStore";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { formatINR, formatDate, formatDateTime } from "../../lib/format";
import { supabase } from "../../lib/supabase";
import { useSEO } from "../../lib/useSEO";
import { createWhatsAppUrl } from "../../lib/whatsapp";

interface OrderConfirmation {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentDueAt: string | null;
  guestEmail: string | null;
  total: number;
  shippingName: string;
  shippingLine1: string;
  shippingCity: string;
  shippingState: string;
  shippingPincode: string;
  createdAt: string;
  attemptCount: number;
  contactVerifiedAt: string | null;
  contactVerifiedEmail: string | null;
  guestPhone: string | null;
  latestProof: { id: string; status: string; adminNote: string | null; createdAt: string } | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapConfirmation(row: any): OrderConfirmation {
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paymentDueAt: row.payment_due_at,
    guestEmail: row.guest_email,
    guestPhone: row.guest_phone,
    total: row.total,
    shippingName: row.shipping_name,
    shippingLine1: row.shipping_line1,
    shippingCity: row.shipping_city,
    shippingState: row.shipping_state,
    shippingPincode: row.shipping_pincode,
    createdAt: row.created_at,
    attemptCount: row.attempt_count,
    contactVerifiedAt: row.contact_verified_at,
    contactVerifiedEmail: row.contact_verified_email,
    latestProof: row.latest_proof
      ? { id: row.latest_proof.id, status: row.latest_proof.status, adminNote: row.latest_proof.admin_note, createdAt: row.latest_proof.created_at }
      : null,
  };
}

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

async function getFunctionErrorMessage(error: unknown, fallback = "Upload failed") {
  if (!error || typeof error !== "object") return fallback;
  const maybeContext = "context" in error ? (error as { context?: unknown }).context : undefined;
  if (maybeContext instanceof Response) {
    try {
      const payload = await maybeContext.clone().json();
      if (payload?.error) return String(payload.error);
      if (payload?.message) return String(payload.message);
    } catch {
      try {
        const text = await maybeContext.clone().text();
        if (text) return text;
      } catch {
        // Fall through to the SDK error message.
      }
    }
  }
  return error instanceof Error ? error.message : fallback;
}

function OrderOtpGate({ confirmation, onVerified }: { confirmation: OrderConfirmation; onVerified: () => void }) {
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.show);
  const [token, setToken] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const autoSent = useRef(false);
  const guestEmail = confirmation.guestEmail || "";
  const targetLabel = guestEmail ? guestEmail : user?.email ? user.email : "your account email";

  const sendOtp = useCallback(async (showSuccess = true) => {
    setSending(true);
    setStatus(null);
    try {
      const { data, error } = await supabase.functions.invoke("send-order-otp", {
        body: { order_id: confirmation.id, email: guestEmail || null },
      });
      if (error) throw new Error(await getFunctionErrorMessage(error, "Could not send the OTP"));
      if (data?.error) throw new Error(data.error);
      setStatus(`We sent a 6-digit OTP to ${targetLabel}.`);
      if (showSuccess) showToast("OTP sent", "success");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not send the OTP";
      setStatus(message);
      if (showSuccess) showToast(message, "error");
    } finally {
      setSending(false);
    }
  }, [confirmation.id, guestEmail, showToast, targetLabel]);

  useEffect(() => {
    if (confirmation.contactVerifiedAt || autoSent.current) return;
    autoSent.current = true;
    void sendOtp(false);
  }, [confirmation.contactVerifiedAt, sendOtp]);

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (token.trim().length < 4) return;

    setVerifying(true);
    setStatus(null);
    try {
      const { data, error } = await supabase.functions.invoke("verify-order-otp", {
        body: { order_id: confirmation.id, email: guestEmail || null, token: token.trim() },
      });
      if (error) throw new Error(await getFunctionErrorMessage(error, "OTP verification failed"));
      if (data?.error) throw new Error(data.error);
      sessionStorage.setItem(`order-otp:${confirmation.id}`, confirmation.contactVerifiedEmail || guestEmail || "verified");
      showToast("Email verified", "success");
      onVerified();
    } catch (err) {
      const message = err instanceof Error ? err.message : "OTP verification failed";
      setStatus(message);
      showToast(message, "error");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="card p-5 mt-6 text-left border-amber-200 bg-amber-50/40">
      <div className="flex items-center gap-2 text-amber-700 font-medium">
        <Mail size={18} /> Verify your email to continue
      </div>
      <p className="text-sm text-neutral-600 mt-1">
        We sent a one-time code to <span className="font-semibold text-neutral-800">{targetLabel}</span>.
      </p>
      {status && <p className="text-sm mt-2 text-neutral-600">{status}</p>}
      <form onSubmit={verifyOtp} className="mt-4 space-y-3">
        <input
          value={token}
          onChange={(e) => setToken(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="input input-icon-left text-center tracking-[0.35em] font-mono"
          placeholder="000000"
          inputMode="numeric"
          maxLength={6}
        />
        <button disabled={verifying || token.length < 6} className="btn btn-primary btn-sm w-full">
          <KeyRound size={14} /> {verifying ? "Verifying..." : "Verify OTP"}
        </button>
      </form>
      <div className="flex items-center gap-3 mt-4">
        <button onClick={() => sendOtp()} disabled={sending} className="btn btn-outline btn-sm">
          {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {sending ? "Sending..." : "Resend OTP"}
        </button>
        <p className="text-xs text-neutral-500">Enter the code before the payment / COD instructions appear.</p>
      </div>
    </div>
  );
}

function QRPaymentPanel({ confirmation, onSubmitted }: { confirmation: OrderConfirmation; onSubmitted: () => void }) {
  const settings = useCMSStore((s) => s.settings);
  const user = useAuthStore((s) => s.user);
  const showToast = useToastStore((s) => s.show);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [amountClaimed, setAmountClaimed] = useState(
    confirmation.paymentMethod === "cod" ? "200" : String(confirmation.total)
  );
  const [guestContact, setGuestContact] = useState("");
  const [uploading, setUploading] = useState(false);

  const isCodAdvance = confirmation.paymentMethod === "cod";
  const advanceAmount = isCodAdvance ? 200 : confirmation.total;

  useEffect(() => {
    if (!settings.upiId) { setQrDataUrl(null); return; }
    const upiUrl = `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(settings.brandName)}&am=${advanceAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(confirmation.orderNumber)}`;
    QRCode.toDataURL(upiUrl, { width: 240, margin: 1 }).then(setQrDataUrl).catch(() => setQrDataUrl(null));
  }, [settings.upiId, settings.brandName, advanceAmount, confirmation.orderNumber]);

  useEffect(() => {
    setAmountClaimed(String(advanceAmount));
  }, [advanceAmount]);

  const attemptsLeft = settings.qrMaxPaymentAttempts - confirmation.attemptCount;
  const maxedOut = attemptsLeft <= 0;
  const awaitingReview = confirmation.latestProof?.status === "pending";

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) return showToast("Only JPEG, PNG, or WebP screenshots are accepted", "error");
    if (file.size > MAX_BYTES) return showToast("File is too large (max 5MB)", "error");
    if (!user && !guestContact.trim()) return showToast("Enter the email or phone you used at checkout", "error");

    setUploading(true);
    try {
      const contact = guestContact.trim();
      const body = new FormData();
      body.append("order_id", confirmation.id);
      body.append("file", file, file.name || "payment-proof.jpg");
      if (amountClaimed) body.append("amount_claimed", String(Number(amountClaimed)));
      if (!user && contact) {
        if (contact.includes("@")) body.append("guest_email", contact);
        else body.append("guest_phone", contact.replace(/\D/g, ""));
      }

      const { data, error } = await supabase.functions.invoke("submit-payment-proof", {
        body,
      });
      if (error) throw new Error(await getFunctionErrorMessage(error));
      if (data?.error) throw new Error(data.error);
      showToast("Payment screenshot submitted — we'll verify it shortly.", "success");
      setFile(null);
      onSubmitted();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  }

  if (confirmation.paymentStatus === "paid") {
    return (
      <div className="card p-5 mt-6 text-left border-green-200 bg-green-50/40">
        <div className="flex items-center gap-2 text-green-700 font-medium"><CheckCircle2 size={18} /> Payment verified</div>
        <p className="text-sm text-neutral-600 mt-1">Your payment has been confirmed and the order is now being processed.</p>
      </div>
    );
  }

  if (confirmation.status === "cancelled") {
    return (
      <div className="card p-5 mt-6 text-left border-neutral-200">
        <div className="flex items-center gap-2 text-neutral-700 font-medium"><XCircle size={18} /> This order was cancelled</div>
        {confirmation.latestProof?.adminNote || confirmation.paymentMethod === "qr" || confirmation.paymentMethod === "cod" ? (
          <p className="text-sm text-neutral-500 mt-1">
            If payment wasn't completed in time, the order is automatically cancelled and the items are released back into stock.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="card p-5 mt-6 text-left">
      <h3 className="font-semibold mb-1">Complete Your Payment</h3>
      {confirmation.paymentDueAt && (
        <p className="flex items-center gap-1.5 text-xs text-amber-600 mb-4">
          <Clock size={13} /> Pay by {formatDateTime(confirmation.paymentDueAt)} — after that, this order will be automatically cancelled and its items released back into stock.
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-5">
        <div className="shrink-0 text-center">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="UPI payment QR code" className="w-48 h-48 rounded-lg border border-neutral-200" />
          ) : (
            <div className="w-48 h-48 rounded-lg border border-neutral-200 flex items-center justify-center text-xs text-neutral-400 text-center p-4">
              QR unavailable — pay to {settings.upiId || "the store's UPI ID"} directly
            </div>
          )}
          <p className="text-sm font-semibold mt-2">{formatINR(advanceAmount)}</p>
          <p className="text-xs text-neutral-500">Scan with any UPI app</p>
        </div>

        <div className="flex-1">
          {awaitingReview ? (
            <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 text-sm text-blue-800">
              <p className="font-medium">Your screenshot is being reviewed</p>
              <p className="mt-1 text-blue-700/80">Submitted {formatDate(confirmation.latestProof!.createdAt)}. We'll update this page once it's verified — no need to upload another one yet.</p>
            </div>
          ) : maxedOut ? (
            <div className="bg-rose-50 border border-rose-100 rounded-lg p-4 text-sm text-rose-800 flex gap-2">
              <ShieldAlert size={16} className="shrink-0 mt-0.5" />
              <p>You've reached the maximum number of payment attempts for this order. Please contact support to complete your payment.</p>
            </div>
          ) : (
            <form onSubmit={handleUpload} className="space-y-3">
              {confirmation.latestProof?.status === "rejected" && (
                <div className="bg-rose-50 border border-rose-100 rounded-lg p-3 text-sm text-rose-700">
                  Your last screenshot wasn't accepted{confirmation.latestProof.adminNote ? `: ${confirmation.latestProof.adminNote}` : "."} Please try again.
                </div>
              )}
              {!user && (
                <div>
                  <label className="field-label">Email or phone used at checkout</label>
                  <input value={guestContact} onChange={(e) => setGuestContact(e.target.value)} className="input" required />
                </div>
              )}
              {!isCodAdvance && (
                <div>
                  <label className="field-label">Amount Paid (₹)</label>
                  <input type="number" step="0.01" value={amountClaimed} onChange={(e) => setAmountClaimed(e.target.value)} className="input" />
                </div>
              )}
              <div>
                <label className="field-label">Payment Screenshot</label>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} className="input" required />
              </div>
              <button disabled={uploading || !file} className="btn btn-primary btn-sm w-full">
                <Upload size={14} /> {uploading ? "Uploading..." : "Submit Payment Proof"}
              </button>
              <p className="text-xs text-neutral-400 text-center">{Math.max(attemptsLeft, 0)} attempt{attemptsLeft === 1 ? "" : "s"} remaining</p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function OrderSuccessContent({ confirmation, settings, loadConfirmation }: { confirmation: OrderConfirmation; settings: { whatsappNumber: string }; loadConfirmation: () => Promise<void> }) {
  const storageKey = `order-otp:${confirmation.id}`;
  const hasPendingProof = confirmation.latestProof?.status === "pending";
  const isAwaitingVerification = confirmation.paymentStatus === "awaiting_verification" && confirmation.status !== "cancelled";
  const isPendingPayment = ["qr", "cod"].includes(confirmation.paymentMethod) && confirmation.paymentStatus !== "paid" && confirmation.status !== "cancelled";
  const isPendingAwaitingUpload = isPendingPayment && !hasPendingProof;
  const isProofSubmitted = isPendingPayment && hasPendingProof;
  const isPaymentIncomplete = confirmation.paymentStatus !== "paid" && confirmation.status !== "cancelled";
  const isGuestOrder = confirmation.guestEmail !== null || confirmation.guestPhone !== null;
  const needsContactOtp = isPaymentIncomplete && !confirmation.contactVerifiedAt && isGuestOrder;
  const [otpVerified, setOtpVerified] = useState(() => Boolean(confirmation.contactVerifiedAt || sessionStorage.getItem(storageKey)));

  useEffect(() => {
    if (confirmation.contactVerifiedAt) {
      setOtpVerified(true);
      sessionStorage.setItem(storageKey, confirmation.contactVerifiedEmail || confirmation.guestEmail || "verified");
      return;
    }
    setOtpVerified(Boolean(sessionStorage.getItem(storageKey)));
  }, [confirmation.contactVerifiedAt, confirmation.contactVerifiedEmail, confirmation.guestEmail, storageKey]);

  useEffect(() => {
    if (!confirmation.contactVerifiedAt) setOtpVerified(false);
  }, [confirmation.contactVerifiedAt, confirmation.id]);

  const showPendingState = isPaymentIncomplete && !needsContactOtp;

  return (
    <div className="max-w-2xl mx-auto px-4 py-16 text-center">
      <CheckCircle2 size={56} className={showPendingState ? "mx-auto text-amber-500" : "mx-auto text-green-500"} />
      <h1 className="text-display text-3xl sm:text-4xl mt-4">
        {isAwaitingVerification
          ? "Payment Submitted"
          : isPendingAwaitingUpload
          ? "Please Complete Your Payment"
          : isProofSubmitted
          ? "Order Placed!"
          : showPendingState
          ? "Order Placed!"
          : "Order Confirmed!"}
      </h1>
      <p className="text-neutral-500 mt-2">
        Thank you {confirmation.shippingName.split(" ")[0]}! Your order <span className="font-semibold text-neutral-800">{confirmation.orderNumber}</span>
        {isAwaitingVerification ? " has been placed and is awaiting payment verification." : isPendingAwaitingUpload ? " is waiting for your payment screenshot to complete the order." : isProofSubmitted ? " has been placed and your payment screenshot is now awaiting verification." : showPendingState ? " has been placed — complete your payment to confirm it." : "."}
      </p>

      <div className="card p-5 text-left mt-8">
        <div className="flex justify-between text-sm mb-3">
          <span className="text-neutral-500">Order Date</span>
          <span>{formatDate(confirmation.createdAt)}</span>
        </div>
        <div className="flex justify-between text-sm mb-3">
          <span className="text-neutral-500">Payment Method</span>
          <span className="capitalize">{confirmation.paymentMethod === "cod" ? "Cash on Delivery" : confirmation.paymentMethod === "qr" ? "QR Code / UPI" : confirmation.paymentMethod}</span>
        </div>
        <div className="flex justify-between text-sm mb-3">
          <span className="text-neutral-500">Delivery Address</span>
          <span className="text-right max-w-[60%]">{confirmation.shippingLine1}, {confirmation.shippingCity}, {confirmation.shippingState} {confirmation.shippingPincode}</span>
        </div>
        <div className="border-t border-neutral-200 pt-3 flex justify-between font-semibold">
          <span>{isAwaitingVerification ? "Waiting for verification" : isPendingPayment ? (confirmation.paymentMethod === "cod" ? "Advance Payment Due" : "Amount Due") : "Total Paid"}</span>
          <span>{formatINR(confirmation.paymentMethod === "cod" && isPendingPayment ? 200 : confirmation.total)}</span>
        </div>
      </div>

      {isPendingPayment && !otpVerified && needsContactOtp && (
        <OrderOtpGate confirmation={confirmation} onVerified={() => { setOtpVerified(true); void loadConfirmation(); }} />
      )}

      {isPendingPayment && otpVerified && (
        <>
          <QRPaymentPanel confirmation={confirmation} onSubmitted={loadConfirmation} />
          <button onClick={() => loadConfirmation()} className="btn btn-outline btn-sm mt-3">
            <RefreshCw size={13} /> Refresh Status
          </button>
        </>
      )}

      <div className="flex flex-col sm:flex-row gap-3 mt-8 justify-center">
        <Link to={`/account/orders/${confirmation.id}`} className="btn btn-dark">
          <Package size={16} /> Track Order & Download Invoice
        </Link>
        <a
          href={createWhatsAppUrl(settings.whatsappNumber) ?? "#"}
          target="_blank"
          rel="noreferrer"
          className="btn btn-outline"
          aria-disabled={!createWhatsAppUrl(settings.whatsappNumber)}
          onClick={(e) => { if (!createWhatsAppUrl(settings.whatsappNumber)) e.preventDefault(); }}
        >
          <MessageCircle size={16} /> Message Us on WhatsApp
        </a>
        <Link to="/products" className="btn btn-primary">Continue Shopping</Link>
      </div>
    </div>
  );
}

export default function OrderSuccess() {
  useSEO({ title: "Order Confirmed", index: false });

  const { orderId } = useParams();
  const settings = useCMSStore((s) => s.settings);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null | undefined>(undefined);

  const loadConfirmation = useCallback(async () => {
    if (!orderId) return;
    const { data } = await supabase.rpc("get_order_confirmation", { p_order_id: orderId });
    setConfirmation(data ? mapConfirmation(data) : null);
  }, [orderId]);

  useEffect(() => {
    loadConfirmation();
  }, [loadConfirmation]);

  useEffect(() => {
    if (!orderId) return;
    const channel = supabase
      .channel(`order-success-realtime-${orderId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${orderId}` }, () => loadConfirmation())
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_proofs", filter: `order_id=eq.${orderId}` }, () => loadConfirmation())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orderId, loadConfirmation]);

  if (confirmation === undefined) {
    return <div className="max-w-lg mx-auto px-4 py-24 text-center text-neutral-400">Loading your order...</div>;
  }

  if (!confirmation) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center">
        <p className="text-neutral-500">Order not found.</p>
        <Link to="/" className="btn btn-primary mt-4 inline-flex">Go Home</Link>
      </div>
    );
  }

  return <OrderSuccessContent confirmation={confirmation} settings={{ whatsappNumber: settings.whatsappNumber }} loadConfirmation={loadConfirmation} />;
}
