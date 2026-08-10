import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, BarChart3, Eye, MonitorSmartphone, RefreshCw, Repeat2, Users } from "lucide-react";
import StatCard from "../../components/admin/StatCard";
import { supabase } from "../../lib/supabase";
import { formatDateTime } from "../../lib/format";

const COLORS = ["#f97316", "#0a0a0a", "#16a34a", "#2563eb", "#e11d48", "#8a8a8a"];

type TrafficSource = { source: string; visitors: number };
type DeviceRow = { deviceType: "Mobile" | "Desktop" | "Tablet"; visitors: number };
type TrendRow = { date: string; visitors: number };
type TopProduct = { productId: string; productName: string; uniqueViews: number };
type TopCollection = { collectionId: string; collectionName: string; uniqueViews: number };
type RecentVisitor = { timestamp: string; source: string; deviceType: string; country: string | null; city: string | null };

type AnalyticsSummary = {
  cards: {
    uniqueVisitors: number;
    totalVisits: number;
    todayVisitors: number;
    returningVisitors: number;
    liveVisitors: number;
  };
  trafficSources: TrafficSource[];
  devices: DeviceRow[];
  trend: {
    last7Days: TrendRow[];
    last30Days: TrendRow[];
    last90Days: TrendRow[];
  };
  topProducts: TopProduct[];
  topCollections: TopCollection[];
  recentVisitors: RecentVisitor[];
};

const emptySummary: AnalyticsSummary = {
  cards: { uniqueVisitors: 0, totalVisits: 0, todayVisitors: 0, returningVisitors: 0, liveVisitors: 0 },
  trafficSources: [],
  devices: [],
  trend: { last7Days: [], last30Days: [], last90Days: [] },
  topProducts: [],
  topCollections: [],
  recentVisitors: [],
};

function numberFormat(value: number) {
  return value.toLocaleString("en-IN");
}

function EmptyState({ label }: { label: string }) {
  return <div className="h-[220px] flex items-center justify-center text-sm text-neutral-500">{label}</div>;
}

