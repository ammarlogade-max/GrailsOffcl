import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Database } from "../src/types/database";

type ProductRow = Database["public"]["Tables"]["products"]["Row"];

type CategoryRow = Database["public"]["Tables"]["categories"]["Row"];

type ProductSizeRow = Database["public"]["Tables"]["product_sizes"]["Row"];

function parseEnvFile(filePath: string) {
  if (!existsSync(filePath)) return {} as Record<string, string>;
  const contents = readFileSync(filePath, "utf8");
  return contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .reduce((env, line) => {
      const idx = line.indexOf("=");
      const key = line.slice(0, idx).trim();
      let value = line.slice(idx + 1).trim();
      if (value.startsWith("\"") && value.endsWith("\"")) {
        value = value.slice(1, -1);
      }
      if (value.startsWith("'" ) && value.endsWith("'")) {
        value = value.slice(1, -1);
      }
      return { ...env, [key]: value };
    }, {} as Record<string, string>);
}

function normalizeSlugPart(slug: string) {
  const segments = slug
    .split("-")
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (!segments.length) return "PROD";
  return segments.slice(0, 3).join("-").toUpperCase();
}

function buildBrandAbbrev(brand: string) {
  const cleaned = brand.trim();
  if (!cleaned) return "BR";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return parts.map((word) => word[0]).join("").slice(0, 3).toUpperCase();
}

function buildSizePart(size?: number | null) {
  if (!size && size !== 0) return null;
  const value = Number(size);
  if (Number.isNaN(value)) return null;
  const intPart = Math.floor(value);
  const frac = value % 1;
  if (frac === 0) return String(intPart).toUpperCase();
  return `${intPart}-${String(frac).slice(2)}`.toUpperCase();
}

function buildCategoryPart(categorySlug: string | null | undefined) {
  if (!categorySlug) return "GEN";
  const segment = categorySlug.split("-").filter(Boolean)[0];
  return segment ? segment.toUpperCase() : "GEN";
}

function buildUniqueSku(base: string, existing: Set<string>) {
  let candidate = base;
  let suffix = 1;
  while (existing.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  existing.add(candidate);
  return candidate;
}

function buildDescription(productName: string, brand: string, categoryLabel: string, material?: string) {
  const materialPhrase = material
    ? `${material.toLowerCase()} construction`
    : "premium materials";
  const firstSentence = `The ${productName} features premium ${materialPhrase}, superior comfort, and iconic styling.`;
  const secondSentence = `Designed for everyday wear with excellent durability and attention to detail, this ${categoryLabel} silhouette blends a polished look with functional support for long days on the move.`;
  const thirdSentence = `The carefully tuned fit helps keep feet secure and comfortable while the build quality stands up to extended wear in India’s varied weather.`;
  const bullets = [
    "• Original Box",
    "• Butter Paper",
    "• Extra Shoe Laces",
    "• Keychain",
    "• OG Shoe Bag",
    "• Surprise Gift",
  ].join("\n");
  const closing = "Cash on Delivery available across India. Fast shipping and secure packaging from Grail's Official.";

  let description = `${firstSentence} ${secondSentence} ${thirdSentence}\n\nEvery pair comes with:\n${bullets}\n\n${closing}`;

  const words = description.split(/\s+/).filter(Boolean).length;
  if (words < 120) {
    description = `${firstSentence} ${secondSentence} ${thirdSentence} This premium sneaker is designed to retain its shape and performance through everyday use, giving you confidence from the first step to the last.`;
    description += `\n\nEvery pair comes with:\n${bullets}\n\n${closing}`;
  }
  if (description.split(/\s+/).filter(Boolean).length > 180) {
    description = `${firstSentence} ${secondSentence}\n\nEvery pair comes with:\n${bullets}\n\n${closing}`;
  }

  return description;
}

async function main() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const root = path.resolve(__dirname, "..", ".");
  const env = parseEnvFile(path.join(root, "server", ".env"));
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Set them in server/.env or the shell environment.");
    process.exit(1);
  }

  const restHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };

  async function fetchTable<T>(table: string, select: string, filter?: string) {
    const url = new URL(`${supabaseUrl.replace(/\/+$/, "")}/rest/v1/${table}`);
    url.searchParams.set("select", select);
    if (filter) url.searchParams.set("${filter}", "true");
    const response = await fetch(url.toString(), { headers: restHeaders });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${table}: ${response.status} ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  async function updateRow(table: string, id: string, payload: Record<string, unknown>) {
    const url = new URL(`${supabaseUrl.replace(/\/+$/, "")}/rest/v1/${table}`);
    url.searchParams.set("id", `eq.${id}`);
    const response = await fetch(url.toString(), {
      method: "PATCH",
      headers: {
        ...restHeaders,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`Failed to update ${table}/${id}: ${response.status} ${await response.text()}`);
    }
    const text = await response.text();
    if (!text) return null;
    return JSON.parse(text) as unknown;
  }

  const categories = await fetchTable<CategoryRow>("categories", "id,slug,name");
  const categoryMap = new Map<string, CategoryRow>(categories.map((c) => [c.id, c]));

  const products = await fetchTable<ProductRow>("products", "id,name,slug,sku,description,brand,category_id,material");

  if (!products || !products.length) {
    console.log("No products found.");
    return;
  }

  const allSkus = new Set(products.map((p) => (p.sku || "").toUpperCase()));
  const candidateProducts = products.filter(
    (product) =>
      !product.sku || !product.sku.trim() ||
      !product.description || !product.description.trim()
  );

  if (!candidateProducts.length) {
    console.log("All products already have SKU and description.");
    return;
  }

  const productIds = candidateProducts.map((p) => p.id);
  const sizesData = await fetchTable<ProductSizeRow>("product_sizes", "product_id,size");
  const sizeMap = new Map<string, number[]>();
  sizesData.forEach((sizeRow) => {
    if (!productIds.includes(sizeRow.product_id)) return;
    const sizes = sizeMap.get(sizeRow.product_id) || [];
    sizes.push(sizeRow.size);
    sizeMap.set(sizeRow.product_id, sizes);
  });

  const updates: Array<Partial<ProductRow> & { id: string }> = [];

  for (const product of candidateProducts) {
    const payload: Partial<ProductRow> = {};
    const category = categoryMap.get(product.category_id || "") || null;
    const categorySlug = category ? category.slug : null;
    const categoryLabel = category ? category.name : buildCategoryPart(categorySlug);

    if (!product.sku || !product.sku.trim()) {
      const brandAbbrev = buildBrandAbbrev(product.brand);
      const slugPart = normalizeSlugPart(product.slug);
      const categoryPart = buildCategoryPart(categorySlug);
      const baseSku = `${brandAbbrev}-${slugPart}-${categoryPart}`.replace(/[^A-Z0-9-]/g, "");
      payload.sku = buildUniqueSku(baseSku, allSkus);
    }

    if (!product.description || !product.description.trim()) {
      payload.description = buildDescription(product.name, product.brand, categoryLabel, product.material || undefined);
    }

    if (Object.keys(payload).length) {
      updates.push({ id: product.id, ...payload });
    }
  }

  if (!updates.length) {
    console.log("No updates required.");
    return;
  }

  console.log(`Updating ${updates.length} product(s)...`);

  for (const update of updates) {
    const { id, ...payload } = update;
    await updateRow("products", id, payload);
    console.log(`Updated product ${id} ${payload.sku ? "(sku)" : ""}${payload.sku && payload.description ? " and " : ""}${payload.description ? "(description)" : ""}`);
  }

  console.log(`\n✅ Finished updating ${updates.length} product(s).`);
}

main().catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
