import { Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { useAdminAuthStore } from "../../store/authStore";
import { useStaffStore } from "../../store/staffStore";
import { getRequiredPermission } from "../../lib/adminNav";

/**
 * Sits inside AdminGuard (so we already know the visitor is a signed-in
 * admin/staff account) and additionally checks that their role actually has
 * the permission the current /admin/... route requires — the same
 * permission the sidebar uses to decide whether to even show the link.
 *
 * Before this existed, AdminGuard only checked `isAdmin`, so a restricted
 * role (e.g. Inventory Manager) could navigate straight to a URL like
 * /admin/coupons and the page would render normally; only the eventual
 * write would get rejected by RLS, with a raw Postgres error and no
 * explanation. RLS was never insecure — this closes the *experience* gap,
 * so a restricted staffer gets a clear, immediate "you don't have access"
 * instead of a page that loads and then mysteriously fails to save.
 */
export default function RequirePermission() {
  const location = useLocation();
  const roleId = useAdminAuthStore((s) => s.adminUser?.roleId);
  const { roles, loaded, fetchAll } = useStaffStore();

  useEffect(() => {
    if (!loaded) fetchAll();
  }, [fetchAll, loaded]);

  if (!loaded) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-neutral-400">
        Checking access...
      </div>
    );
  }

  const required = getRequiredPermission(location.pathname);
  const rolePermissions = roles.find((r) => r.id === roleId)?.permissions ?? [];
  const allowed = !required || roleId === "super_admin" || rolePermissions.includes("*") || rolePermissions.includes(required);

  if (!allowed) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-24 px-4">
        <ShieldAlert size={40} className="text-neutral-300 mb-4" />
        <h2 className="font-semibold text-lg mb-1">You don't have access to this page</h2>
        <p className="text-sm text-neutral-500 max-w-sm mb-5">
          Your role doesn't include the "{required}" permission. Ask a store admin to grant it from Permissions if you need it.
        </p>
        <Link to="/admin" className="btn btn-primary btn-sm">Back to Dashboard</Link>
      </div>
    );
  }

  return <Outlet />;
}
