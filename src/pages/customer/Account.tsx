import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useSEO } from "../../lib/useSEO";

export default function Account() {
  const { user, logout } = useAuthStore();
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
      <div>
        <Outlet />
      </div>
    </div>
  );
}
