import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const SITE_URL = "https://www.grailsofficial.in";
const outDir = path.resolve(process.argv[2] || "dist");
const sitemap = readFileSync(path.join(outDir, "sitemap.xml"), "utf8");

const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) =>
  match[1]
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
);

const uniqueLocs = new Set(locs);
const privatePathPattern = /\/(?:admin|account|cart|checkout|login|register|order-success|wishlist|track|auth)(?:\/|$)/;
const failures = [
  sitemap.startsWith("<?xml") ? "" : "sitemap.xml is not XML",
  locs.length === uniqueLocs.size ? "" : "sitemap.xml contains duplicate URLs",
  ...locs.flatMap((loc) => {
    const errors: string[] = [];
    let parsed: URL;
    try {
      parsed = new URL(loc);
    } catch {
      return [`Invalid URL: ${loc}`];
    }

    if (parsed.origin !== SITE_URL) errors.push(`Non-production URL: ${loc}`);
    if (parsed.protocol !== "https:") errors.push(`Non-HTTPS URL: ${loc}`);
    if (parsed.search) errors.push(`Query URL in sitemap: ${loc}`);
    if (/localhost|127\.0\.0\.1|supabase/i.test(loc)) errors.push(`Disallowed host leaked into sitemap: ${loc}`);
    if (privatePathPattern.test(parsed.pathname)) errors.push(`Private/utility URL in sitemap: ${loc}`);
    return errors;
  }),
].filter(Boolean);

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}

const counts = {
  total: locs.length,
  products: locs.filter((loc) => new URL(loc).pathname.startsWith("/product/")).length,
  categories: locs.filter((loc) => new URL(loc).pathname.startsWith("/category/")).length,
  collections: locs.filter((loc) => new URL(loc).pathname.startsWith("/collections/")).length,
  static: locs.filter((loc) => {
    const pathname = new URL(loc).pathname;
    return !pathname.startsWith("/product/") && !pathname.startsWith("/category/") && !pathname.startsWith("/collections/");
  }).length,
};

console.log(`SEO sitemap validation passed: ${JSON.stringify(counts)}`);
