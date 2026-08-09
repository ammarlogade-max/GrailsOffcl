import { readFileSync } from "node:fs";
import path from "node:path";

type Env = Record<string, string>;

function parseEnvFile(filePath: string): Env {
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
    }, {} as Env);
}

async function main() {
  const root = path.resolve(process.cwd());
  const env = parseEnvFile(path.join(root, "server", ".env"));
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  const url = supabaseUrl.replace(/\/+$/, "");
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };

  const response = await fetch(`${url}/rest/v1/products?select=id,sku,description`, { headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch products: ${response.status} ${await response.text()}`);
  }
  const products = (await response.json()) as Array<{ id: string; sku?: string | null; description?: string | null }>;
  const blankSku = products.filter((p) => !p.sku || !p.sku.trim()).length;
  const blankDescription = products.filter((p) => !p.description || !p.description.trim()).length;
  console.log(`products: ${products.length}`);
  console.log(`blankSku: ${blankSku}`);
  console.log(`blankDescription: ${blankDescription}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
