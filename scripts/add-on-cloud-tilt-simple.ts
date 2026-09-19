/**
 * ADD PRODUCT SCRIPT (SIMPLIFIED): On Cloud Tilt 2.0 Black Ivory
 * 
 * Uses REST API only (no Realtime/WebSocket)
 * Compatible with Node.js 20
 * 
 * Run with:  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/add-on-cloud-tilt-simple.ts
 */

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.");
  console.error("Example: SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=xxx npx tsx scripts/add-on-cloud-tilt-simple.ts");
  process.exit(1);
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function apiCall(method: string, table: string, body?: any, filters?: Record<string, any>) {
  const headers = {
    "Authorization": `Bearer ${serviceKey}`,
    "apikey": serviceKey,
    "Content-Type": "application/json",
  };

  let endpoint = `${url}/rest/v1/${table}`;
  const params = new URLSearchParams();
  
  if (filters) {
    Object.entries(filters).forEach(([k, v]) => {
      params.append(k, `eq.${v}`);
    });
  }
  
  if (method === "GET") {
    params.append("select", "*");
  }
  
  const queryString = params.toString();
  if (queryString) {
    endpoint += `?${queryString}`;
  }

  const options: RequestInit = {
    method,
    headers,
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  console.log(`   [DEBUG] Calling: ${method} ${endpoint}`);
  const response = await fetch(endpoint, options);
  const data = await response.json();

  console.log(`   [DEBUG] Response status: ${response.status}`);
  
  if (!response.ok) {
    console.error(`API Error Response:`, data);
    throw new Error(`API Error: ${response.status} - ${JSON.stringify(data)}`);
  }

  return data;
}

async function main() {
  try {
    // STEP 1: Get the Running category ID
    console.log("\n1️⃣  FETCHING CATEGORY...");
    console.log(`   URL: ${url}/rest/v1/categories?slug=eq.running&select=*`);
    const categoriesResponse = await apiCall("GET", "categories", undefined, { slug: "running" });
    
    console.log("   Response:", JSON.stringify(categoriesResponse, null, 2));
    if (!Array.isArray(categoriesResponse) || categoriesResponse.length === 0) {
      console.error("❌ Failed to fetch Running category");
      process.exit(1);
    }
    
    const categoryId = categoriesResponse[0].id;
    console.log(`✅ Found Running category: ${categoriesResponse[0].name} (ID: ${categoryId})`);

    // STEP 2: Check for duplicate product
    console.log("\n2️⃣  CHECKING FOR DUPLICATE PRODUCT...");
    const slug = slugify("On Cloud Tilt 2.0 Black Ivory");
    const existingResponse = await apiCall("GET", "products", undefined, { slug: slug });
    
    if (Array.isArray(existingResponse) && existingResponse.length > 0) {
      console.error(`❌ Product already exists: "${existingResponse[0].name}" (ID: ${existingResponse[0].id})`);
      console.error("   Slug:", slug);
      process.exit(1);
    }
    
    console.log("✅ No duplicate found");

    // STEP 3: Create Product Entry
    console.log("\n3️⃣  CREATING PRODUCT ENTRY...");
    
    const productData = {
      name: "On Cloud Tilt 2.0 Black Ivory",
      slug: slug,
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
      highlights: [
        "Premium quality materials, true to original silhouette",
        "Runs true to size — order your usual UK size",
        "Cushioned insole for all-day comfort",
        "47% off MRP for a limited time"
      ],
      specifications: {
        Material: "Engineered Mesh + TPU",
        Sole: "Rubber",
        Closure: "Lace-Up",
        Weight: "280g",
        "Country of Origin": "India"
      },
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

    const productResponse = await apiCall("POST", "products", productData);
    const productId = productResponse[0]?.id || productResponse?.id;

    if (!productId) {
      console.error("❌ Failed to get product ID from response:", productResponse);
      process.exit(1);
    }

    console.log(`✅ Product created with ID: ${productId}`);
    console.log(`   Name: ${productData.name}`);
    console.log(`   Price: ₹${productData.price}`);
    console.log(`   SKU: ${productData.sku}`);

    // STEP 4: Add Product Images
    console.log("\n4️⃣  ADDING PRODUCT IMAGES...");
    
    // NOTE: Image URLs should be from Supabase Storage after upload
    // For demonstration, these would be replaced with actual uploaded image URLs
    const imageUrls = [
      "https://example-placeholder.supabase.co/storage/v1/object/public/products/on-cloud-tilt-image-1.jpg",
      "https://example-placeholder.supabase.co/storage/v1/object/public/products/on-cloud-tilt-image-2.jpg",
      "https://example-placeholder.supabase.co/storage/v1/object/public/products/on-cloud-tilt-image-3.jpg",
      "https://example-placeholder.supabase.co/storage/v1/object/public/products/on-cloud-tilt-image-4.jpg",
    ];

    const imageInserts = imageUrls.map((url, index) => ({
      product_id: productId,
      url: url,
      sort_order: index,
    }));

    await apiCall("POST", "product_images", imageInserts);
    console.log(`✅ Added ${imageInserts.length} images`);

    // STEP 5: Add Available Sizes
    console.log("\n5️⃣  ADDING AVAILABLE SIZES...");
    
    const sizes = [7, 8, 9, 10, 11];
    const sizeInserts = sizes.map((size) => ({
      product_id: productId,
      size: size.toString(),
    }));

    await apiCall("POST", "product_sizes", sizeInserts);
    console.log(`✅ Added ${sizeInserts.length} sizes: ${sizes.join(", ")}`);

    // STEP 6: Add Colors
    console.log("\n6️⃣  ADDING COLOR VARIANTS...");
    
    const colorInserts = [
      {
        product_id: productId,
        name: "Black/Ivory",
        hex: "#1a1a1a",
        sort_order: 0,
      }
    ];

    await apiCall("POST", "product_colors", colorInserts);
    console.log(`✅ Added ${colorInserts.length} color(s):`);
    colorInserts.forEach((c) => {
      console.log(`   • ${c.name} (${c.hex})`);
    });

    // STEP 7: Verification
    console.log("\n7️⃣  VERIFICATION...");
    
    const verifyResponse = await apiCall("GET", "products", undefined, { id: productId });
    const verifyProduct = Array.isArray(verifyResponse) ? verifyResponse[0] : verifyResponse;

    console.log("✅ Product successfully added to database:");
    console.log(`   ID: ${verifyProduct.id}`);
    console.log(`   Name: ${verifyProduct.name}`);
    console.log(`   Slug: ${verifyProduct.slug}`);
    console.log(`   Brand: ${verifyProduct.brand}`);
    console.log(`   Category ID: ${verifyProduct.category_id}`);
    console.log(`   Price: ₹${verifyProduct.price}`);
    console.log(`   Original Price: ₹${verifyProduct.original_price}`);
    console.log(`   Status: ${verifyProduct.status}`);
    console.log(`   Stock: ${verifyProduct.stock}`);

    console.log("\n✅ PRODUCT ADDITION COMPLETE!");
    console.log(`\n📦 Product URL: https://www.grailsofficial.in/product/${verifyProduct.slug}`);

  } catch (error) {
    console.error("❌ Error:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main();
