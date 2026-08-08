import { Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import AnnouncementBar from "./AnnouncementBar";
import Header from "./Header";
import Footer from "./Footer";
import Toaster from "../ui/Toaster";
import StoreNotice from "../ui/StoreNotice";
import { useThemeSync } from "../../lib/useThemeSync";
import { createWhatsAppUrl } from "../../lib/whatsapp";
import { useAuthStore } from "../../store/authStore";
import { useWishlistStore } from "../../store/wishlistStore";
import { useCMSStore } from "../../store/cmsStore";
import { useCatalogStore } from "../../store/catalogStore";

/**
 * Full-screen skeleton shown only until real CMS + catalog data has loaded.
 * Deliberately doesn't reuse any real copy, brand name, or layout chrome —
 * showing the *default store state* (placeholder hero text, empty brand
 * name, etc.) for even one frame is exactly the "demo flash" bug this
 * component exists to prevent.
 */
function StorefrontSkeleton() {
  return (
    <div className="min-h-screen flex flex-col animate-pulse">
      <div className="h-16 border-b border-neutral-200 flex items-center px-4 sm:px-6 gap-4">
        <div className="w-8 h-8 rounded bg-neutral-200" />
        <div className="h-4 w-32 rounded bg-neutral-200" />
        <div className="flex-1" />
        <div className="h-4 w-20 rounded bg-neutral-200 hidden sm:block" />
        <div className="h-8 w-8 rounded-full bg-neutral-200" />
      </div>
      <div className="h-72 sm:h-96 bg-neutral-100" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 w-full grid grid-cols-2 sm:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-square rounded-xl bg-neutral-100" />
        ))}
      </div>
    </div>
  );
}

function StorefrontUnavailable() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 text-center">
      <div>
        <p className="font-display text-2xl mb-2">We're having trouble loading the store</p>
        <p className="text-neutral-500 text-sm mb-5">This is usually temporary. Please try again in a moment.</p>
        <button onClick={() => window.location.reload()} className="btn btn-primary">Reload</button>
      </div>
    </div>
  );
}

export default function CustomerLayout() {
  useThemeSync();
  const location = useLocation();
  const userId = useAuthStore((s) => s.user?.id);
  const fetchWishlist = useWishlistStore((s) => s.fetchForUser);
  const subscribeWishlistRealtime = useWishlistStore((s) => s.subscribeRealtime);
  const cmsLoaded = useCMSStore((s) => s.loaded);
  const cmsError = useCMSStore((s) => s.error);
  const whatsappNumber = useCMSStore((s) => s.settings.whatsappNumber);
  const catalogLoaded = useCatalogStore((s) => s.loaded);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === "/auth/callback") return;

    const hash = window.location.hash;
    const params = new URLSearchParams(window.location.search);
    if (
      hash.includes("access_token") ||
      hash.includes("error=") ||
      (params.get("token") && params.get("email"))
    ) {
      const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
      const search = hashParams.toString();
      const query = params.toString();
      const target = "/reset-password" + (search ? `#${search}` : query ? `?${query}` : "");
      if (location.pathname !== "/reset-password") {
        window.location.replace(target);
      }
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (userId) fetchWishlist();
  }, [userId, fetchWishlist]);

  useEffect(() => {
    if (!userId) return;
    return subscribeWishlistRealtime(userId);
  }, [userId, subscribeWishlistRealtime]);

  if (!cmsLoaded || !catalogLoaded) {
    return <StorefrontSkeleton />;
  }

  if (cmsError) {
    return <StorefrontUnavailable />;
  }

  const whatsappUrl = createWhatsAppUrl(whatsappNumber);

  return (
    <div className="min-h-screen flex flex-col">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <StoreNotice />
      <Toaster />
      <a
        href={whatsappUrl ?? "#"}
        target="_blank"
        rel="noreferrer noopener"
        className="fixed right-4 bottom-4 z-50 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl shadow-black/15 transition-transform duration-200 hover:-translate-y-1"
        aria-label="Chat on WhatsApp"
        aria-disabled={!whatsappUrl}
        onClick={(e) => { if (!whatsappUrl) e.preventDefault(); }}
      >
        <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M20.5 3.5C18.26 1.26 15.2 0 11.88 0 5.35 0 0 5.34 0 11.88c0 2.09.55 4.13 1.6 5.92L0 24l6.36-1.64c1.74 1.01 3.71 1.53 5.72 1.53 6.53 0 11.87-5.34 11.87-11.87 0-3.21-1.26-6.22-3.65-8.34Zm-8.62 17.17c-1.73 0-3.43-.47-4.93-1.35l-.35-.2-3.77.97.98-3.68-.23-.38C2.02 13.41 1.5 12.01 1.5 10.5 1.5 6.16 5.5 2.83 9.99 2.83c2.65 0 5.14 1.03 7.01 2.9 1.86 1.87 2.89 4.36 2.89 7 0 4.49-3.35 8.49-7.42 8.73Zm4.31-6.62c-.14-.28-.52-.45-1.08-.79-.57-.35-1.51-.84-1.75-.94-.23-.11-.4-.17-.57.17-.17.35-.65.93-.8 1.12-.14.19-.29.21-.54.07-.25-.14-1.05-.39-2-1.24-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.24-.29.36-.44.12-.15.16-.25.25-.42.08-.17.04-.32-.02-.45-.07-.14-.57-1.37-.78-1.87-.2-.5-.42-.43-.57-.44-.15-.01-.33-.01-.51-.01-.18 0-.45.07-.69.32-.24.24-.91.88-.91 2.15 0 1.27.94 2.5 1.07 2.67.12.17 1.85 2.85 4.49 3.99 2.64 1.14 2.64.76 3.11.71.48-.05 1.56-.63 1.78-1.24.22-.61.22-1.13.15-1.24Z" fill="currentColor" />
        </svg>
      </a>
    </div>
  );
}
