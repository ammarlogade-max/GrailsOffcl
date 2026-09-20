import {
  LayoutDashboard, Layers, Tags, FolderTree, Boxes, Palette, BadgePercent, Ticket,
  ShoppingCart, Users, Star, Image, BarChart3, FileBarChart, LifeBuoy, Bell,
  Settings, Truck, Mail, ShieldCheck, History, HelpCircle, Bug, ScanLine, Gift,
} from "lucide-react";
import type { ComponentType } from "react";

export interface AdminNavItem {
  to: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
  end?: boolean;
  /** Permission required to see this link AND to load its route at all.
   *  Undefined means "any signed-in staff member" — same as today's
   *  Dashboard/Notifications pages. This is the one place that mapping is
   *  defined; AdminSidebar (visibility) and RequirePermission (route access)
   *  both read it, so they can't drift apart. */
  permission?: string;
}

export const adminNavGroups: { label: string; items: AdminNavItem[] }[] = [
  { label: "Overview", items: [{ to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true }] },
  {
    label: "Catalog",
    items: [
      { to: "/admin/products", label: "Products", icon: Layers, permission: "products.view" },
      { to: "/admin/categories", label: "Categories", icon: FolderTree, permission: "categories.manage" },
      { to: "/admin/collections", label: "Collections", icon: Tags, permission: "collections.manage" },
      { to: "/admin/inventory", label: "Inventory", icon: Boxes, permission: "inventory.view" },
    ],
  },
  {
    label: "Marketing",
    items: [
      { to: "/admin/homepage", label: "Homepage CMS", icon: Palette, permission: "homepage.edit" },
      { to: "/admin/offers", label: "Offers", icon: BadgePercent, permission: "offers.manage" },
      { to: "/admin/coupons", label: "Coupons", icon: Ticket, permission: "coupons.manage" },
      { to: "/admin/spin-and-win", label: "Spin & Win", icon: Gift, permission: "marketing.spin_win.manage" },
    ],
  },
  {
    label: "Sales",
    items: [
      { to: "/admin/orders", label: "Orders", icon: ShoppingCart, permission: "orders.view" },
      { to: "/admin/payment-verification", label: "Payment Verification", icon: ScanLine, permission: "orders.verify_payment" },
      { to: "/admin/customers", label: "Customers", icon: Users, permission: "customers.view" },
    ],
  },
  {
    label: "Content",
    items: [
      { to: "/admin/reviews", label: "Reviews", icon: Star, permission: "reviews.manage" },
      { to: "/admin/media", label: "Media Library", icon: Image, permission: "media.upload" },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/admin/analytics", label: "Analytics", icon: BarChart3, permission: "analytics.view" },
      { to: "/admin/reports", label: "Reports", icon: FileBarChart, permission: "analytics.view" },
    ],
  },
  {
    label: "Support",
    items: [
      { to: "/admin/support", label: "Support Tickets", icon: LifeBuoy, permission: "support.manage" },
      { to: "/admin/notifications", label: "Notifications", icon: Bell },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/admin/settings", label: "Website Settings", icon: Settings, permission: "settings.edit" },
      { to: "/admin/faqs", label: "FAQs", icon: HelpCircle, permission: "settings.edit" },
      { to: "/admin/shipping", label: "Shipping", icon: Truck, permission: "shipping.manage" },
      { to: "/admin/email-templates", label: "Email Templates", icon: Mail, permission: "email_templates.manage" },
      { to: "/admin/permissions", label: "Permissions", icon: ShieldCheck, permission: "roles.manage" },
      { to: "/admin/audit-logs", label: "Audit Logs", icon: History, permission: "roles.manage" },
      { to: "/admin/error-logs", label: "Error Logs", icon: Bug, permission: "roles.manage" },
    ],
  },
];

/** base path segment (e.g. "products") -> required permission, or undefined
 *  for "any staff." Built once from adminNavGroups so it can't drift from
 *  what the sidebar itself declares. */
const segmentPermissions: Record<string, string | undefined> = Object.fromEntries(
  adminNavGroups.flatMap((g) => g.items).map((item) => [item.to.replace(/^\/admin\/?/, ""), item.permission])
);

/** Resolves the permission required for a given /admin/... pathname.
 *  Nested/detail routes (e.g. /admin/products/new, /admin/orders/:id) fall
 *  back to their base section's permission — there's no finer-grained nav
 *  entry for them, and RLS already enforces the finer create/edit/delete
 *  distinctions server-side, so this only needs to match the section a
 *  visitor would have clicked through from. */
export function getRequiredPermission(pathname: string): string | undefined {
  const rest = pathname.replace(/^\/admin\/?/, "");
  const baseSegment = rest.split("/")[0] ?? "";
  return segmentPermissions[baseSegment];
}
