// Supabase Edge Function: send-signup-otp
// Sends OTP for user registration. Stores OTP temporarily in auth.users metadata.
// Client calls this to start registration, then verify-signup-otp to confirm.

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { getClientIp, isBlocked } from "../_shared/ipGuard.ts";

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function randomPassword(): string {
  const lower = "abcdefghijklmnopqrstuvwxyz";
  const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const digits = "0123456789";
  const symbols = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";
  const all = lower + upper + digits + symbols;

  const passwordChars = [
    lower[Math.floor(Math.random() * lower.length)],
    upper[Math.floor(Math.random() * upper.length)],
    digits[Math.floor(Math.random() * digits.length)],
    symbols[Math.floor(Math.random() * symbols.length)],
    ...Array.from({ length: 20 }, () => all[Math.floor(Math.random() * all.length)]),
  ];

  return passwordChars.sort(() => Math.random() - 0.5).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabaseUrl =
    Deno.env.get("SUPABASE_URL") ??
    Deno.env.get("PUBLIC_SUPABASE_URL") ??
    Deno.env.get("MY_SUPABASE_URL");
  const serviceRoleKey =
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    Deno.env.get("SERVICE_ROLE_KEY") ??
    Deno.env.get("MY_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { error: "Supabase URL or service role key is not configured in Edge Function secrets." },
      500
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    const { email, fullName, phone } = await req.json();

    if (!email || !fullName || !phone) {
      return jsonResponse(
        { error: "Missing required fields: email, fullName, phone" },
        400
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    const { data: otpData, error: otpError } = await supabase.auth.signInWithOtp({
      email: normalizedEmail,
      options: {
        shouldCreateUser: true,
        data: {
          full_name: fullName,
          phone,
        },
      },
    });

    if (otpError) {
      console.error("signInWithOtp failed", otpError);
      const message = otpError.message || "Failed to send signup OTP";
      if (message.toLowerCase().includes("already registered") || message.toLowerCase().includes("user already exists")) {
        return jsonResponse({ error: "Email already registered. Please log in instead." }, 400);
      }
      return jsonResponse(
        {
          error: message,
          status: otpError.status ?? null,
          details: otpError.details ?? null,
          hint: otpError.hint ?? null,
          raw: otpError.raw ?? null,
        },
        500
      );
    }

    if (!otpData) {
      console.error("signInWithOtp returned no data", { normalizedEmail, otpData });
      return jsonResponse({ error: "Failed to send signup OTP" }, 500);
    }

    return jsonResponse({ ok: true, email: normalizedEmail });
  } catch (err) {
    console.error("send-signup-otp failed", err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unknown error" },
      500
    );
  }
});
