import { useEffect } from "react";
import { Download } from "lucide-react";
import { useOrdersStore } from "../../store/ordersStore";
import { useCatalogStore } from "../../store/catalogStore";
import { useCustomersStore } from "../../store/customersStore";
import { usePromoStore } from "../../store/promoStore";
import { useToastStore } from "../../store/toastStore";
import { formatINR, formatDate } from "../../lib/format";
import { exportToCSV } from "../../lib/csvExport";
import type { Order, Product, Coupon } from "../../data/types";
import type { AdminCustomer } from "../../store/customersStore";

export default function ReportsAdmin() {
  const orders = useOrdersStore((s) => s.orders);
  const fetchOrders = useOrdersStore((s) => s.fetchOrders);
  const products = useCatalogStore((s) => s.products);
  const { customers, loaded: customersLoaded, fetchAll: fetchCustomers } = useCustomersStore();
  const { coupons, fetchAll: fetchPromo } = usePromoStore();
  const showToast = useToastStore((s) => s.show);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);
  useEffect(() => { if (!customersLoaded) fetchCustomers(); }, [customersLoaded, fetchCustomers]);
  useEffect(() => { fetchPromo(); }, [fetchPromo]);

  function exportOrDismiss<T extends Record<string, unknown>>(rows: T[], filename: string, label: string) {
    if (rows.length === 0) {
      showToast(`No data to export yet for ${label}`, "info");
      return;
    }
    exportToCSV(rows, filename);
    showToast(`${label} exported (${rows.length} row${rows.length === 1 ? "" : "s"})`, "success");
  }

  function exportSales() {
    exportOrDismiss(
      orders.map((o: Order) => ({
        order_number: o.orderNumber,
        date: formatDate(o.createdAt),
        status: o.status,
        payment_status: o.paymentStatus,
        payment_method: o.paymentMethod,
        subtotal: o.subtotal,
        discount: o.discountAmount,
        shipping: o.shippingCharge,
        total: o.total,
      })),
      "sales-report",
      "Sales Report"
    );
  }

  function exportInventory() {
    exportOrDismiss(
      products.map((p: Product) => ({
        name: p.name,
        sku: p.sku,
        brand: p.brand,
        stock: p.stock,
        low_stock_threshold: p.lowStockThreshold,
        status: p.status,
        below_threshold: p.stock <= p.lowStockThreshold ? "yes" : "no",
      })),
      "inventory-report",
      "Inventory Report"
    );
  }

  function exportCustomers() {
    exportOrDismiss(
      customers.map((c: AdminCustomer) => ({
        name: c.fullName,
        email: c.email,
        phone: c.phone,
        joined: formatDate(c.joinedAt),
        total_orders: c.totalOrders,
        lifetime_value: c.totalSpent,
        customer_type: c.totalOrders > 1 ? "Returning" : "New",
      })),
      "customer-report",
      "Customer Report"
    );
  }

  function exportProductPerformance() {
    exportOrDismiss(
      [...products]
        .sort((a, b) => b.totalSold - a.totalSold)
        .map((p: Product) => ({
          name: p.name,
          brand: p.brand,
          price: p.price,
          stock: p.stock,
          units_sold: p.totalSold,
          "est_revenue_at_current_price": p.price * p.totalSold,
        })),
      "product-performance-report",
      "Product Performance Report"
    );
  }

  function exportCoupons() {
    exportOrDismiss(
      coupons.map((c: Coupon) => ({
        code: c.code,
        type: c.type,
        value: c.value,
        min_order_amount: c.minOrderAmount,
        uses: c.currentUses,
        max_uses: c.maxUses ?? "unlimited",
        uses_per_user: c.usesPerUser,
        active: c.active ? "yes" : "no",
        starts: formatDate(c.startsAt),
        ends: formatDate(c.endsAt),
      })),
      "coupon-usage-report",
      "Coupon Usage Report"
    );
  }

  const reportTypes = [
    { id: "sales", name: "Sales Report", desc: "Revenue, discounts, and status by order", onExport: exportSales },
    { id: "inventory", name: "Inventory Report", desc: "Stock levels and low-stock items", onExport: exportInventory },
    { id: "customer", name: "Customer Report", desc: "New vs returning customers, lifetime value", onExport: exportCustomers },
    { id: "product", name: "Product Performance", desc: "Units sold and estimated revenue by product", onExport: exportProductPerformance },
    { id: "coupon", name: "Coupon Usage Report", desc: "Redemption counts and limits by coupon", onExport: exportCoupons },
    {
      id: "tax",
      name: "Tax Summary",
      desc: "GST collected by state",
      onExport: () => showToast("Tax isn't tracked as a separate line item anywhere in this store yet — there's no real number to export.", "info"),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {reportTypes.map((r) => (
          <div key={r.id} className="card p-4">
            <p className="font-medium text-sm">{r.name}</p>
            <p className="text-xs text-neutral-500 mt-1">{r.desc}</p>
            <button onClick={r.onExport} className="btn btn-outline btn-sm mt-3 w-full">
              <Download size={13} /> Export CSV
            </button>
          </div>
        ))}
      </div>

      <div className="card p-5">
        <h3 className="font-semibold mb-4">Recent Sales — Detailed Log</h3>
        <div className="overflow-x-auto">
          {orders.length === 0 ? (
            <p className="text-sm text-neutral-400 py-6 text-center">No orders yet.</p>
          ) : (
            <table className="w-full text-sm min-w-[700px]">
              <thead className="text-neutral-400 text-xs border-b border-neutral-100">
                <tr><th className="text-left pb-2">Order</th><th className="text-left pb-2">Date</th><th className="text-left pb-2">Items</th><th className="text-right pb-2">Total</th></tr>
              </thead>
              <tbody>
                {orders.slice(0, 10).map((o) => (
                  <tr key={o.id} className="border-b border-neutral-50">
                    <td className="py-2 font-medium">{o.orderNumber}</td>
                    <td className="py-2 text-neutral-500">{formatDate(o.createdAt)}</td>
                    <td className="py-2 text-neutral-500">{o.items.length}</td>
                    <td className="py-2 text-right font-medium">{formatINR(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-semibold mb-4">Inventory Snapshot</h3>
        <p className="text-sm text-neutral-500">{products.length} products tracked · {products.filter((p) => p.stock <= p.lowStockThreshold).length} below threshold · {products.filter((p) => p.stock === 0).length} out of stock</p>
      </div>
    </div>
  );
}
