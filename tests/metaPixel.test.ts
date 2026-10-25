import assert from "node:assert/strict";
import test from "node:test";
import type { Product } from "../src/data/types";
import {
  trackMetaAddToCart,
  trackMetaInitiateCheckout,
  trackMetaPageView,
  trackMetaPurchaseOnce,
  trackMetaViewContent,
} from "../src/lib/metaPixel";

class MemoryStorage {
  private readonly values = new Map<string, string>();

  get length() {
    return this.values.size;
  }

  clear() {
    this.values.clear();
  }

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  key(index: number) {
    return Array.from(this.values.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

const events: Array<{ name: string; params?: Record<string, unknown> }> = [];
const localStorage = new MemoryStorage();
const sessionStorage = new MemoryStorage();

Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    location: { href: "https://www.grailsofficial.in/", pathname: "/" },
    localStorage,
    sessionStorage,
    fbq: (...args: unknown[]) => {
      events.push({ name: String(args[1]), params: args[2] as Record<string, unknown> | undefined });
    },
  },
});

function makeProduct(): Product {
  return {
    id: "catalog-product-123",
    name: "Test Sneaker",
    slug: "test-sneaker",
    sku: "TEST-123",
    barcode: "",
    categoryId: "sneakers",
    brand: "Test Brand",
    description: "",
    highlights: [],
    specifications: {},
    shippingInfo: "",
    returnPolicy: "",
    price: 2500,
    originalPrice: 3000,
    images: [],
    availableSizes: [8],
    availableColors: [],
    material: "",
    weight: 300,
    status: "published",
    featured: false,
    trending: false,
    bestSeller: false,
    newArrival: false,
    stock: 10,
    lowStockThreshold: 2,
    seoTitle: "",
    seoDescription: "",
    seoKeywords: "",
    sortOrder: 0,
    numReviews: 0,
    avgRating: 0,
    totalSold: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

test("Meta Pixel events have accurate payloads and are safely de-duplicated", async () => {
  const product = makeProduct();

  trackMetaPageView("/");
  assert.equal(events.filter((event) => event.name === "PageView").length, 0);
  trackMetaPageView("/product/test-sneaker");
  trackMetaPageView("/product/test-sneaker");
  assert.equal(events.filter((event) => event.name === "PageView").length, 1);

  trackMetaViewContent(product, "INR");
  trackMetaViewContent(product, "INR");
  const viewContent = events.filter((event) => event.name === "ViewContent");
  assert.equal(viewContent.length, 1);
  assert.deepEqual(viewContent[0].params?.content_ids, [product.id]);
  assert.equal(viewContent[0].params?.content_type, "product");
  assert.equal(viewContent[0].params?.value, 2500);
  assert.equal(viewContent[0].params?.currency, "INR");

  trackMetaAddToCart(product, 2, "INR");
  const addToCart = events.find((event) => event.name === "AddToCart");
  assert.deepEqual(addToCart?.params?.contents, [{ id: product.id, quantity: 2, item_price: 2500 }]);
  assert.equal(addToCart?.params?.value, 5000);

  const checkoutItems = [{ product, quantity: 2 }];
  trackMetaInitiateCheckout(checkoutItems, 5100, "INR");
  trackMetaInitiateCheckout(checkoutItems, 5100, "INR");
  let checkouts = events.filter((event) => event.name === "InitiateCheckout");
  assert.equal(checkouts.length, 1);
  assert.equal(checkouts[0].params?.num_items, 2);
  assert.equal(checkouts[0].params?.value, 5100);
  assert.equal(checkouts[0].params?.currency, "INR");

  const refreshedTracker = await import("../src/lib/metaPixel.ts?refresh");
  refreshedTracker.trackMetaInitiateCheckout(checkoutItems, 5100, "INR");
  assert.equal(events.filter((event) => event.name === "InitiateCheckout").length, 1);

  refreshedTracker.clearMetaInitiateCheckoutDeduplication();
  refreshedTracker.trackMetaInitiateCheckout(checkoutItems, 5100, "INR");
  checkouts = events.filter((event) => event.name === "InitiateCheckout");
  assert.equal(checkouts.length, 2);

  const purchase = {
    id: "order-123",
    orderNumber: "GO-123",
    total: 5100,
    currency: "INR",
    paymentMethod: "qr",
    paymentStatus: "paid",
    status: "confirmed",
  };
  trackMetaPurchaseOnce({ ...purchase, paymentStatus: "pending" });
  trackMetaPurchaseOnce({ ...purchase, paymentStatus: "failed" });
  trackMetaPurchaseOnce({ ...purchase, paymentMethod: "cod" });
  trackMetaPurchaseOnce({ ...purchase, status: "cancelled" });
  trackMetaPurchaseOnce({ ...purchase, status: "return_requested" });
  trackMetaPurchaseOnce({ ...purchase, status: "returned" });
  trackMetaPurchaseOnce({ ...purchase, status: "refunded" });
  assert.equal(events.filter((event) => event.name === "Purchase").length, 0);

  trackMetaPurchaseOnce(purchase);
  trackMetaPurchaseOnce(purchase);
  const purchases = events.filter((event) => event.name === "Purchase");
  assert.equal(purchases.length, 1);
  assert.equal(purchases[0].params?.order_id, "GO-123");
  assert.equal(purchases[0].params?.value, 5100);
  assert.equal(purchases[0].params?.currency, "INR");
  assert.equal(localStorage.getItem("grails_meta_purchase_order-123"), "1");
});

test("Meta Pixel failures do not throw into storefront actions", () => {
  const originalFbq = window.fbq;
  const originalWarn = console.warn;
  window.fbq = () => {
    throw new Error("simulated Pixel failure");
  };
  console.warn = () => undefined;

  try {
    assert.doesNotThrow(() => trackMetaAddToCart(makeProduct(), 1, "INR"));
  } finally {
    window.fbq = originalFbq;
    console.warn = originalWarn;
  }
});
