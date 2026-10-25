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
  num_items?: number;
  order_id?: string;
  value?: number;
};

type CheckoutItem = {
  product: Product;
  quantity: number;
};

type PurchaseOrder = {
  id: string;
  orderNumber?: string;
  total: number;
  currency?: string;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
};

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

const PURCHASE_STORAGE_PREFIX = "grails_meta_purchase_";
const CHECKOUT_STORAGE_PREFIX = "grails_meta_checkout_";
const CHECKOUT_DEDUPLICATION_MS = 30 * 60 * 1000;
const DEFAULT_CURRENCY = "INR";
const recentEventKeys = new Map<string, number>();
let lastPageViewKey = "";
let hasObservedInitialPageView = false;
const trackedPurchasesInMemory = new Set<string>();

function cleanCurrency(currency?: string) {
  return (currency || DEFAULT_CURRENCY).trim().toUpperCase() || DEFAULT_CURRENCY;
}

function suppressDuplicate(key: string, windowMs = 1500) {
  const now = Date.now();
  const previous = recentEventKeys.get(key);
  if (previous && now - previous < windowMs) return true;
  recentEventKeys.set(key, now);
  return false;
}

function trackMetaEvent(eventName: MetaEventName, params?: MetaEventParams) {
  if (typeof window === "undefined" || !window.fbq) return false;
  try {
    if (params) window.fbq("track", eventName, params);
    else window.fbq("track", eventName);
    return true;
  } catch (error) {
    console.warn(`Meta Pixel ${eventName} event failed`, error);
    return false;
  }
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
  if (!hasObservedInitialPageView) {
    hasObservedInitialPageView = true;
    return;
  }
  trackMetaEvent("PageView");
}

export function trackMetaViewContent(product: Product, currency?: string) {
  const key = `ViewContent:${product.id}`;
  if (suppressDuplicate(key)) return;
  trackMetaEvent("ViewContent", productParams(product, 1, currency));
}

export function trackMetaAddToCart(product: Product, quantity: number, currency?: string) {
  trackMetaEvent("AddToCart", productParams(product, quantity, currency));
}

export function trackMetaInitiateCheckout(items: CheckoutItem[], value: number, currency?: string) {
  if (items.length === 0) return;
  const normalizedCurrency = cleanCurrency(currency);
  const itemKey = items.map((item) => `${item.product.id}:${item.quantity}`).join("|");
  const deduplicationKey = `${CHECKOUT_STORAGE_PREFIX}${encodeURIComponent(`${itemKey}:${value}:${normalizedCurrency}`)}`;
  const memoryKey = `InitiateCheckout:${deduplicationKey}`;
  if (suppressDuplicate(memoryKey, CHECKOUT_DEDUPLICATION_MS)) return;
  const now = Date.now();
  try {
    const previous = Number(window.sessionStorage.getItem(deduplicationKey));
    if (previous && now >= previous && now - previous < CHECKOUT_DEDUPLICATION_MS) return;
  } catch {
    // The in-memory guard still covers duplicate effects when storage is unavailable.
  }

  const tracked = trackMetaEvent("InitiateCheckout", {
    content_ids: items.map((item) => item.product.id),
    content_type: "product",
    contents: items.map((item) => ({
      id: item.product.id,
      quantity: Math.max(1, item.quantity),
      item_price: Number(item.product.price || 0),
    })),
    currency: normalizedCurrency,
    num_items: items.reduce((sum, item) => sum + Math.max(1, item.quantity), 0),
    value: Number(Number(value || 0).toFixed(2)),
  });
  if (!tracked) return;
  try {
    window.sessionStorage.setItem(deduplicationKey, String(now));
  } catch {
    // The in-memory guard still suppresses duplicate effects when storage is unavailable.
  }
}

function getPurchaseStorageKey(orderId: string) {
  return `${PURCHASE_STORAGE_PREFIX}${orderId}`;
}

function hasTrackedPurchase(orderId: string) {
  if (trackedPurchasesInMemory.has(orderId)) return true;
  try {
    return window.localStorage.getItem(getPurchaseStorageKey(orderId)) === "1";
  } catch {
    return false;
  }
}

function markPurchaseTracked(orderId: string) {
  trackedPurchasesInMemory.add(orderId);
  try {
    window.localStorage.setItem(getPurchaseStorageKey(orderId), "1");
  } catch {
    // Meta tracking should never block the order confirmation UI.
  }
}

export function clearMetaInitiateCheckoutDeduplication() {
  if (typeof window === "undefined") return;
  try {
    const keys = Array.from({ length: window.sessionStorage.length }, (_, index) => window.sessionStorage.key(index))
      .filter((key): key is string => key?.startsWith(CHECKOUT_STORAGE_PREFIX) ?? false);
    keys.forEach((key) => window.sessionStorage.removeItem(key));
  } catch {
    // Continue with the in-memory cleanup below if browser storage is unavailable.
  }
  for (const key of recentEventKeys.keys()) {
    if (key.startsWith(`InitiateCheckout:${CHECKOUT_STORAGE_PREFIX}`)) recentEventKeys.delete(key);
  }
}

export function trackMetaPurchaseOnce(order: PurchaseOrder) {
  if (
    !order.id ||
    !["qr", "upi", "online"].includes(order.paymentMethod) ||
    order.paymentStatus !== "paid" ||
    ["cancelled", "return_requested", "returned", "refunded"].includes(order.status) ||
    hasTrackedPurchase(order.id)
  ) return;

  const tracked = trackMetaEvent("Purchase", {
    currency: cleanCurrency(order.currency),
    order_id: order.orderNumber || order.id,
    value: Number(Number(order.total || 0).toFixed(2)),
  });
  if (tracked) markPurchaseTracked(order.id);
}
