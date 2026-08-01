import { Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import AnnouncementBar from "./AnnouncementBar";
import Header from "./Header";
import Footer from "./Footer";
import Toaster from "../ui/Toaster";
import StoreNotice from "../ui/StoreNotice";
import { useThemeSync } from "../../lib/useThemeSync";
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
  const catalogLoaded = useCatalogStore((s) => s.loaded);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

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
    </div>
  );
}
