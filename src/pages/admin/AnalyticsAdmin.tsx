import { useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, LineChart, Line } from "recharts";
import { useOrdersStore } from "../../store/ordersStore";
import { useCatalogStore } from "../../store/catalogStore";
import StatCard from "../../components/admin/StatCard";
import { TrendingUp, Users, ShoppingBag, RotateCcw } from "lucide-react";
import { formatINR } from "../../lib/format";
import { monthChange, isInMonth } from "../../lib/dateMetrics";

const COLORS = ["#f97316", "#0a0a0a", "#8a8a8a", "#e11d48", "#1c2b4a", "#16a34a"];

export default function AnalyticsAdmin() {
  const orders = useOrdersStore((s) => s.orders);
  const fetchOrders = useOrdersStore((s) => s.fetchOrders);
  const { products, categories } = useCatalogStore();

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const monthly = Array.from({ length: 6 }).map((_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (5 - i));
    const label = d.toLocaleDateString("en-IN", { month: "short" });
    const monthOrders = orders.filter((o) => {
      const oc = new Date(o.createdAt);
      return oc.getMonth() === d.getMonth() && oc.getFullYear() === d.getFullYear();
    });
    return { month: label, revenue: monthOrders.reduce((s, o) => s + o.total, 0), orders: monthOrders.length };
  });

  const categoryData = categories.map((c) => ({
    name: c.name,
    value: products.filter((p) => p.categoryId === c.id).reduce((s, p) => s + p.totalSold, 0),
  })).filter((c) => c.value > 0);

  const brandData = Array.from(new Set(products.map((p) => p.brand))).map((brand) => ({
    brand,
    sold: products.filter((p) => p.brand === brand).reduce((s, p) => s + p.totalSold, 0),
  })).sort((a, b) => b.sold - a.sold).slice(0, 6);

  const avgOrderValue = orders.length ? orders.reduce((s, o) => s + o.total, 0) / orders.length : 0;

  // Real repeat-customer rate: identified (non-guest) customers with more
  // than one order, as a share of all identified customers who've ordered.
  const ordersByCustomer = new Map<string, number>();
  orders.forEach((o) => {
    if (!o.customerId) return;
    ordersByCustomer.set(o.customerId, (ordersByCustomer.get(o.customerId) || 0) + 1);
  });
  const identifiedCustomers = ordersByCustomer.size;
  const repeatCustomers = Array.from(ordersByCustomer.values()).filter((n) => n > 1).length;
  const repeatRate = identifiedCustomers > 0 ? (repeatCustomers / identifiedCustomers) * 100 : null;

  // Real return rate: orders that entered a return/refund path, as a share
  // of all orders ever placed.
  const returnedOrders = orders.filter((o) => ["return_requested", "returned", "refunded"].includes(o.status)).length;
  const returnRate = orders.length > 0 ? (returnedOrders / orders.length) * 100 : null;

  // Real month-over-month revenue growth, same computation Dashboard uses.
  const revenueThisMonth = orders.filter((o) => o.paymentStatus === "paid" && isInMonth(o.createdAt, 0)).reduce((s, o) => s + o.total, 0);
  const revenueLastMonth = orders.filter((o) => o.paymentStatus === "paid" && isInMonth(o.createdAt, 1)).reduce((s, o) => s + o.total, 0);
  const growth = monthChange(revenueThisMonth, revenueLastMonth);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Avg Order Value" value={formatINR(avgOrderValue)} icon={ShoppingBag} />
        <StatCard label="Repeat Customers" value={repeatRate === null ? "No data yet" : `${repeatRate.toFixed(0)}%`} icon={Users} />
        <StatCard label="Return Rate" value={returnRate === null ? "No data yet" : `${returnRate.toFixed(1)}%`} icon={RotateCcw} />
        <StatCard label="This Month's Revenue" value={formatINR(revenueThisMonth)} icon={TrendingUp} {...growth} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <h3 className="font-semibold mb-4">Revenue Trend (6 months)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
              <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v / 1000}k`} />
              <Tooltip formatter={(v: any) => [formatINR(Number(v)), "Revenue"]} />
              <Line type="monotone" dataKey="revenue" stroke="#f97316" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold mb-4">Orders per Month</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
              <XAxis dataKey="month" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip />
              <Bar dataKey="orders" fill="#0a0a0a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <h3 className="font-semibold mb-4">Sales by Category</h3>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold mb-4">Top Brands by Units Sold</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={brandData} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#eee" />
              <XAxis type="number" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="brand" fontSize={11} tickLine={false} axisLine={false} width={80} />
              <Tooltip />
              <Bar dataKey="sold" fill="#f97316" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
