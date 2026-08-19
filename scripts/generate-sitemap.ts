import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

type ProductRow = { slug: string; updated_at: string | null };
type CategoryRow = { slug: string; updated_at: string | null };
type CollectionRow = { slug: string; updated_at: string | null };
type FooterGroupRow = { footer_links?: { url: string | null }[] | null };

const PUBLIC_STATIC_PATHS = [
  "/",
  "/products",
  "/about",
  "/contact",
  "/cash-on-delivery",
  "/faq",
  "/returns",
  "/privacy-policy",
  "/terms",
  "/shipping-policy",
];

const PRIVATE_OR_UTILITY_PATHS = [
  "/admin",
  "/account",
  "/cart",
  "/checkout",
  "/login",
  "/register",
  "/order-success",
  "/wishlist",
  "/track",
  "/auth",
];

function loadDotEnvFile(filePath: string) {
  try {
    const text = readFileSync(filePath, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (!match || match[1].startsWith("#") || process.env[match[1]]) continue;
      process.env[match[1]] = (match[2] ?? "").replace(/^['"]|['"]$/g, "");
    }
  } catch {
    // Missing env files are fine on Vercel; real environment variables are used there.
  }
}

function normalizeSiteUrl() {
  const raw =
    process.env.SITE_URL ||
    process.env.VITE_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "";

  if (!raw || raw.includes("your-domain.com")) return "https://www.grailsofficial.in";
  return raw.replace(/\/+$/, "");
}

function xmlEscape(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function toAbsoluteUrl(siteUrl: string, route: string) {
  return route === "/" ? siteUrl : `${siteUrl}${route.startsWith("/") ? route : `/${route}`}`;
}

function isPublicInternalPath(url: string | null | undefined) {
  if (!url || !url.startsWith("/")) return false;
  if (url.startsWith("//")) return false;
  if (url.includes("?") || url.includes("#")) return false;
  return !PRIVATE_OR_UTILITY_PATHS.some((pathPrefix) => url === pathPrefix || url.startsWith(`${pathPrefix}/`));
}

function canonicalPath(url: string) {
  const [pathname] = url.split("?");
  const normalizedPath = pathname === "" ? "/" : pathname.replace(/\/+$/, "") || "/";
  return normalizedPath;
}

function urlEntry(siteUrl: string, route: string, options: { lastmod?: string | null; priority?: string; changefreq?: string } = {}) {
  const loc = toAbsoluteUrl(siteUrl, route);
  const lastmod = options.lastmod?.slice(0, 10);
  return [
    "  <url>",
    `    <loc>${xmlEscape(loc)}</loc>`,
    lastmod ? `    <lastmod>${xmlEscape(lastmod)}</lastmod>` : "",
    `    <changefreq>${options.changefreq ?? "weekly"}</changefreq>`,
    `    <priority>${options.priority ?? "0.7"}</priority>`,
    "  </url>",
  ].filter(Boolean).join("\n");
}

async function fetchTable<T>(supabaseUrl: string, supabaseKey: string, table: string, query: string): Promise<T[]> {
  const url = `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/${table}?${query}`;
  const response = await fetch(url, {
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    },
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`${table} request failed (${response.status}): ${message}`);
  }

  return response.json() as Promise<T[]>;
}

async function main() {
  loadDotEnvFile(path.resolve(".env.local"));
  loadDotEnvFile(path.resolve(".env"));

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey || supabaseUrl.includes("your-project-ref") || supabaseKey.includes("your-anon-public-key")) {
    throw new Error("Supabase URL/key are required to generate sitemap.xml. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  }

  const siteUrl = normalizeSiteUrl();
  const outDir = path.resolve(process.argv[2] || "dist");

  const [products, categories, collections, footerGroups] = await Promise.all([
    fetchTable<ProductRow>(supabaseUrl, supabaseKey, "products", "select=slug,updated_at&status=eq.published&order=updated_at.desc"),
    fetchTable<CategoryRow>(supabaseUrl, supabaseKey, "categories", "select=slug,updated_at&active=eq.true&order=sort_order.asc"),
    fetchTable<CollectionRow>(supabaseUrl, supabaseKey, "collections", "select=slug,updated_at&active=eq.true&order=homepage_sort_order.asc"),
    fetchTable<FooterGroupRow>(supabaseUrl, supabaseKey, "footer_link_groups", "select=footer_links(url)"),
  ]);

  const routeMap = new Map<string, { lastmod?: string | null; priority?: string; changefreq?: string }>();
  const addRoute = (route: string, options: { lastmod?: string | null; priority?: string; changefreq?: string } = {}) => {
    const key = canonicalPath(route);
    const existing = routeMap.get(key);
    if (!existing) {
      routeMap.set(key, options);
      return;
    }

    const existingPriority = Number(existing.priority ?? 0);
    const nextPriority = Number(options.priority ?? 0);
    routeMap.set(key, {
      ...existing,
      ...options,
      priority: String(Math.max(existingPriority, nextPriority || existingPriority).toFixed(1)),
      changefreq: existing.changefreq ?? options.changefreq,
      lastmod: [existing.lastmod, options.lastmod].filter(Boolean).sort().at(-1) ?? undefined,
    });
  };

  for (const route of PUBLIC_STATIC_PATHS) addRoute(route, { priority: route === "/" ? "1.0" : "0.6", changefreq: route === "/" || route === "/products" ? "daily" : "monthly" });

  for (const group of footerGroups) {
    for (const link of group.footer_links ?? []) {
      if (isPublicInternalPath(link.url)) addRoute(link.url!, { priority: "0.5", changefreq: "monthly" });
    }
  }

  for (const category of categories) addRoute(`/category/${encodeURIComponent(category.slug)}`, { lastmod: category.updated_at, priority: "0.8" });
  for (const collection of collections) addRoute(`/collections/${encodeURIComponent(collection.slug)}`, { lastmod: collection.updated_at, priority: "0.8" });
  for (const product of products) addRoute(`/product/${encodeURIComponent(product.slug)}`, { lastmod: product.updated_at, priority: "0.9", changefreq: "weekly" });

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...routeMap.entries()].map(([route, options]) => urlEntry(siteUrl, route, options)).join("\n")}
</urlset>
`;

  const robots = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /account
Disallow: /cart
Disallow: /checkout
Disallow: /login
Disallow: /register
Disallow: /order-success

Sitemap: ${siteUrl}/sitemap.xml
`;

  await mkdir(outDir, { recursive: true });
  await Promise.all([
    writeFile(path.join(outDir, "sitemap.xml"), sitemap, "utf8"),
    writeFile(path.join(outDir, "robots.txt"), robots, "utf8"),
  ]);

  console.log(`Generated sitemap.xml with ${routeMap.size} URLs and robots.txt in ${outDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
