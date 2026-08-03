// Supabase Edge Function: send-order-otp
// Sends a one-time email code for order confirmation. The code is sent via
// Supabase Auth; this function only validates that the request belongs to the
// order owner and that the order is still eligible for verification.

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
    const { order_id, email } = await req.json();
    if (!order_id) return jsonResponse({ error: "order_id is required" }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("PUBLIC_SUPABASE_URL") ?? Deno.env.get("MY_SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("PUBLIC_ANON_KEY") ?? Deno.env.get("MY_ANON_KEY")!;
    const supabase = createClient(supabaseUrl, anonKey);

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

    const { data: rateOk } = await supabase.rpc("check_rate_limit", {
      p_bucket_key: `order-otp:${order_id}:${targetEmail}`,
      p_max_attempts: 5,
      p_window_seconds: 600,
    });
    if (rateOk === false) {
      return jsonResponse({ error: "Too many attempts. Please wait a few minutes and try again." }, 429);
    }

    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: targetEmail,
      options: { shouldCreateUser: true },
    });
    if (otpError) throw otpError;

    return jsonResponse({ ok: true, email: targetEmail });
  } catch (err) {
    console.error("send-order-otp failed", err);
    return jsonResponse({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
