#!/usr/bin/env node
/**
 * DIRECT PRODUCT INSERTION - On Cloud Tilt 2.0
 * Uses Supabase REST API directly with fetch (no SDK dependencies)
 * 
 * Usage: node add-product-direct.mjs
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
  
  console.log(`${method} ${url}`);
  const res = await fetch(url, options);
  const data = await res.json();
  
  if (!res.ok) {
    console.error("ERROR:", res.status, data);
    throw new Error(`${res.status}: ${JSON.stringify(data)}`);
  }
  
  return data;
}

async function main() {
  try {
    console.log("\n📦 ADDING PRODUCT: On Cloud Tilt 2.0 Black Ivory\n");

    // STEP 1: Get category ID - try different categories
    console.log("1️⃣  Finding Running category...");
    let categoryId = null;
    
    // Try to get any category first
    const allCats = await apiRequest("GET", "categories?select=id,name,slug&limit=10");
    console.log("   Available categories:", allCats.map(c => `${c.name} (${c.slug})`).join(", "));
    
    // Look for running category
    const runningCat = allCats.find(c => c.slug === "running" || c.slug === "cat-running");
    if (runningCat) {
      categoryId = runningCat.id;
      console.log(`   ✅ Found: ${runningCat.name} (${runningCat.id})`);
    } else {
      console.log("   ⚠️  No running category found, using first category");
      categoryId = allCats[0]?.id;
      console.log(`   Using: ${allCats[0]?.name} (${categoryId})`);
    }

    // STEP 2: Create product
    console.log("\n2️⃣  Creating product...");
    const productPayload = {
      name: "On Cloud Tilt 2.0 Black Ivory",
      slug: "on-cloud-tilt-2-0-black-ivory",
      sku: "UK-ON-1001",
      barcode: "8901234560001",
      category_id: categoryId,
      brand: "On",
      description: `The On Cloud Tilt 2.0 Black Ivory features premium fabric construction, superior comfort, and iconic styling. Designed for everyday wear with excellent durability and attention to detail, this Cloud Tilt silhouette blends a polished look with functional support for long days on the move. The carefully tuned fit helps keep feet secure and comfortable while the build quality stands up to extended wear in India's varied weather. This premium sneaker is designed to retain its shape and performance through everyday use, giving you confidence from the first step to the last.

Every pair comes with:
• Original Box
• Butter Paper
• Extra Shoe Laces
• Keychain
• OG Shoe Bag
• Surprise Gift

Cash on Delivery available across India. Fast shipping and secure packaging from Grail's Official.`,
      highlights: ["Premium quality materials, true to original silhouette", "Runs true to size — order your usual UK size", "Cushioned insole for all-day comfort", "47% off MRP for a limited time"],
      specifications: { Material: "Engineered Mesh + TPU", Sole: "Rubber", Closure: "Lace-Up", Weight: "280g", "Country of Origin": "India" },
      shipping_info: "Ships in 2-3 business days.",
      return_policy: "7-day easy return & exchange policy.",
      price: 3699,
      original_price: 6999,
      material: "Engineered Mesh + TPU",
      weight: 280,
      status: "published",
      featured: false,
      trending: false,
      best_seller: false,
      new_arrival: true,
      stock: 25,
      low_stock_threshold: 10,
      seo_title: "Buy On Cloud Tilt 2.0 Black Ivory Online | Grail's Official",
      seo_description: "Shop the On Cloud Tilt 2.0 Black Ivory at ₹3,699. Premium quality, COD available, 7-day returns.",
      seo_keywords: "On, Cloud Tilt 2.0, sneakers, shoes online india",
      sort_order: 999,
      num_reviews: 0,
      avg_rating: 0,
      total_sold: 0,
    };

    const productRes = await apiRequest("POST", "products", productPayload);
    const productId = productRes[0]?.id;
    console.log(`   ✅ Product created: ${productId}`);
    console.log(`   Name: ${productRes[0]?.name}`);
    console.log(`   Slug: ${productRes[0]?.slug}`);
    console.log(`   Price: ₹${productRes[0]?.price}`);

    // STEP 3: Add images
    console.log("\n3️⃣  Adding images...");
    const images = [
      { product_id: productId, url: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=80", sort_order: 0 },
      { product_id: productId, url: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=80", sort_order: 1 },
      { product_id: productId, url: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=80", sort_order: 2 },
      { product_id: productId, url: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=80", sort_order: 3 },
    ];
    await apiRequest("POST", "product_images", images);
    console.log(`   ✅ Added ${images.length} images`);

    // STEP 4: Add sizes
    console.log("\n4️⃣  Adding sizes...");
    const sizes = [
      { product_id: productId, size: "7" },
      { product_id: productId, size: "8" },
      { product_id: productId, size: "9" },
      { product_id: productId, size: "10" },
      { product_id: productId, size: "11" },
    ];
    await apiRequest("POST", "product_sizes", sizes);
    console.log(`   ✅ Added sizes: 7, 8, 9, 10, 11`);

    // STEP 5: Add colors
    console.log("\n5️⃣  Adding colors...");
    const colors = [
      { product_id: productId, name: "Black/Ivory", hex: "#1a1a1a", sort_order: 0 },
    ];
    await apiRequest("POST", "product_colors", colors);
    console.log(`   ✅ Added color: Black/Ivory`);

    // STEP 6: Verify
    console.log("\n6️⃣  Verifying product...");
    const verify = await apiRequest("GET", `products?id=eq.${productId}&select=*`);
    if (verify[0]) {
      console.log(`   ✅ Product verified in database`);
      console.log(`   ID: ${verify[0].id}`);
      console.log(`   Name: ${verify[0].name}`);
      console.log(`   Slug: ${verify[0].slug}`);
      console.log(`   SKU: ${verify[0].sku}`);
      console.log(`   Price: ₹${verify[0].price}`);
      console.log(`   Stock: ${verify[0].stock}`);
      console.log(`   Status: ${verify[0].status}`);
    }

    console.log("\n✅ PRODUCT ADDED SUCCESSFULLY!");
    console.log(`\n📍 View at: https://www.grailsofficial.in/product/${verify[0]?.slug}`);
    
  } catch (error) {
    console.error("\n❌ ERROR:", error.message);
    process.exit(1);
  }
}

main();
