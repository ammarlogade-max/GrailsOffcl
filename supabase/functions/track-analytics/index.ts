import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

function jsonResponse(data: unknown, status = 200, origin = "") {
  const headers = {
    ...corsHeaders,
    ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Credentials": "true",
    "Content-Type": "application/json",
  };

  return new Response(JSON.stringify(data), {
    status,
    headers,
  });
}

function cleanText(value: unknown, maxLength: number) {
  if (typeof value !== "string") return null;
  const cleaned = Array.from(value)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join("")
    .trim()
    .slice(0, maxLength);
  return cleaned || null;
}

function cleanUuid(value: unknown) {
  const cleaned = cleanText(value, 40);
  if (!cleaned) return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cleaned)
    ? cleaned
    : null;
}

function getClientIp(req: Request) {
  const candidates = [
    req.headers.get("cf-connecting-ip"),
    req.headers.get("x-real-ip"),
    req.headers.get("x-forwarded-for")?.split(",")[0],
  ];
  return candidates.map((ip) => cleanText(ip, 80)).find(Boolean) ?? "";
}

async function sha256Hex(value: string) {
  if (!value) return null;
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function sourceFromReferrer(referrer: string | null) {
  const value = (referrer || "").toLowerCase();
  if (!value) return "Direct";
  if (value.includes("google")) return "Google";
  if (value.includes("instagram")) return "Instagram";
  if (value.includes("facebook") || value.includes("fb.")) return "Facebook";
  if (value.includes("whatsapp") || value.includes("wa.me")) return "WhatsApp";
  return "Other";
}

function deviceTypeFrom(value: unknown) {
  const cleaned = cleanText(value, 20);
  if (cleaned === "Mobile" || cleaned === "Desktop" || cleaned === "Tablet") return cleaned;
  return "Desktop";
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        ...corsHeaders,
        ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
        "Access-Control-Allow-Credentials": "true",
      },
    });
  }
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("PUBLIC_SUPABASE_URL") ?? Deno.env.get("MY_SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY") ?? Deno.env.get("MY_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Analytics service is not configured." }, 500);
  }

  try {
    const body = await req.json();
    const visitorId = cleanText(body.visitorId, 80);
    const pageUrl = cleanText(body.pageUrl, 500);

    if (!visitorId || !pageUrl) {
      return jsonResponse({ error: "Missing visitorId or pageUrl" }, 400);
    }

    const ipHash = await sha256Hex(`${Deno.env.get("ANALYTICS_IP_HASH_SALT") ?? serviceRoleKey}:${getClientIp(req)}`);
    const country = cleanText(req.headers.get("cf-ipcountry") ?? req.headers.get("x-vercel-ip-country"), 80);
    const city = cleanText(req.headers.get("x-vercel-ip-city"), 120);
    const source = cleanText(body.source, 40) ?? sourceFromReferrer(cleanText(body.referrer, 500));

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await supabase.rpc("record_analytics_event", {
      p_visitor_id: visitorId,
      p_ip_hash: ipHash,
      p_user_agent: cleanText(req.headers.get("user-agent"), 500),
      p_page_url: pageUrl,
      p_product_id: cleanUuid(body.productId),
      p_collection_id: cleanUuid(body.collectionId),
      p_source: source,
      p_utm_source: cleanText(body.utmSource, 120),
      p_utm_medium: cleanText(body.utmMedium, 120),
      p_utm_campaign: cleanText(body.utmCampaign, 120),
      p_device_type: deviceTypeFrom(body.deviceType),
      p_country: country,
      p_city: city,
    });

    if (error) {
      console.error("record_analytics_event failed", error);
      return jsonResponse({ error: "Failed to record analytics event" }, 500);
    }

    return jsonResponse(data ?? { ok: true });
  } catch (error) {
    console.error("track-analytics failed", error);
    return jsonResponse({ error: error instanceof Error ? error.message : "Unknown analytics error" }, 500);
  }
});
