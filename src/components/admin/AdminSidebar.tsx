import { NavLink } from "react-router-dom";
import { useEffect } from "react";
import { X } from "lucide-react";
import { useAdminAuthStore } from "../../store/authStore";
import { useStaffStore } from "../../store/staffStore";
import { adminNavGroups } from "../../lib/adminNav";

export default function AdminSidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const roleId = useAdminAuthStore((s) => s.adminUser?.roleId);
  const { roles, loaded, fetchAll } = useStaffStore();

  useEffect(() => {
    if (!loaded) fetchAll();
  }, [fetchAll, loaded]);

  const rolePermissions = roles.find((r) => r.id === roleId)?.permissions ?? [];
  const canSee = (permission?: string) =>
    !permission || roleId === "super_admin" || rolePermissions.includes("*") || rolePermissions.includes(permission);

  const visibleGroups = adminNavGroups
    .map((g) => ({ ...g, items: g.items.filter((item) => canSee(item.permission)) }))
    .filter((g) => g.items.length > 0);

  const content = (
    <div className="h-full flex flex-col bg-[#0a0a0a] text-neutral-300 w-64 shrink-0">
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded flex items-center justify-center">
            <img src="/image.png" alt="Logo" className="w-6 h-6 object-contain" />
          </span>
          <span className="font-display text-lg text-white tracking-tight">Grail's Official</span>
        </div>
        <button onClick={onClose} className="lg:hidden text-neutral-400">
          <X size={18} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto py-3 admin-scrollbar-thin">
        {visibleGroups.map((g) => (
          <div key={g.label} className="mb-4">
            <div className="px-5 text-[10px] uppercase tracking-wider text-neutral-500 font-label mb-1.5">{g.label}</div>
            {g.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={"end" in item ? item.end : false}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-5 py-2 text-sm transition-colors border-l-2 ${
                    isActive
                      ? "bg-white/10 text-white border-[var(--color-primary)]"
                      : "border-transparent hover:bg-white/5 hover:text-white"
                  }`
                }
              >
                <item.icon size={16} />
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={onClose} />
          <div className="absolute left-0 top-0 bottom-0">{content}</div>
        </div>
      )}
    </>
  );
}
