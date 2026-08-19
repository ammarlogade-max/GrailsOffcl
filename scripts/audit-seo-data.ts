import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

type ProductRow = {
  id: string;
  name: string | null;
  slug: string | null;
  sku: string | null;
  description: string | null;
  brand: string | null;
  category_id: string | null;
  price: number | null;
};

type ImageRow = { product_id: string | null; url: string | null };

function loadDotEnvFile(filePath: string) {
  try {
    const text = readFileSync(filePath, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (!match || match[1].startsWith("#") || process.env[match[1]]) continue;
      process.env[match[1]] = (match[2] ?? "").replace(/^['"]|['"]$/g, "");
    }
  } catch {
    // Missing env files are fine in CI/Vercel.
  }
}

async function fetchTable<T>(supabaseUrl: string, supabaseKey: string, table: string, query: string): Promise<T[]> {
  const response = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    },
  });

  if (!response.ok) {
    throw new Error(`${table} request failed (${response.status}): ${await response.text()}`);
  }

  return response.json() as Promise<T[]>;
}

function duplicateValueCount<T extends Record<string, unknown>>(rows: T[], key: keyof T) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = String(row[key] ?? "").trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.values()].filter((count) => count > 1).length;
}

async function main() {
  loadDotEnvFile(path.resolve(".env.local"));
  loadDotEnvFile(path.resolve(".env"));

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) throw new Error("Supabase URL/key are required for SEO data audit.");

  const [products, images, categories, collections] = await Promise.all([
    fetchTable<ProductRow>(supabaseUrl, supabaseKey, "products", "select=id,name,slug,sku,description,brand,category_id,price&status=eq.published"),
    fetchTable<ImageRow>(supabaseUrl, supabaseKey, "product_images", "select=product_id,url"),
    fetchTable<{ id: string }>(supabaseUrl, supabaseKey, "categories", "select=id&active=eq.true"),
    fetchTable<{ id: string }>(supabaseUrl, supabaseKey, "collections", "select=id&active=eq.true"),
  ]);

  const productIdsWithImages = new Set(images.filter((image) => image.product_id && image.url).map((image) => image.product_id));
  const audit = {
    totalProducts: products.length,
    activeCategories: categories.length,
    activeCollections: collections.length,
    missingSku: products.filter((product) => !product.sku?.trim()).length,
    missingDescription: products.filter((product) => !product.description?.trim()).length,
    missingImage: products.filter((product) => !productIdsWithImages.has(product.id)).length,
    missingPrice: products.filter((product) => product.price == null).length,
    missingBrand: products.filter((product) => !product.brand?.trim()).length,
    missingCategory: products.filter((product) => !product.category_id).length,
    duplicateSku: duplicateValueCount(products, "sku"),
    duplicateSlug: duplicateValueCount(products, "slug"),
  };

  console.log(JSON.stringify(audit, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
