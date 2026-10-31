import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Heart, Truck, RotateCcw, ShieldCheck, ChevronRight, Minus, Plus, Star, Tag, TicketCheck } from "lucide-react";
import { useCatalogStore } from "../../store/catalogStore";
import { useReviewsStore } from "../../store/reviewsStore";
import { useAuthStore } from "../../store/authStore";
import { useOrdersStore } from "../../store/ordersStore";
import { useCartStore } from "../../store/cartStore";
import { useWishlistStore } from "../../store/wishlistStore";
import { useToastStore } from "../../store/toastStore";
import ProductImage from "../../components/customer/ProductImage";
import Rating from "../../components/ui/Rating";
import AdvancePaymentNotice from "../../components/ui/AdvancePaymentNotice";
import ProductGrid from "../../components/customer/ProductGrid";
import ProductShareButton from "../../components/customer/ProductShareButton";
import { formatDate, formatINR } from "../../lib/format";
import { useSEO, SITE_URL } from "../../lib/useSEO";
import { createWhatsAppUrl } from "../../lib/whatsapp";
import { getVisibleProducts } from "../../lib/catalogVisibility";
import { useCMSStore } from "../../store/cmsStore";
import { getStoredSpinRewardId } from "../../lib/spinRewards";
import { trackMetaAddToCart, trackMetaViewContent } from "../../lib/metaPixel";
import { useLegacyUrlRedirect } from "../../lib/useLegacyUrlRedirect";
import type { Product } from "../../data/types";

