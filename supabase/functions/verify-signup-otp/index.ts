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
    const { email, token, fullName, phone } = await req.json();
    if (!email || !token || !fullName || !phone) {
      return jsonResponse({ error: "Missing required fields: email, token, fullName, phone" }, 400);
    }

    const normalizedEmail = normalizeEmail(email);
    const supabaseUrl =
      Deno.env.get("SUPABASE_URL") ??
      Deno.env.get("PUBLIC_SUPABASE_URL") ??
      Deno.env.get("MY_SUPABASE_URL");
    const anonKey =
      Deno.env.get("SUPABASE_ANON_KEY") ??
      Deno.env.get("PUBLIC_ANON_KEY") ??
      Deno.env.get("MY_ANON_KEY");

    if (!supabaseUrl || !anonKey) {
      return jsonResponse({ error: "Supabase URL or anon key is not configured in Edge Function secrets." }, 500);
    }

    const supabase = createClient(supabaseUrl, anonKey);

    const { data, error } = await supabase.auth.verifyOtp({
      email: normalizedEmail,
      token,
      type: "signup",
    });

    if (error) {
      console.error("verify-signup-otp verifyOtp failed", error);
      return jsonResponse({ error: error.message || "OTP verification failed" }, 400);
    }

    if (!data?.session) {
      return jsonResponse({ error: "OTP verification succeeded but no session was returned" }, 500);
    }

    return jsonResponse({ ok: true, session: data.session, user: data.user ?? null });
  } catch (err) {
    console.error("verify-signup-otp failed", err);
    return jsonResponse({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
