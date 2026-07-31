/** Real month-over-month % change from two already-loaded real numbers.
 *  Returns undefined (no badge shown) when there's no real previous-month
 *  baseline to compare against — never fabricate a percentage. */
export function monthChange(current: number, previous: number): { change: string; changeType: "up" | "down" } | undefined {
  if (previous <= 0) return undefined;
  const pct = ((current - previous) / previous) * 100;
  return { change: `${Math.abs(pct).toFixed(1)}% vs last month`, changeType: pct >= 0 ? "up" : "down" };
}

/** True if the given ISO date falls in the calendar month `monthsAgo` months before now (0 = this month, 1 = last month). */
export function isInMonth(iso: string, monthsAgo: number) {
  const d = new Date(iso);
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
  return d.getFullYear() === target.getFullYear() && d.getMonth() === target.getMonth();
}