export default function AnalyticsAdmin() {
  const [summary, setSummary] = useState<AnalyticsSummary>(emptySummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trendWindow, setTrendWindow] = useState<"last7Days" | "last30Days" | "last90Days">("last7Days");

  async function fetchAnalytics(showLoading = false) {
    if (showLoading) setLoading(true);
    setError("");
    const { data, error: rpcError } = await supabase.rpc("admin_analytics_summary" as any, { p_days: 90 });
    if (rpcError) {
      setError(rpcError.message);
      if (showLoading) setLoading(false);
      return;
    }
    setSummary((data as AnalyticsSummary | null) ?? emptySummary);
    if (showLoading) setLoading(false);
  }

  useEffect(() => {
    void fetchAnalytics(true);
    const interval = window.setInterval(() => {
      void fetchAnalytics(false);
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const trendData = useMemo(
    () =>
      summary.trend[trendWindow].map((row) => ({
        ...row,
        label: new Date(row.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
      })),
    [summary.trend, trendWindow],
  );

  const totalSourceVisitors = summary.trafficSources.reduce((sum, row) => sum + row.visitors, 0);
  const deviceRows: DeviceRow[] = (["Mobile", "Desktop", "Tablet"] as const).map((deviceType) => ({
    deviceType,
    visitors: summary.devices.find((row) => row.deviceType === deviceType)?.visitors ?? 0,
  }));

  if (loading) {
    return <div className="card p-6 text-sm text-neutral-500">Loading analytics from the database...</div>;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="card p-4 border-rose-200 bg-rose-50 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-display text-2xl">Analytics</h1>
          <p className="text-sm text-neutral-500 mt-1">Currently Online: {numberFormat(summary.cards.liveVisitors)}</p>
        </div>
        <button onClick={() => void fetchAnalytics(true)} className="btn btn-outline btn-sm">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Unique Visitors" value={numberFormat(summary.cards.uniqueVisitors)} icon={Users} />
        <StatCard label="Total Visits" value={numberFormat(summary.cards.totalVisits)} icon={BarChart3} />
        <StatCard label="Returning Visitors" value={numberFormat(summary.cards.returningVisitors)} icon={Repeat2} />
        <StatCard label="Live Visitors" value={numberFormat(summary.cards.liveVisitors)} icon={Activity} accent="#16a34a" />
      </div>

      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-4">
        <div className="card p-5">
          <h3 className="font-semibold mb-4">Traffic Sources</h3>
          {summary.trafficSources.length ? (
            <div className="grid sm:grid-cols-[220px_1fr] gap-4 items-center">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={summary.trafficSources} dataKey="visitors" nameKey="source" cx="50%" cy="50%" outerRadius={78}>
                    {summary.trafficSources.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="overflow-hidden rounded-lg border border-neutral-200">
                <table className="w-full text-sm">
                  <thead className="bg-neutral-50 text-xs text-neutral-500">
                    <tr>
                      <th className="text-left font-medium p-2">Source</th>
                      <th className="text-right font-medium p-2">Visitors</th>
                      <th className="text-right font-medium p-2">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.trafficSources.map((row, i) => (
                      <tr key={row.source} className="border-t border-neutral-100">
                        <td className="p-2">
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                            {row.source}
                          </span>
                        </td>
                        <td className="p-2 text-right">{numberFormat(row.visitors)}</td>
                        <td className="p-2 text-right">{totalSourceVisitors ? `${((row.visitors / totalSourceVisitors) * 100).toFixed(1)}%` : "0%"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState label="No visitor source data recorded yet." />
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="font-semibold">Visitor Trend</h3>
            <div className="inline-flex rounded-lg border border-neutral-200 p-1 text-xs">
              {[
                ["last7Days", "7D"],
                ["last30Days", "30D"],
                ["last90Days", "90D"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTrendWindow(key as typeof trendWindow)}
                  className={`px-3 py-1.5 rounded-md ${trendWindow === key ? "bg-neutral-900 text-white" : "text-neutral-500 hover:text-neutral-900"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {trendData.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="visitors" stroke="#f97316" strokeWidth={2.5} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState label="No visitor trend data recorded yet." />
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card p-5">
          <h3 className="font-semibold mb-4">Top Products</h3>
          {summary.topProducts.length ? (
            <div className="space-y-3">
              {summary.topProducts.map((row) => (
                <div key={row.productId} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{row.productName}</span>
                  <span className="font-semibold shrink-0">{numberFormat(row.uniqueViews)}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState label="No product views recorded yet." />
          )}
        </div>

        <div className="card p-5">
          <h3 className="font-semibold mb-4">Top Collections</h3>
          {summary.topCollections.length ? (
            <div className="space-y-3">
              {summary.topCollections.map((row) => (
                <div key={row.collectionId} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{row.collectionName}</span>
                  <span className="font-semibold shrink-0">{numberFormat(row.uniqueViews)}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState label="No collection views recorded yet." />
          )}
        </div>

        <div className="card p-5">
          <h3 className="font-semibold mb-4">Devices</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={deviceRows}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
              <XAxis dataKey="deviceType" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="visitors" fill="#0a0a0a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-3 gap-2 mt-3 text-center text-xs">
            {deviceRows.map((row) => (
              <div key={row.deviceType} className="rounded-lg bg-neutral-50 p-2">
                <MonitorSmartphone size={14} className="mx-auto mb-1 text-neutral-500" />
                <div className="font-medium">{row.deviceType}</div>
                <div className="text-neutral-500">{numberFormat(row.visitors)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-semibold mb-4">Recent Visitors</h3>
        {summary.recentVisitors.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="text-left font-medium py-2">Timestamp</th>
                  <th className="text-left font-medium py-2">Source</th>
                  <th className="text-left font-medium py-2">Device</th>
                  <th className="text-left font-medium py-2">Location</th>
                </tr>
              </thead>
              <tbody>
                {summary.recentVisitors.map((visitor) => (
                  <tr key={`${visitor.timestamp}-${visitor.source}-${visitor.deviceType}`} className="border-b border-neutral-100 last:border-0">
                    <td className="py-2 pr-3">{formatDateTime(visitor.timestamp)}</td>
                    <td className="py-2 pr-3">{visitor.source}</td>
                    <td className="py-2 pr-3">{visitor.deviceType}</td>
                    <td className="py-2">{[visitor.city, visitor.country].filter(Boolean).join(", ") || "Unavailable"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState label="No recent visitors recorded yet." />
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="card p-5 flex items-center gap-3">
          <Eye size={18} className="text-[var(--color-primary)]" />
          <div>
            <p className="text-xs text-neutral-500">Today's Visitors</p>
            <p className="font-semibold">{numberFormat(summary.cards.todayVisitors)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
