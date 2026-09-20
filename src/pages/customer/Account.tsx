import { Navigate, NavLink, Outlet } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useSEO } from "../../lib/useSEO";

export default function Account() {
  const { user } = useAuthStore();
  useSEO({ title: "My Account", index: false });
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center gap-3 mb-8">
        <span className="w-12 h-12 rounded-full bg-[var(--color-secondary)] text-white flex items-center justify-center font-semibold">
          {user.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2)}
        </span>
        <div>
          <h1 className="font-display text-2xl">{user.fullName}</h1>
          <p className="text-sm text-neutral-500">{user.email}</p>
        </div>
      </div>
      <nav className="mb-7 flex gap-2 overflow-x-auto border-b border-neutral-200 pb-2 text-sm">
        {[
          ["/account/orders", "Orders"],
          ["/account/rewards", "Rewards"],
          ["/account/wishlist", "Wishlist"],
          ["/account/profile", "Profile"],
          ["/account/addresses", "Addresses"],
          ["/account/reviews", "Reviews"],
        ].map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `rounded-full px-4 py-2 font-medium whitespace-nowrap ${isActive ? "bg-neutral-950 text-white" : "text-neutral-600 hover:bg-neutral-100"}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <div>
        <Outlet />
      </div>
    </div>
  );
}
