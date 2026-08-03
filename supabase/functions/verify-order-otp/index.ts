// Supabase Edge Function: verify-order-otp
// Verifies a one-time email code for order confirmation and records the
// successful verification in public.order_contact_verifications.

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { getClientIp, isBlocked } from "../_shared/ipGuard.ts";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const ip = getClientIp(req);
  if (await isBlocked(ip, "api")) {
    return jsonResponse({ error: "Request blocked" }, 403);
  }

  try {
    const { order_id, email, token } = await req.json();
    if (!order_id || !token) return jsonResponse({ error: "order_id and token are required" }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("PUBLIC_SUPABASE_URL") ?? Deno.env.get("MY_SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("PUBLIC_ANON_KEY") ?? Deno.env.get("MY_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY") ?? Deno.env.get("MY_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, anonKey);
    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, customer_id, guest_email, payment_method, payment_status, status")
      .eq("id", order_id)
      .single();

    if (orderError || !order) return jsonResponse({ error: "Order not found" }, 404);
    if (!['qr', 'cod'].includes(order.payment_method)) {
      return jsonResponse({ error: "This order does not require email verification" }, 400);
    }
    if (order.status === "cancelled" || order.payment_status === "paid") {
      return jsonResponse({ error: "This order can no longer be verified" }, 400);
    }

    const authHeader = req.headers.get("Authorization");
    let targetEmail = "";

    if (order.customer_id) {
      if (!authHeader) return jsonResponse({ error: "Please sign in to verify this order" }, 401);
      const caller = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData } = await caller.auth.getUser();
      if (userData?.user?.id !== order.customer_id) {
        return jsonResponse({ error: "This order does not belong to your account" }, 403);
      }
      targetEmail = normalizeEmail(userData.user.email || "");
    } else {
      if (!email?.trim()) return jsonResponse({ error: "Email is required for guest checkout" }, 400);
      if (!order.guest_email || normalizeEmail(order.guest_email) !== normalizeEmail(email)) {
        return jsonResponse({ error: "This email does not match the order" }, 403);
      }
      targetEmail = normalizeEmail(email);
    }

    if (!targetEmail) return jsonResponse({ error: "Could not determine the verification email" }, 400);

    const { data: verifyData, error: verifyError } = await supabase.auth.verifyOtp({
      email: targetEmail,
      token,
      type: "email",
    });
    if (verifyError) throw verifyError;
    if (!verifyData?.user && !verifyData?.session) {
      return jsonResponse({ error: "OTP verification failed" }, 400);
    }

    const { error: upsertError } = await admin.from("order_contact_verifications").upsert({
      order_id,
      contact_email: targetEmail,
      verified_at: new Date().toISOString(),
    });
    if (upsertError) throw upsertError;

    return jsonResponse({ ok: true, email: targetEmail, verified: true });
  } catch (err) {
    console.error("verify-order-otp failed", err);
    return jsonResponse({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