function cleanDescriptionText(description: string) {
  return description
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<p>/gi, "")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<ul>|<ol>/gi, "\n")
    .replace(/<\/ul>|<\/ol>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function productMetaDescription(product: Product, categoryName?: string) {
  const cleanDescription = cleanDescriptionText(product.description);
  if (product.seoDescription) return product.seoDescription;
  if (cleanDescription) return cleanDescription.slice(0, 160);

  const categoryText = categoryName ? ` in ${categoryName}` : "";
  return `Buy ${product.name} by ${product.brand}${categoryText} at Grail's Official. Premium quality sneakers with secure packaging and Cash on Delivery across India.`;
}

export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { products, categories, loaded } = useCatalogStore();
  const settings = useCMSStore((s) => s.settings);
  const visibleProducts = getVisibleProducts(products);
  const product = visibleProducts.find((p) => p.slug === slug);
  useLegacyUrlRedirect(loaded && Boolean(slug) && !product);
  const productId = product?.id;
  const allReviews = useReviewsStore((s) => s.reviews);
  const fetchForProduct = useReviewsStore((s) => s.fetchForProduct);
  const subscribeReviewsRealtime = useReviewsStore((s) => s.subscribeRealtime);
  const addReview = useReviewsStore((s) => s.addReview);
  const user = useAuthStore((s) => s.user);
  const { orders: myOrders, fetchOrders: fetchMyOrders } = useOrdersStore();
  const reviews = allReviews.filter((r) => r.productId === product?.id && r.status === "approved");
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: "", body: "" });
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (productId) fetchForProduct(productId);
  }, [productId, fetchForProduct]);

  useEffect(() => {
    if (product) trackMetaViewContent(product, settings.currencyCode);
  }, [product, settings.currencyCode]);

  useEffect(() => {
    if (!productId) return;
    return subscribeReviewsRealtime(productId);
  }, [productId, subscribeReviewsRealtime]);

  useEffect(() => {
    if (user?.id) fetchMyOrders(user.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Real purchase/delivery check, mirroring the DB trigger that actually
  // enforces this on submit — not just a UI nicety, but it does let us show
  // a specific, honest reason instead of a generic error after the fact.
  const myReview = product ? allReviews.find((r) => r.productId === product.id && r.customerId === user?.id) : undefined;
  const myOrdersWithProduct = product ? myOrders.filter((o) => o.items.some((i) => i.productId === product.id)) : [];
  const hasDeliveredPurchase = myOrdersWithProduct.some((o) => o.status === "delivered");
  const hasAnyPurchase = myOrdersWithProduct.length > 0;

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!product || !user) return;
    setSubmittingReview(true);
    try {
      await addReview({
        id: `rev-${Date.now()}`,
        productId: product.id,
        customerId: user.id,
        customerName: user.fullName,
        rating: reviewForm.rating,
        title: reviewForm.title,
        body: reviewForm.body,
        status: "pending",
        pinned: false,
        helpfulCount: 0,
        createdAt: new Date().toISOString(),
      });
      showToast("Thanks! Your review is awaiting approval.", "success");
      setReviewForm({ rating: 5, title: "", body: "" });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to submit review", "error");
    } finally {
      setSubmittingReview(false);
    }
  }
  const addItem = useCartStore((s) => s.addItem);
  const setBuyNow = useCartStore((s) => s.setBuyNow);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const couponCode = useCartStore((s) => s.couponCode);
  const isWishlisted = useWishlistStore((s) => (product ? s.isWishlisted(product.id) : false));
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const showToast = useToastStore((s) => s.show);

  const [activeImg, setActiveImg] = useState(0);
  const [color, setColor] = useState(product?.availableColors[0]?.name || "");
  const [size, setSize] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [tab, setTab] = useState<"description" | "specs" | "reviews">("description");
  const [couponInput, setCouponInput] = useState("");
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [selectedSpinRewardId, setSelectedSpinRewardId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSpinRewardId(getStoredSpinRewardId());
  }, [slug]);

  const whatsappPhone = "918446088292";
  const currentProductUrl = product ? `${window.location.origin}/product/${product.slug}` : "";
  const whatsappUrl = product
    ? createWhatsAppUrl(
        whatsappPhone,
        `I want to buy\n\nProduct: ${product.name}\n\nLink: ${currentProductUrl}`,
      ) ?? "#"
    : "#";

  const related = useMemo(() => {
    if (!product) return [];
    return visibleProducts.filter((p) => p.categoryId === product.categoryId && p.id !== product.id).slice(0, 4);
  }, [visibleProducts, product]);

  const productCategory = product ? categories.find((c) => c.id === product.categoryId) : undefined;
  const description = product ? productMetaDescription(product, productCategory?.name) : undefined;
  const productImages = product?.images.filter(Boolean) ?? [];

  useSEO({
    title: product ? (product.seoTitle || product.name) : "Product Not Found",
    description,
    image: product?.images[0],
    path: product ? `/product/${product.slug}` : undefined,
    type: "product",
    index: !!product,
    jsonLd: product
      ? [
          {
            "@context": "https://schema.org",
            "@type": "Product",
            name: product.name,
            image: productImages,
            description,
            ...(product.sku ? { sku: product.sku } : {}),
            brand: { "@type": "Brand", name: product.brand },
            offers: {
              "@type": "Offer",
              url: `${SITE_URL}/product/${product.slug}`,
              priceCurrency: settings.currencyCode || "INR",
              price: product.price,
              availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
              itemCondition: "https://schema.org/NewCondition",
            },
            ...(product.numReviews > 0
              ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.avgRating, reviewCount: product.numReviews } }
              : {}),
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
              ...(productCategory
                ? [{ "@type": "ListItem", position: 2, name: productCategory.name, item: `${SITE_URL}/category/${productCategory.slug}` }]
                : []),
              { "@type": "ListItem", position: productCategory ? 3 : 2, name: product.name, item: `${SITE_URL}/product/${product.slug}` },
            ],
          },
        ]
      : undefined,
  });

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <p className="text-neutral-500">Product not found.</p>
        <Link to="/products" className="btn btn-primary mt-4 inline-flex">Back to Shop</Link>
      </div>
    );
  }

  const category = productCategory;
  const discount = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);

  function handleAddToCart(goToCheckout = false) {
    if (!size) {
      showToast("Please select a size", "error");
      return;
    }
    if (goToCheckout) {
      setBuyNow({ productId: product!.id, size, color, quantity: qty });
      navigate("/checkout");
      return;
    }
    addItem(product!, size, color, qty);
    trackMetaAddToCart(product!, qty, settings.currencyCode);
    showToast("Added to cart!", "success");
  }

  async function applyCouponToProduct() {
    if (!product || !couponInput.trim()) return;
    setApplyingCoupon(true);
    const result = await applyCoupon(couponInput.trim(), [{ productId: product.id, subtotal: product.price * qty }]);
    setApplyingCoupon(false);
    showToast(result.message, result.success ? "success" : "error");
    if (result.success) setCouponInput("");
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex items-center gap-1.5 text-xs text-neutral-500 mb-5 flex-wrap">
        <Link to="/">Home</Link>
        <ChevronRight size={12} />
        <Link to={category ? `/category/${category.slug}` : "/products"}>{category?.name || "Products"}</Link>
        <ChevronRight size={12} />
        <span className="text-neutral-800">{product.name}</span>
      </div>

      <div className="grid lg:grid-cols-2 gap-10">
        {/* Gallery */}
        <div>
          <div className="aspect-square bg-neutral-100 rounded-xl overflow-hidden border border-neutral-200">
            <ProductImage src={product.images[activeImg]} alt={product.name} eager />
          </div>
          <div className="flex gap-3 mt-3">
            {product.images.map((img, i) => (
              <button
                key={i}
                onClick={() => setActiveImg(i)}
                className={`w-20 h-20 rounded-lg overflow-hidden border-2 ${activeImg === i ? "border-[var(--color-primary)]" : "border-neutral-200"}`}
              >
                <ProductImage src={img} alt={`${product.name} view ${i + 1}`} />
              </button>
            ))}
          </div>
        </div>

        {/* Details */}
        <div>
          <div className="text-xs uppercase tracking-wide text-neutral-400 font-label">{product.brand}</div>
          <h1 className="font-display text-3xl sm:text-4xl mt-1 uppercase">{product.name}</h1>
          <div className="flex items-center gap-2 mt-2">
            <Rating value={product.avgRating} showValue count={product.numReviews} />
          </div>
          <div className="flex items-baseline gap-3 mt-4">
            <span className="text-3xl font-bold">{formatINR(product.price)}</span>
            {discount > 0 && (
              <>
                <span className="text-lg text-neutral-400 line-through">{formatINR(product.originalPrice)}</span>
                <span className="badge bg-rose-600 text-white">{discount}% OFF</span>
              </>
            )}
          </div>
          <ProductShareButton product={product} className="mt-4" />
          <p className="text-xs text-neutral-500 mt-1">Inclusive of all taxes</p>

          {/* Color */}
          <div className="mt-6">
            <h4 className="field-label">Color: <span className="text-neutral-800 normal-case font-medium">{color}</span></h4>
            <div className="flex gap-2.5">
              {product.availableColors.map((c) => (
                <button
                  key={c.name}
                  onClick={() => setColor(c.name)}
                  className={`w-9 h-9 rounded-full border-2 ${color === c.name ? "border-[var(--color-primary)]" : "border-neutral-200"}`}
                  style={{ background: c.hex }}
                  title={c.name}
                />
              ))}
            </div>
            <p className="text-xs text-neutral-400 mt-1.5">Photos show a representative colorway; actual shade may vary slightly.</p>
          </div>

          {/* Size */}
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <h4 className="field-label mb-0">Select Size (UK)</h4>
              <button className="text-xs text-[var(--color-primary)] font-medium">Size Guide</button>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 mt-2">
              {product.availableSizes.map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  className={`py-2 rounded-lg border text-sm font-medium ${
                    size === s
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                      : "border-neutral-200 hover:border-neutral-400"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity + Actions */}
          <div className="mt-6 flex items-center gap-3">
            <div className="flex items-center border border-neutral-200 rounded-lg">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="p-2.5"><Minus size={14} /></button>
              <span className="w-8 text-center text-sm">{qty}</span>
              <button onClick={() => setQty((q) => q + 1)} className="p-2.5"><Plus size={14} /></button>
            </div>
            <span className="text-sm text-neutral-500">{product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}</span>
          </div>

          <div className="flex flex-col gap-3 mt-4 lg:flex-row">
            <button onClick={() => handleAddToCart(false)} disabled={product.stock === 0} className="btn btn-dark flex-1">
              Add to Cart
            </button>
            <button onClick={() => handleAddToCart(true)} disabled={product.stock === 0} className="btn btn-primary flex-1">
              Buy Now
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn flex-1 inline-flex items-center justify-center gap-2 bg-[#25D366] text-white hover:bg-[#1ebe57] leading-none"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M20.5 3.5C18.26 1.26 15.2 0 11.88 0 5.35 0 0 5.34 0 11.88c0 2.09.55 4.13 1.6 5.92L0 24l6.36-1.64c1.74 1.01 3.71 1.53 5.72 1.53 6.53 0 11.87-5.34 11.87-11.87 0-3.21-1.26-6.22-3.65-8.34Zm-8.62 17.17c-1.73 0-3.43-.47-4.93-1.35l-.35-.2-3.77.97.98-3.68-.23-.38C2.02 13.41 1.5 12.01 1.5 10.5 1.5 6.16 5.5 2.83 9.99 2.83c2.65 0 5.14 1.03 7.01 2.9 1.86 1.87 2.89 4.36 2.89 7 0 4.49-3.35 8.49-7.42 8.73Zm4.31-6.62c-.14-.28-.52-.45-1.08-.79-.57-.35-1.51-.84-1.75-.94-.23-.11-.4-.17-.57.17-.17.35-.65.93-.8 1.12-.14.19-.29.21-.54.07-.25-.14-1.05-.39-2-1.24-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.24-.29.36-.44.12-.15.16-.25.25-.42.08-.17.04-.32-.02-.45-.07-.14-.57-1.37-.78-1.87-.2-.5-.42-.43-.57-.44-.15-.01-.33-.01-.51-.01-.18 0-.45.07-.69.32-.24.24-.91.88-.91 2.15 0 1.27.94 2.5 1.07 2.67.12.17 1.85 2.85 4.49 3.99 2.64 1.14 2.64.76 3.11.71.48-.05 1.56-.63 1.78-1.24.22-.61.22-1.13.15-1.24Z" fill="currentColor" />
              </svg>
              Order on WhatsApp
            </a>
            <button
              onClick={async () => { try { await toggleWishlist(product.id); showToast(isWishlisted ? "Removed from wishlist" : "Added to wishlist"); } catch { showToast("Failed to update wishlist", "error"); } }}
              className="btn btn-outline btn-icon"
              aria-label="Wishlist"
            >
              <Heart size={18} className={isWishlisted ? "fill-rose-500 text-rose-500" : ""} />
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50/60 p-4">
            {selectedSpinRewardId && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
                <TicketCheck size={16} />
                <span>Spin reward selected. It will apply once at checkout.</span>
              </div>
            )}
            {couponCode ? (
              <div className="flex items-center gap-2 text-sm text-green-700">
                <Tag size={16} />
                <span>Coupon {couponCode} is ready for checkout.</span>
              </div>
            ) : (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Apply coupon code"
                    className="input input-icon-left !py-2 text-sm"
                  />
                </div>
                <button onClick={applyCouponToProduct} disabled={applyingCoupon || !couponInput.trim()} className="btn btn-outline btn-sm">
                  {applyingCoupon ? "..." : "Apply"}
                </button>
              </div>
            )}
          </div>

          <AdvancePaymentNotice />

          <div className="grid grid-cols-3 gap-3 mt-6 text-xs text-neutral-600">
            <div className="flex flex-col items-center text-center gap-1.5 p-3 border border-neutral-200 rounded-lg">
              <Truck size={18} className="text-[var(--color-primary)]" /> {product.shippingInfo}
            </div>
            <div className="flex flex-col items-center text-center gap-1.5 p-3 border border-neutral-200 rounded-lg">
              <RotateCcw size={18} className="text-[var(--color-primary)]" /> {product.returnPolicy}
            </div>
            <div className="flex flex-col items-center text-center gap-1.5 p-3 border border-neutral-200 rounded-lg">
              <ShieldCheck size={18} className="text-[var(--color-primary)]" /> Quality checked
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-14">
        <div className="flex gap-6 border-b border-neutral-200">
          {(["description", "specs", "reviews"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`pb-3 font-label text-sm tracking-wide capitalize ${tab === t ? "border-b-2 border-[var(--color-primary)] text-neutral-900" : "text-neutral-400"}`}
            >
              {t === "specs" ? "Specifications" : t} {t === "reviews" && `(${reviews.length})`}
            </button>
          ))}
        </div>
        <div className="py-6">
          {tab === "description" && (
            <div>
              <p className="max-w-2xl whitespace-pre-line text-neutral-700 leading-relaxed">{cleanDescriptionText(product.description)}</p>
              <ul className="mt-4 space-y-1.5">
                {product.highlights.map((h) => (
                  <li key={h} className="text-sm text-neutral-600 flex gap-2">
                    <span className="text-[var(--color-primary)]">✓</span> {h}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {tab === "specs" && (
            <table className="text-sm w-full max-w-lg">
              <tbody>
                {Object.entries(product.specifications).map(([k, v]) => (
                  <tr key={k} className="border-b border-neutral-100">
                    <td className="py-2.5 text-neutral-500 w-1/3">{k}</td>
                    <td className="py-2.5 font-medium">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {tab === "reviews" && (
            <div className="space-y-5 max-w-2xl">
              {user && myReview ? (
                <p className="text-sm text-neutral-500 card p-4">
                  You've already reviewed this product{myReview.status === "pending" ? " — it's awaiting approval." : "."}
                </p>
              ) : user && hasDeliveredPurchase ? (
                <form onSubmit={submitReview} className="card p-4 mb-2">
                  <h4 className="font-semibold text-sm mb-2">Write a Review</h4>
                  <div className="flex gap-1 mb-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setReviewForm((f) => ({ ...f, rating: n }))}>
                        <Star size={20} className={n <= reviewForm.rating ? "fill-amber-400 text-amber-400" : "fill-neutral-200 text-neutral-200"} />
                      </button>
                    ))}
                  </div>
                  <input
                    required
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Review title"
                    className="input mb-2"
                  />
                  <textarea
                    required
                    value={reviewForm.body}
                    onChange={(e) => setReviewForm((f) => ({ ...f, body: e.target.value }))}
                    placeholder="Share your thoughts about this product..."
                    className="textarea mb-2"
                    rows={3}
                  />
                  <button disabled={submittingReview} className="btn btn-primary btn-sm">{submittingReview ? "Submitting..." : "Submit Review"}</button>
                </form>
              ) : user && hasAnyPurchase ? (
                <p className="text-sm text-neutral-500 card p-4">Your order is on its way — you'll be able to review this product once it's delivered.</p>
              ) : user ? (
                <p className="text-sm text-neutral-500 card p-4">You can review this product after purchasing it.</p>
              ) : (
                <p className="text-sm text-neutral-500">
                  <Link to="/login" className="text-[var(--color-primary)] font-medium">Log in</Link> to write a review.
                </p>
              )}
              {reviews.length === 0 && <p className="text-sm text-neutral-500">No reviews yet for this product.</p>}
              {reviews.map((r) => (
                <div key={r.id} className="border-b border-neutral-100 pb-5">
                  <div className="flex items-center justify-between">
                    <Rating value={r.rating} size={13} />
                    <span className="text-xs text-neutral-400">{formatDate(r.createdAt)}</span>
                  </div>
                  <p className="font-medium text-sm mt-1.5">{r.title}</p>
                  <p className="text-sm text-neutral-600 mt-1">{r.body}</p>
                  <p className="text-xs text-neutral-400 mt-2 font-label">— {r.customerName}</p>
                  {r.adminReply && (
                    <div className="mt-2 bg-neutral-50 rounded-lg p-3 text-xs text-neutral-600">
                      <span className="font-semibold">Grail's Official Team:</span> {r.adminReply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Related */}
      {related.length > 0 && (
        <div className="mt-14">
          <h3 className="text-display text-2xl mb-5">You May Also Like</h3>
          <ProductGrid products={related} />
        </div>
      )}
    </div>
  );
}
