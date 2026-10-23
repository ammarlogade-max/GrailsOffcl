import type { Product } from "../data/types";

type MetaEventName = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";

type MetaContentItem = {
  id: string;
  quantity: number;
  item_price?: number;
};

type MetaEventParams = {
  content_ids?: string[];
  content_name?: string;
  content_type?: "product" | "product_group";
  contents?: MetaContentItem[];
  currency?: string;
  event_source_url?: string;
  num_items?: number;
  order_id?: string;
  value?: number;
};

type CheckoutItem = {
  product: Product;
  quantity: number;
};

type FbqFunction = NonNullable<Window["fbq"]>;

declare global {
  interface Window {
    fbq?: {
      (...args: unknown[]): void;
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    _fbq?: Window["fbq"];
  }
}

const META_PIXEL_ID = String(import.meta.env.VITE_META_PIXEL_ID || import.meta.env.VITE_META_DATASET_ID || "").trim();
const PURCHASE_STORAGE_PREFIX = "grails_meta_purchase_";
const DEFAULT_CURRENCY = "INR";
const recentEventKeys = new Map<string, number>();
let initializedPixelId = "";
let lastPageViewKey = "";

function cleanCurrency(currency?: string) {
  return (currency || DEFAULT_CURRENCY).trim().toUpperCase() || DEFAULT_CURRENCY;
}

function eventSourceUrl() {
  if (typeof window === "undefined") return undefined;
  return window.location.href;
}

function shouldTrack() {
  return Boolean(META_PIXEL_ID) && typeof window !== "undefined" && typeof document !== "undefined";
}

function suppressDuplicate(key: string, windowMs = 1500) {
  const now = Date.now();
  const previous = recentEventKeys.get(key);
  if (previous && now - previous < windowMs) return true;
  recentEventKeys.set(key, now);
  return false;
}

function initMetaPixel() {
  if (!shouldTrack() || initializedPixelId === META_PIXEL_ID) return Boolean(META_PIXEL_ID);

  const existingFbq = window.fbq;
  if (!existingFbq) {
    const fbq = function fbqShim(...args: unknown[]) {
      if (fbq.callMethod) {
        fbq.callMethod(...args);
      } else {
        fbq.queue?.push(args);
      }
    } as FbqFunction;

    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq = fbq;
  }

  if (!document.querySelector('script[data-meta-pixel="true"]')) {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    script.dataset.metaPixel = "true";
    const firstScript = document.getElementsByTagName("script")[0];
    firstScript?.parentNode?.insertBefore(script, firstScript);
  }

  window.fbq?.("init", META_PIXEL_ID);
  initializedPixelId = META_PIXEL_ID;
  return true;
}

function trackMetaEvent(eventName: MetaEventName, params?: MetaEventParams) {
  if (!initMetaPixel()) return;
  const payload = {
    ...params,
    event_source_url: params?.event_source_url || eventSourceUrl(),
  };
  window.fbq?.("track", eventName, payload);
}

function productValue(product: Product, quantity: number) {
  return Number((Number(product.price || 0) * Math.max(1, quantity)).toFixed(2));
}

function productParams(product: Product, quantity = 1, currency?: string): MetaEventParams {
  const safeQuantity = Math.max(1, quantity);
  return {
    content_ids: [product.id],
    content_name: product.name,
    content_type: "product",
    contents: [{ id: product.id, quantity: safeQuantity, item_price: Number(product.price || 0) }],
    currency: cleanCurrency(currency),
    value: productValue(product, safeQuantity),
  };
}

export function trackMetaPageView(pageKey: string) {
  if (!pageKey || lastPageViewKey === pageKey) return;
  lastPageViewKey = pageKey;
  trackMetaEvent("PageView");
}

export function trackMetaViewContent(product: Product, currency?: string) {
  const key = `ViewContent:${product.id}:${eventSourceUrl()}`;
  if (suppressDuplicate(key)) return;
  trackMetaEvent("ViewContent", productParams(product, 1, currency));
}

export function trackMetaAddToCart(product: Product, quantity: number, currency?: string) {
  trackMetaEvent("AddToCart", productParams(product, quantity, currency));
}

export function trackMetaInitiateCheckout(items: CheckoutItem[], value: number, currency?: string) {
  if (items.length === 0) return;
  const key = `InitiateCheckout:${items.map((item) => `${item.product.id}:${item.quantity}`).join("|")}:${value}`;
  if (suppressDuplicate(key, 3000)) return;
  trackMetaEvent("InitiateCheckout", {
    content_ids: items.map((item) => item.product.id),
    content_type: "product",
    contents: items.map((item) => ({
      id: item.product.id,
      quantity: Math.max(1, item.quantity),
      item_price: Number(item.product.price || 0),
    })),
    currency: cleanCurrency(currency),
    num_items: items.reduce((sum, item) => sum + Math.max(1, item.quantity), 0),
    value: Number(Number(value || 0).toFixed(2)),
  });
}

function getPurchaseStorageKey(orderId: string) {
  return `${PURCHASE_STORAGE_PREFIX}${orderId}`;
}

function hasTrackedPurchase(orderId: string) {
  try {
    return window.localStorage.getItem(getPurchaseStorageKey(orderId)) === "1";
  } catch {
    return false;
  }
}

function markPurchaseTracked(orderId: string) {
  try {
    window.localStorage.setItem(getPurchaseStorageKey(orderId), "1");
  } catch {
    // Meta tracking should never block the order confirmation UI.
  }
}

export function trackMetaPurchaseOnce(order: { id: string; orderNumber?: string; total: number; currency?: string }) {
  if (!order.id || hasTrackedPurchase(order.id)) return;
  trackMetaEvent("Purchase", {
    currency: cleanCurrency(order.currency),
    order_id: order.orderNumber || order.id,
    value: Number(Number(order.total || 0).toFixed(2)),
  });
  markPurchaseTracked(order.id);
}
