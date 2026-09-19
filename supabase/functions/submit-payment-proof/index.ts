// Supabase Edge Function: submit-payment-proof
//
// The one upload path for QR payment screenshots — guest and signed-in
// customers both go through this, rather than two separate code paths.
// Reason: a guest has no Supabase Auth session, so there's no auth.uid()
// for a storage RLS policy to check against. Rather than build one flow
// for signed-in customers (direct-to-storage, RLS-gated) and a different
// one for guests, everyone uploads through here: this function verifies
// ownership itself, then writes to the private `payment-proofs` bucket
// with the service role.
//
// Deploy with: supabase functions deploy submit-payment-proof
// Requires secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { getClientIp, isBlocked } from "../_shared/ipGuard.ts";

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeMimeType(mimeType: string) {
  return mimeType === "image/jpg" ? "image/jpeg" : mimeType;
}

function mimeTypeFromName(fileName: string) {
  const ext = fileName.toLowerCase().split(".").pop();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "application/octet-stream";
}

function normalizePhone(phone: string | null | undefined) {
  return (phone || "").replace(/\D/g, "");
}

function normalizeEmail(email: string | null | undefined) {
  return (email || "").trim().toLowerCase();
}

async function readRequestPayload(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return { error: "Payment screenshot is required" };
    }
    return {
      order_id: String(form.get("order_id") || ""),
      fileBytes: new Uint8Array(await file.arrayBuffer()),
      file_name: file.name,
      mime_type: normalizeMimeType(file.type || mimeTypeFromName(file.name)),
      amount_claimed: form.get("amount_claimed") ? Number(form.get("amount_claimed")) : undefined,
      guest_email: form.get("guest_email") ? String(form.get("guest_email")) : undefined,
      guest_phone: form.get("guest_phone") ? String(form.get("guest_phone")) : undefined,
    };
  }

  const {
    order_id,
    file_base64,
    file_name,
    mime_type,
    amount_claimed,
    guest_email,
    guest_phone,
  } = await req.json();

  return {
    order_id,
    fileBytes: file_base64 ? Uint8Array.from(atob(file_base64), (c) => c.charCodeAt(0)) : undefined,
    file_name,
    mime_type: normalizeMimeType(mime_type || ""),
    amount_claimed,
    guest_email,
    guest_phone,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const ip = getClientIp(req);
  if (await isBlocked(ip, "api")) {
    return jsonResponse({ error: "Request blocked" }, 403);
  }

  try {
    const {
      order_id,
      fileBytes,
      file_name,
      mime_type,
      amount_claimed,
      guest_email,
      guest_phone,
      error: payloadError,
    } = await readRequestPayload(req);

    if (payloadError) {
      return jsonResponse({ error: payloadError }, 400);
    }
    if (!order_id || !fileBytes || !mime_type) {
      return jsonResponse({ error: "Missing required fields" }, 400);
    }
    if (!ALLOWED_MIME_TYPES.includes(mime_type)) {
      return jsonResponse({ error: "Only JPEG, PNG, or WebP screenshots are accepted" }, 400);
    }

    if (fileBytes.byteLength > MAX_FILE_BYTES) {
      return jsonResponse({ error: "File is too large (max 5MB)" }, 400);
    }
    if (fileBytes.byteLength === 0) {
      return jsonResponse({ error: "Empty file" }, 400);
    }

    // Read secrets with fallbacks so Dashboard/CLI restrictions on names
    // that start with `SUPABASE_` don't block deployments. Prefer the
    // standard names, but allow alternate names such as
    // `PUBLIC_SUPABASE_URL`, `SERVICE_ROLE_KEY`, `PUBLIC_ANON_KEY`.
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("PUBLIC_SUPABASE_URL") ?? Deno.env.get("MY_SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY") ?? Deno.env.get("MY_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Rate limit (complements the permanent max-attempts cap below — this
    // one just slows down rapid automated retries).
    const { data: rateOk } = await supabase.rpc("check_rate_limit", {
      p_bucket_key: `payment-proof:${order_id}`,
      p_max_attempts: 5,
      p_window_seconds: 600,
    });
    if (rateOk === false) {
      return jsonResponse({ error: "Too many attempts. Please wait a few minutes and try again." }, 429);
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, customer_id, guest_email, guest_phone, payment_method, payment_status, status, total, payment_due_at")
      .eq("id", order_id)
      .single();

    if (orderError || !order) {
      return jsonResponse({ error: "Order not found" }, 404);
    }
    if (!["qr", "cod"].includes(order.payment_method)) {
      return jsonResponse({ error: "This order isn't using QR payment" }, 400);
    }
    if (order.status !== "pending" || !["pending", "awaiting_verification"].includes(order.payment_status)) {
      return jsonResponse({ error: "This order can no longer accept a payment proof" }, 400);
    }
    if (order.payment_due_at && new Date(order.payment_due_at).getTime() <= Date.now()) {
      return jsonResponse({ error: "This order can no longer accept a payment proof" }, 400);
    }

    // Ownership check: signed-in customers via their JWT; guests via a
    // contact-detail cross-check against what's on the order (mirrors the
    // pattern track_order() already uses for guest order lookups).
    let isOwner = false;
    let resolvedOwnerEmail = "";
    let authenticatedEmailVerified = false;
    const authHeader = req.headers.get("Authorization");
    if (order.customer_id) {
      if (!authHeader) return jsonResponse({ error: "Please sign in to submit payment proof for this order" }, 401);
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("PUBLIC_ANON_KEY") ?? Deno.env.get("MY_ANON_KEY")!;
      const callerClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData } = await callerClient.auth.getUser();
      isOwner = userData?.user?.id === order.customer_id;
      resolvedOwnerEmail = normalizeEmail(userData?.user?.email || "");
      authenticatedEmailVerified = Boolean(userData?.user?.email_confirmed_at);
    } else {
      isOwner = Boolean(
        (guest_email && order.guest_email && guest_email.toLowerCase() === order.guest_email.toLowerCase()) ||
        (guest_phone && order.guest_phone && normalizePhone(guest_phone) === normalizePhone(order.guest_phone))
      );
      resolvedOwnerEmail = normalizeEmail(order.guest_email || guest_email || "");
    }
    if (!isOwner) {
      return jsonResponse({ error: "This order doesn't match your account details" }, 403);
    }
    if (!resolvedOwnerEmail) {
      return jsonResponse({ error: "Could not determine the verification email" }, 400);
    }

    if (order.customer_id) {
      if (!authenticatedEmailVerified) {
        return jsonResponse({ error: "Please verify your account email before uploading payment proof" }, 403);
      }
    } else {
      const { data: contactVerification } = await supabase
        .from("order_contact_verifications")
        .select("contact_email, verified_at")
        .eq("order_id", order_id)
        .maybeSingle();
      if (!contactVerification || normalizeEmail(contactVerification.contact_email) !== resolvedOwnerEmail) {
        return jsonResponse({ error: "Please verify the email for this order before uploading payment proof" }, 403);
      }
    }

    // Required Change #2: at most one pending proof per order. The unique
    // index in 0019 is the real backstop; this check just gives a clean
    // error message instead of a raw constraint-violation.
    const { data: pendingProof } = await supabase
      .from("payment_proofs")
      .select("id")
      .eq("order_id", order_id)
      .eq("status", "pending")
      .maybeSingle();
    if (pendingProof) {
      return jsonResponse({ error: "Your previous screenshot is still being reviewed" }, 409);
    }

    // Configurable max-attempts cap.
    const { data: settings } = await supabase
      .from("store_settings")
      .select("qr_max_payment_attempts, upi_id")
      .limit(1)
      .single();
    const maxAttempts = settings?.qr_max_payment_attempts ?? 5;
    const { count: attemptCount } = await supabase
      .from("payment_proofs")
      .select("id", { count: "exact", head: true })
      .eq("order_id", order_id);
    if ((attemptCount ?? 0) >= maxAttempts) {
      return jsonResponse({
        error: `You've reached the maximum number of payment attempts (${maxAttempts}) for this order. Please contact support.`,
      }, 400);
    }

    const ext = (mime_type.split("/")[1] || "bin").replace("jpeg", "jpg");
    const safeName = file_name ? file_name.replace(/[^a-z0-9._-]/gi, "-").slice(-80) : `proof.${ext}`;
    const path = `${order_id}/${Date.now()}-${safeName}`;

    const { error: bucketError } = await supabase.storage.getBucket("payment-proofs");
    if (bucketError && /not found/i.test(bucketError.message)) {
      const { error: createBucketError } = await supabase.storage.createBucket("payment-proofs", { public: false });
      if (createBucketError) throw createBucketError;
    } else if (bucketError) {
      throw bucketError;
    }

    const { error: uploadError } = await supabase.storage
      .from("payment-proofs")
      .upload(path, fileBytes, { contentType: mime_type, upsert: false });
    if (uploadError) throw uploadError;

    const { data: proof, error: insertError } = await supabase
      .from("payment_proofs")
      .insert({
        order_id,
        storage_path: path,
        amount_claimed: order.payment_method === "cod" ? 200 : amount_claimed ?? null,
        order_total: order.payment_method === "cod" ? 200 : order.total,
        upi_id_used: settings?.upi_id || null,
        currency: "INR",
        gateway: "qr",
      })
      .select()
      .single();
    if (insertError) throw insertError;

    await supabase.from("orders").update({ payment_status: "awaiting_verification" }).eq("id", order_id);

    await supabase.from("admin_notifications").insert({
      type: "payment_proof_submitted",
      title: "Payment proof submitted",
      body: `A customer uploaded a payment screenshot for order ${order_id}`,
      link: `/admin/orders/${order_id}`,
    });

    return jsonResponse({ proof });
  } catch (err) {
    console.error("submit-payment-proof failed", err);
    return jsonResponse({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
