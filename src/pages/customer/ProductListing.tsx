import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useCatalogStore } from "../../store/catalogStore";
import ProductGrid from "../../components/customer/ProductGrid";
import ProductImage from "../../components/customer/ProductImage";
import type { Product } from "../../data/types";
import { useSEO, SITE_URL } from "../../lib/useSEO";
import { getVisibleProducts } from "../../lib/catalogVisibility";
import { storeSpinRewardId } from "../../lib/spinRewards";
import { useLegacyUrlRedirect } from "../../lib/useLegacyUrlRedirect";

function isValidImageUrl(value: string | undefined): value is string {
  return typeof value === "string" && /^https?:\/\/[^"]{5,260}$/.test(value) && value.length <= 260;
}

export default function ProductListing() {
  const { slug, categorySlug: categoryRouteSlug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { products, categories, collections, loaded } = useCatalogStore();
  const [showFilters, setShowFilters] = useState(false);

  const queryCategorySlug = searchParams.get("category");
  const categorySlug = categoryRouteSlug || queryCategorySlug;
  const rawQuery = searchParams.get("q") ?? "";
  const q = rawQuery.toLowerCase();
  const focusSearch = searchParams.get("focus") === "1";
  const filter = searchParams.get("filter");
  const sort = searchParams.get("sort") || "relevance";
  const spinRewardId = searchParams.get("spin_reward_id");
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [maxPrice, setMaxPrice] = useState(6000);

  const collection = slug ? collections.find((c) => c.slug === slug) : null;
  const category = categorySlug ? categories.find((c) => c.slug === categorySlug) : null;
  useLegacyUrlRedirect(
    loaded &&
      ((Boolean(categoryRouteSlug) && !category) || (Boolean(slug) && !collection)),
  );
  const visibleProducts = getVisibleProducts(products);
  const brands = useMemo(() => Array.from(new Set(visibleProducts.map((p) => p.brand))).sort(), [visibleProducts]);

  let list: Product[] = visibleProducts;
  if (collection) list = collection.productIds.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Product[];
  if (category) list = list.filter((p) => p.categoryId === category.id);
  if (q) list = list.filter((p) => p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q));
  if (filter === "sale") list = list.filter((p) => p.price < p.originalPrice);
  if (filter === "bestseller") list = list.filter((p) => p.bestSeller);
  if (filter === "newarrival") list = list.filter((p) => p.newArrival);
  if (selectedBrands.length) list = list.filter((p) => selectedBrands.includes(p.brand));
  list = list.filter((p) => p.price <= maxPrice);

  list = [...list];
  if (sort === "price_asc") list.sort((a, b) => a.price - b.price);
  else if (sort === "price_desc") list.sort((a, b) => b.price - a.price);
  else if (sort === "newest") list.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  else if (sort === "rating") list.sort((a, b) => b.avgRating - a.avgRating);

  const pageTitle = collection?.name || category?.name || (q ? `Search: "${q}"` : "All Products");
  const [searchQuery, setSearchQuery] = useState(q || "");
  const canonicalPath = slug ? `/collections/${slug}` : category ? `/category/${category.slug}` : "/products";
  const isCanonicalListingView = !q && !filter && sort === "relevance" && (!category || Boolean(categoryRouteSlug));

  useEffect(() => {
    setSearchQuery(q || "");
  }, [q]);

  useEffect(() => {
    if (!focusSearch) return;
    searchInputRef.current?.focus();
    setSearchParams((p) => {
      p.delete("focus");
      return p;
    });
  }, [focusSearch, setSearchParams]);

  useEffect(() => {
    if (spinRewardId) storeSpinRewardId(spinRewardId);
  }, [spinRewardId]);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearchParams((p) => {
      if (searchQuery.trim()) p.set("q", searchQuery.trim());
      else p.delete("q");
      return p;
    });
  }

  function openCategory(nextSlug?: string) {
    if (nextSlug) navigate(`/category/${nextSlug}`);
    else navigate("/products");
    setShowFilters(false);
  }

  useSEO({
    title: pageTitle,
    description: collection?.description || category?.description || `Shop ${pageTitle.toLowerCase()} at Grail's Official — premium sneakers with COD and reliable shipping.`,
    path: canonicalPath,
    index: isCanonicalListingView,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Products", item: `${SITE_URL}/products` },
        ...(collection || category ? [{ "@type": "ListItem", position: 3, name: pageTitle, item: `${SITE_URL}${canonicalPath}` }] : []),
      ],
    },
  });

  function toggleBrand(b: string) {
    setSelectedBrands((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  }

  const FiltersPanel = (
    <div className="space-y-6">
      <div>
        <h4 className="font-label text-sm tracking-wide mb-3">Category</h4>
        <div className="space-y-1.5 text-sm">
          <button
            onClick={() => openCategory()}
            className={`block ${!categorySlug ? "text-[var(--color-primary)] font-medium" : "text-neutral-600"}`}
          >
            All
          </button>
          {categories.map((c) => {
            const iconIsImage = isValidImageUrl(c.icon);
            const iconText = typeof c.icon === "string" && c.icon.length <= 12 ? c.icon : "👟";
            return (
              <button
                key={c.id}
                onClick={() => openCategory(c.slug)}
                className={`flex items-center gap-2 ${categorySlug === c.slug ? "text-[var(--color-primary)] font-medium" : "text-neutral-600"}`}
              >
                {iconIsImage ? (
                  <img src={c.icon} alt={`${c.name} icon`} className="w-5 h-5 rounded object-cover" />
                ) : (
                  <span>{iconText}</span>
                )}
                <span>{c.name}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <h4 className="font-label text-sm tracking-wide mb-3">Brand</h4>
        <div className="space-y-1.5">
          {brands.map((b) => (
            <label key={b} className="flex items-center gap-2 text-sm text-neutral-700">
              <input type="checkbox" checked={selectedBrands.includes(b)} onChange={() => toggleBrand(b)} className="accent-[var(--color-primary)]" />
              {b}
            </label>
          ))}
        </div>
      </div>
      <div>
        <h4 className="font-label text-sm tracking-wide mb-3">Max Price: ₹{maxPrice.toLocaleString("en-IN")}</h4>
        <input type="range" min={1000} max={6000} step={100} value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)} className="w-full accent-[var(--color-primary)]" />
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {collection?.bannerPhoto && (
        <div className="relative min-h-[160px] sm:min-h-[220px] rounded-xl overflow-hidden mb-8">
          <ProductImage src={collection.bannerPhoto} alt={collection.name} className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0 bg-black/55" />
          <div className="relative z-10 min-h-[160px] sm:min-h-[220px] flex flex-col justify-end p-6 sm:p-8">
            <h1 className="text-display text-3xl sm:text-5xl text-white">{pageTitle}</h1>
            <p className="text-sm text-neutral-200 mt-2 max-w-2xl">{collection.description || `${list.length} products`}</p>
          </div>
        </div>
      )}
      <div className="flex flex-col gap-4 md:gap-6 mb-6">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div>
            {!collection?.bannerPhoto && <h1 className="text-display text-3xl sm:text-4xl">{pageTitle}</h1>}
            <p className="text-sm text-neutral-500 mt-1">{list.length} products</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowFilters(true)} className="btn btn-outline btn-sm lg:hidden">
              <SlidersHorizontal size={14} /> Filters
            </button>
            <select
              value={sort}
              onChange={(e) => setSearchParams((p) => { p.set("sort", e.target.value); return p; })}
              className="select !w-auto text-sm"
            >
              <option value="relevance">Relevance</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>

        <form onSubmit={submitSearch} className="relative max-w-xl w-full">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            ref={searchInputRef}
            type="search"
            name="q"
            enterKeyHint="search"
            autoComplete="off"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products, brands or styles"
            className="input input-icon-left w-full !py-3 text-sm"
          />
          <button type="submit" className="sr-only">Search</button>
        </form>
      </div>

      <div className="grid lg:grid-cols-[220px_1fr] gap-8">
        <aside className="hidden lg:block">{FiltersPanel}</aside>
        <ProductGrid products={list} />
      </div>

      {showFilters && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowFilters(false)} />
          <div className="absolute right-0 top-0 bottom-0 w-80 bg-white p-5 overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-semibold">Filters</h3>
              <button onClick={() => setShowFilters(false)}><X size={18} /></button>
            </div>
            {FiltersPanel}
            <button onClick={() => setShowFilters(false)} className="btn btn-primary w-full mt-6">Show {list.length} results</button>
          </div>
        </div>
      )}
    </div>
  );
}
