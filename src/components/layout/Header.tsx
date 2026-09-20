import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Search, Heart, ShoppingBag, User, Menu, X, Package, MapPin, Star, LogOut, Gift } from "lucide-react";
import { useCMSStore } from "../../store/cmsStore";
import { useCartStore } from "../../store/cartStore";
import { useWishlistStore } from "../../store/wishlistStore";
import { useAuthStore } from "../../store/authStore";
import { useCatalogStore } from "../../store/catalogStore";

export default function Header() {
  const settings = useCMSStore((s) => s.settings);
  const categories = useCatalogStore((s) => s.categories)
    .filter((c) => c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const cartCount = useCartStore((s) => s.lines.reduce((n, l) => n + l.quantity, 0));
  const wishlistCount = useWishlistStore((s) => s.productIds.length);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    navigate(`/products${query ? `?q=${encodeURIComponent(query)}` : ""}`);
    setMobileOpen(false);
  }

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16 gap-2 sm:gap-4">
            <div className="flex items-center gap-1 min-w-0">
              <button className="lg:hidden p-2 -ml-2 shrink-0" onClick={() => setMobileOpen(true)} aria-label="Open menu">
                <Menu size={22} />
              </button>
              <Link to="/" className="flex items-center gap-1.5 min-w-0">
                <img src="/image.png" alt="Logo" className="w-10 h-10 rounded object-cover shrink-0" />
                <span className="font-display text-lg sm:text-2xl tracking-tight truncate" style={{ color: "var(--color-secondary)" }}>
                  {settings.brandName}
                </span>
              </Link>
            </div>

            <nav className="hidden lg:flex items-center gap-7 font-label text-[0.95rem]">
              {categories.slice(0, 5).map((c) => (
                <Link key={c.id} to={`/category/${c.slug}`} className="hover:text-[var(--color-primary)] transition-colors">
                  {c.name}
                </Link>
              ))}
              <Link to="/products?filter=sale" className="text-[var(--color-primary)]">
                Sale
              </Link>
            </nav>

            <form onSubmit={submitSearch} className="hidden md:flex items-center flex-1 max-w-sm relative">
              <Search size={16} className="absolute left-3 text-neutral-400" />
              <input
                type="search"
                name="q"
                enterKeyHint="search"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search sneakers, brands..."
                className="input input-icon-left !py-2 text-sm"
              />
              <button type="submit" className="sr-only">Search</button>
            </form>

            <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
              <button
                className="md:hidden p-1.5 sm:p-2 text-neutral-700"
                onClick={() => {
                  if (location.pathname === "/products") {
                    const params = new URLSearchParams(location.search);
                    params.set("focus", "1");
                    navigate(`${location.pathname}?${params.toString()}`, { replace: true });
                  } else {
                    navigate("/products");
                  }
                }}
                aria-label="Search"
              >
                <Search size={20} />
              </button>
              <Link to="/wishlist" className="relative p-1.5 sm:p-2 text-neutral-700" aria-label="Wishlist">
                <Heart size={20} />
                {wishlistCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-[var(--color-primary)] text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
                    {wishlistCount}
                  </span>
                )}
              </Link>
              <Link to="/cart" className="relative p-1.5 sm:p-2 text-neutral-700" aria-label="Cart">
                <ShoppingBag size={20} />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-[var(--color-primary)] text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </Link>
              <Link to={user ? "/account" : "/login"} className="p-2 text-neutral-700 hidden sm:block" aria-label="Account">
                <User size={20} />
              </Link>
            </div>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-[9999] lg:hidden" role="presentation">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div data-testid="mobile-menu-panel" className="absolute inset-y-0 left-0 w-full max-w-[22rem] bg-white shadow-2xl flex flex-col animate-fade-up overflow-hidden z-[10000]" style={{ top: 0, left: 0 }}>
            <div className="flex items-center justify-between p-5 border-b border-neutral-200 shrink-0">
              <div>
                <p className="text-xs font-label uppercase tracking-[0.18em] text-neutral-500 mb-1">Menu</p>
                <span className="font-display text-xl">{settings.brandName}</span>
              </div>
              <button onClick={() => setMobileOpen(false)} className="p-2 -mr-2" aria-label="Close menu">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <form onSubmit={submitSearch} className="relative mb-4">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                type="search"
                name="q"
                enterKeyHint="search"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search..."
                className="input input-icon-left !py-2 text-sm"
              />
              <button type="submit" className="sr-only">Search</button>
              </form>
              <div className="space-y-2">
                {categories.length > 0
                  ? categories.map((c) => (
                      <Link
                        key={c.id}
                        to={`/category/${c.slug}`}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                      >
                        {/^https?:\/\//i.test(c.icon) ? (
                          <img src={c.icon} alt={`${c.name} icon`} className="w-6 h-6 rounded object-cover" />
                        ) : (
                          <span aria-hidden="true">{c.icon || "👟"}</span>
                        )}
                        <span>{c.name}</span>
                      </Link>
                    ))
                  : (
                    <>
                      <Link
                        to="/products"
                        onClick={() => setMobileOpen(false)}
                        className="block py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                      >
                        Shop All
                      </Link>
                      <Link
                        to="/products?filter=sale"
                        onClick={() => setMobileOpen(false)}
                        className="block py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                      >
                        Sale
                      </Link>
                    </>
                  )}
              </div>
              <div className="pt-4 mt-4 border-t border-neutral-100">
                <p className="text-xs font-label uppercase tracking-[0.18em] text-neutral-500 mb-3">My Account</p>
                {user ? (
                  <>
                    <Link
                      to="/account/orders"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                    >
                      <Package size={18} /> MY ORDERS
                    </Link>
                    <Link
                      to="/track"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                    >
                      <MapPin size={18} /> Track Order
                    </Link>
                    <Link
                      to="/account/wishlist"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                    >
                      <Heart size={18} /> Wishlist
                    </Link>
                    <Link
                      to="/account/rewards"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                    >
                      <Gift size={18} /> My Rewards
                    </Link>
                    <Link
                      to="/account/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                    >
                      <User size={18} /> Profile
                    </Link>
                    <Link
                      to="/account/addresses"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                    >
                      <MapPin size={18} /> Addresses
                    </Link>
                    <Link
                      to="/account/reviews"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 py-3 font-label text-base border-b border-neutral-100 text-neutral-900"
                    >
                      <Star size={18} /> My Reviews
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm("Log out of your account?")) return;
                        setMobileOpen(false);
                        await logout();
                        navigate("/");
                      }}
                      className="flex items-center gap-2 py-3 font-label text-base text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut size={18} /> Logout
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 py-3 font-label text-base text-neutral-900"
                  >
                    <User size={18} /> Login / Register
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
