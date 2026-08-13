import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type ProductRow = {
  id: string;
  name: string;
  description?: string | null;
};

type ReportSample = {
  id: string;
  name: string;
  before: string | null;
  after: string;
  reason: "blank" | "html_tags" | "standardized_spacing";
};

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
      if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      return { ...env, [key]: value };
    }, {} as Record<string, string>);
}

function hasDescription(product: ProductRow) {
  return Boolean(product.description && product.description.trim());
}

function hasLiteralHtmlTags(product: ProductRow) {
  return Boolean(product.description && (/<\/?(p|ul|ol|li)\b/i.test(product.description) || /&lt;\/?(p|ul|ol|li)\b/i.test(product.description)));
}

function hasStandardizedDescription(product: ProductRow) {
  const description = product.description || "";
  return (
    description.includes("features premium materials, superior comfort, and iconic styling.") &&
    description.includes("Every pair comes with:") &&
    description.includes("Original Box") &&
    description.includes("Fast shipping and secure packaging from Grail's Official.")
  );
}

function buildStandardDescription(productName: string) {
  const name = productName.trim();
  return `The ${name} features premium materials, superior comfort, and iconic styling. Designed for everyday wear with excellent durability and attention to detail. This premium sneaker combines a polished look with reliable support for long days on the move. The carefully crafted construction helps keep feet secure and comfortable while maintaining shape and performance through everyday use.

Every pair comes with:
• Original Box
• Butter Paper
• Extra Shoe Laces
• Keychain
• OG Shoe Bag
• Surprise Gift

Cash on Delivery available across India. Fast shipping and secure packaging from Grail's Official.`;
}

async function main() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const root = path.resolve(__dirname, "..");
  const env = parseEnvFile(path.join(root, "server", ".env"));
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Set them in server/.env or the shell environment.");
    process.exit(1);
  }

  const baseUrl = supabaseUrl.replace(/\/+$/, "");
  const restHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };

  async function fetchProducts() {
    const products: ProductRow[] = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const to = from + pageSize - 1;
      const url = new URL(`${baseUrl}/rest/v1/products`);
      url.searchParams.set("select", "id,name,description");
      url.searchParams.set("order", "created_at.asc");
      const response = await fetch(url.toString(), {
        headers: {
          ...restHeaders,
          Range: `${from}-${to}`,
        },
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch products: ${response.status} ${await response.text()}`);
      }
      const batch = (await response.json()) as ProductRow[];
      products.push(...batch);
      if (batch.length < pageSize) return products;
    }
  }

  async function updateDescription(id: string, description: string) {
    const checkUrl = new URL(`${baseUrl}/rest/v1/products`);
    checkUrl.searchParams.set("select", "id,name,description");
    checkUrl.searchParams.set("id", `eq.${id}`);
    const checkResponse = await fetch(checkUrl.toString(), { headers: restHeaders });
    if (!checkResponse.ok) {
      throw new Error(`Failed to re-check product ${id}: ${checkResponse.status} ${await checkResponse.text()}`);
    }
    const currentRows = (await checkResponse.json()) as ProductRow[];
    const current = currentRows[0];
    if (!current || (hasDescription(current) && !hasLiteralHtmlTags(current) && !hasStandardizedDescription(current))) return [];

    const url = new URL(`${baseUrl}/rest/v1/products`);
    url.searchParams.set("id", `eq.${id}`);
    const response = await fetch(url.toString(), {
      method: "PATCH",
      headers: {
        ...restHeaders,
        Prefer: "return=representation",
      },
      body: JSON.stringify({ description }),
    });
    if (!response.ok) {
      throw new Error(`Failed to update product ${id}: ${response.status} ${await response.text()}`);
    }
    return (await response.json()) as ProductRow[];
  }

  const products = await fetchProducts();
  let added = 0;
  let repaired = 0;
  let skipped = 0;
  let sample: ReportSample | null = null;

  for (const product of products) {
    const needsRepair = hasLiteralHtmlTags(product);
    const needsSpacingFix = !needsRepair && hasStandardizedDescription(product);
    const isBlank = !hasDescription(product);

    if (!isBlank && !needsRepair && !needsSpacingFix) {
      skipped += 1;
      continue;
    }

    const before = product.description ?? null;
    const after = buildStandardDescription(product.name);
    const updated = await updateDescription(product.id, after);
    if (updated.length) {
      if (isBlank) added += 1;
      else repaired += 1;
      if (!sample) {
        sample = { id: product.id, name: product.name, before, after, reason: isBlank ? "blank" : needsRepair ? "html_tags" : "standardized_spacing" };
      }
    } else {
      skipped += 1;
    }
  }

  console.log(`Total products scanned: ${products.length}`);
  console.log(`Total descriptions added: ${added}`);
  console.log(`Total descriptions repaired: ${repaired}`);
  console.log(`Total products skipped: ${skipped}`);
  if (sample) {
    console.log("Sample before/after record:");
    console.log(JSON.stringify(sample, null, 2));
  } else {
    console.log("Sample before/after record: none, because no blank descriptions were found.");
  }
}

main().catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
