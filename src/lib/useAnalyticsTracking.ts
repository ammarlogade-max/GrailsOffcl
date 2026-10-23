import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useCatalogStore } from "../store/catalogStore";
import { trackMetaPageView } from "./metaPixel";

const VISITOR_KEY = "grails_visitor_id";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

function getCookie(name: string) {
  if (typeof document === "undefined") return "";
  return document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1) ?? "";
}

function setVisitorCookie(visitorId: string) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${VISITOR_KEY}=${encodeURIComponent(visitorId)}; Max-Age=${COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
}

function createVisitorId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes).map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

function getVisitorId() {
  let stored = "";
  try {
    stored = window.localStorage.getItem(VISITOR_KEY) || "";
  } catch {
    stored = "";
  }
  stored = stored || decodeURIComponent(getCookie(VISITOR_KEY));
  if (stored) {
    try {
      window.localStorage.setItem(VISITOR_KEY, stored);
    } catch {}
    setVisitorCookie(stored);
    return stored;
  }

  const visitorId = createVisitorId();
  try {
    window.localStorage.setItem(VISITOR_KEY, visitorId);
  } catch {}
  setVisitorCookie(visitorId);
  return visitorId;
}

function detectDeviceType() {
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua))) return "Tablet";
  if (/mobi|iphone|ipod|android|blackberry|phone/.test(ua)) return "Mobile";
  return "Desktop";
}

function sourceFromReferrer(referrer: string) {
  const value = referrer.toLowerCase();
  if (!value) return "Direct";
  if (value.includes("google")) return "Google";
  if (value.includes("instagram")) return "Instagram";
  if (value.includes("facebook") || value.includes("fb.")) return "Facebook";
  if (value.includes("whatsapp") || value.includes("wa.me")) return "WhatsApp";
  return "Other";
}

function sourceFromUtm(utmSource: string | null) {
  const value = (utmSource || "").toLowerCase();
  if (!value) return "";
  if (value.includes("google")) return "Google";
  if (value.includes("instagram") || value === "ig") return "Instagram";
  if (value.includes("facebook") || value === "fb") return "Facebook";
  if (value.includes("whatsapp") || value === "wa") return "WhatsApp";
  return "Other";
}

function sendAnalytics(payload: Record<string, string | null>) {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  if (!supabaseUrl) return;

  const url = `${supabaseUrl.replace(/\/$/, "")}/functions/v1/track-analytics`;
  const body = JSON.stringify(payload);

  if (navigator.sendBeacon) {
    const blob = new Blob([body], { type: "text/plain" });
    if (navigator.sendBeacon(url, blob)) return;
  }

  void fetch(url, {
    method: "POST",
    mode: "cors",
    credentials: "omit",
    headers: { "Content-Type": "text/plain" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}

export function useAnalyticsTracking() {
  const location = useLocation();
  const products = useCatalogStore((state) => state.products);
  const collections = useCatalogStore((state) => state.collections);
  const productSlug = location.pathname.match(/^\/product\/([^/?#]+)/)?.[1];
  const collectionSlug = location.pathname.match(/^\/collections\/([^/?#]+)/)?.[1];
  const productId = useMemo(
    () => (productSlug ? products.find((item) => item.slug === decodeURIComponent(productSlug))?.id ?? null : null),
    [productSlug, products],
  );
  const collectionId = useMemo(
    () => (collectionSlug ? collections.find((item) => item.slug === decodeURIComponent(collectionSlug))?.id ?? null : null),
    [collectionSlug, collections],
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const utmSource = params.get("utm_source");
    const pageUrl = `${location.pathname}${location.search}`;

    sendAnalytics({
      visitorId: getVisitorId(),
      pageUrl,
      productId,
      collectionId,
      referrer: document.referrer || "",
      source: sourceFromUtm(utmSource) || sourceFromReferrer(document.referrer),
      utmSource,
      utmMedium: params.get("utm_medium"),
      utmCampaign: params.get("utm_campaign"),
      deviceType: detectDeviceType(),
    });
    trackMetaPageView(pageUrl);
  }, [collectionId, location.pathname, location.search, productId]);
}
