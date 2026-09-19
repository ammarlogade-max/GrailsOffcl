#!/usr/bin/env node
/**
 * UPDATE PRODUCT CATEGORY
 */

const SUPABASE_URL = "https://jpbjjwuqvnzojynnawew.supabase.co";
const SERVICE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpwYmpqd3Vxdm56b2p5bm5hd2V3Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NTQ4MzM1OCwiZXhwIjoyMTAxMDU5MzU4fQ.dg-MjETkrazXiD7Oomco30c0-ccNj65DtZaWIEoJhHE";

const headers = {
  "Authorization": `Bearer ${SERVICE_KEY}`,
  "apikey": SERVICE_KEY,
  "Content-Type": "application/json",
  "Prefer": "return=representation",
};

async function apiRequest(method, endpoint, body = null) {
  const url = `${SUPABASE_URL}/rest/v1/${endpoint}`;
  const options = { method, headers };
  if (body) options.body = JSON.stringify(body);
  
  const res = await fetch(url, options);
  const text = await res.text();
  
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (e) {
    data = text;
  }
  
  if (!res.ok) {
    console.error("ERROR:", res.status, data);
    throw new Error(`${res.status}: ${JSON.stringify(data)}`);
  }
  
  return data || [];
}

async function main() {
  try {
    console.log("\n📦 UPDATING PRODUCT CATEGORY\n");

    // Get ONCLOUD category
    console.log("Finding ONCLOUD category...");
    const cats = await apiRequest("GET", "categories?slug=eq.oncloud&select=id,name");
    const oncloudId = cats[0]?.id;
    console.log(`✅ Found ONCLOUD category: ${oncloudId}`);

    // Update product
    console.log("\nUpdating product category...");
    const updateRes = await apiRequest(
      "PATCH", 
      "products?id=eq.5eee447b-7cf0-47d6-a124-934b93d5fe94",
      { category_id: oncloudId }
    );
    console.log(`✅ Product category updated to ONCLOUD`);

    // Verify
    const verify = await apiRequest("GET", "products?id=eq.5eee447b-7cf0-47d6-a124-934b93d5fe94&select=id,name,category_id");
    const cat = await apiRequest("GET", `categories?id=eq.${verify[0].category_id}&select=name`);
    console.log(`\n✅ Product category is now: ${cat[0]?.name}`);
    
  } catch (error) {
    console.error("ERROR:", error.message);
    process.exit(1);
  }
}

main();
