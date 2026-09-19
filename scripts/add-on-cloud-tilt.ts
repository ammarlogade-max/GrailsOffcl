/**
 * ADD PRODUCT SCRIPT: On Cloud Tilt 2.0 Black Ivory
 * 
 * This demonstrates the complete product addition workflow:
 * 1. Create product entry in products table
 * 2. Add images with sort order
 * 3. Add available sizes
 * 4. Add available colors
 * 5. Verify all associations
 * 
 * Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables.
 * 
 * Run with:  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/add-on-cloud-tilt.ts
 */

import { createClient } from "@supabase/supabase-js";
import type { Product } from "../src/data/types";

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.");
  console.error("Example: SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=xxx npx tsx scripts/add-on-cloud-tilt.ts");
  process.exit(1);
}

const supabase = createClient(url, serviceKey);

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function main() {
  try {
    // STEP 1: Get the Running category ID
    console.log("\n1️⃣  FETCHING CATEGORY...");
    const { data: categories, error: catError } = await supabase
      .from("categories")
      .select("id, name")
      .eq("slug", "running")
      .single();
    
    if (catError) {
      console.error("❌ Failed to fetch Running category:", catError.message);
      process.exit(1);
    }
    
    const categoryId = categories.id;
    console.log(`✅ Found Running category: ${categories.name} (ID: ${categoryId})`);

    // STEP 2: Check for duplicate product
    console.log("\n2️⃣  CHECKING FOR DUPLICATE PRODUCT...");
    const slug = slugify("On Cloud Tilt 2.0 Black Ivory");
    const { data: existing, error: dupError } = await supabase
      .from("products")
      .select("id, name")
      .eq("slug", slug)
      .single();
    
    if (existing) {
      console.error(`❌ Product already exists: "${existing.name}" (ID: ${existing.id})`);
      console.error("   Slug:", slug);
      process.exit(1);
    }
    
    if (dupError && dupError.code !== 'PGRST116') { // PGRST116 = no rows returned (expected)
      console.error("❌ Error checking duplicates:", dupError.message);
      process.exit(1);
    }
    
    console.log("✅ No duplicate found");

    // STEP 3: Create Product Entry
    console.log("\n3️⃣  CREATING PRODUCT ENTRY...");
    
    const productData: Product = {
      id: `prod-${Date.now()}`,
      name: "On Cloud Tilt 2.0 Black Ivory",
      slug: slug,
      sku: "UK-ON-1001",
      barcode: "8901234560001",
      categoryId: categoryId,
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
        "46% off MRP for a limited time"
      ],
      specifications: {
        Material: "Engineered Mesh + TPU",
        Sole: "Rubber",
        Closure: "Lace-Up",
        Weight: "280g",
        "Country of Origin": "India"
      },
      shippingInfo: "Ships in 2-3 business days.",
      returnPolicy: "7-day easy return & exchange policy.",
      price: 3699,
      originalPrice: 6999,
      images: [], // Will be populated from product_images table
      availableSizes: [7, 8, 9, 10, 11],
      availableColors: [
        { name: "Black/Ivory", hex: "#1a1a1a" }
      ],
      material: "Engineered Mesh + TPU",
      weight: 280,
      status: "published",
      featured: false,
      trending: false,
      bestSeller: false,
      newArrival: true,
      stock: 25,
      lowStockThreshold: 10,
      seoTitle: "Buy On Cloud Tilt 2.0 Black Ivory Online | Grail's Official",
      seoDescription: "Shop the On Cloud Tilt 2.0 Black Ivory at ₹3,699. Premium quality, COD available, 7-day returns.",
      seoKeywords: "On, Cloud Tilt 2.0, sneakers, shoes online india",
      sortOrder: 999,
      numReviews: 0,
      avgRating: 0,
      totalSold: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { data: product, error: prodError } = await supabase
      .from("products")
      .insert({
        name: productData.name,
        slug: productData.slug,
        sku: productData.sku,
        barcode: productData.barcode,
        category_id: productData.categoryId,
        brand: productData.brand,
        description: productData.description,
        highlights: productData.highlights,
        specifications: productData.specifications,
        shipping_info: productData.shippingInfo,
        return_policy: productData.returnPolicy,
        price: productData.price,
        original_price: productData.originalPrice,
        material: productData.material,
        weight: productData.weight,
        status: productData.status,
        featured: productData.featured,
        trending: productData.trending,
        best_seller: productData.bestSeller,
        new_arrival: productData.newArrival,
        stock: productData.stock,
        low_stock_threshold: productData.lowStockThreshold,
        seo_title: productData.seoTitle,
        seo_description: productData.seoDescription,
        seo_keywords: productData.seoKeywords,
        sort_order: productData.sortOrder,
      })
      .select("id")
      .single();

    if (prodError) {
      console.error("❌ Failed to create product:", prodError.message);
      process.exit(1);
    }

    const productId = product.id;
    console.log(`✅ Product created with ID: ${productId}`);
    console.log(`   Name: ${productData.name}`);
    console.log(`   Price: ₹${productData.price}`);
    console.log(`   SKU: ${productData.sku}`);

    // STEP 4: Add Product Images
    console.log("\n4️⃣  ADDING PRODUCT IMAGES...");
    
    // NOTE: Image URLs should be from Supabase Storage after upload
    // For demonstration, these would be replaced with actual uploaded image URLs
    const imageUrls = [
      "https://example-placeholder.supabase.co/storage/v1/object/public/products/on-cloud-tilt-image-1.jpg", // Featured image
      "https://example-placeholder.supabase.co/storage/v1/object/public/products/on-cloud-tilt-image-2.jpg",
      "https://example-placeholder.supabase.co/storage/v1/object/public/products/on-cloud-tilt-image-3.jpg",
      "https://example-placeholder.supabase.co/storage/v1/object/public/products/on-cloud-tilt-image-4.jpg",
    ];

    const imageInserts = imageUrls.map((url, index) => ({
      product_id: productId,
      url: url,
      sort_order: index,
    }));

    const { error: imgError } = await supabase
      .from("product_images")
      .insert(imageInserts);

    if (imgError) {
      console.error("❌ Failed to add images:", imgError.message);
      process.exit(1);
    }

    console.log(`✅ Added ${imageInserts.length} images`);
    imageInserts.forEach((img, i) => {
      console.log(`   [${i}] ${img.url}`);
    });

    // STEP 5: Add Available Sizes
    console.log("\n5️⃣  ADDING AVAILABLE SIZES...");
    
    const sizeInserts = productData.availableSizes.map((size) => ({
      product_id: productId,
      size: size.toString(),
    }));

    const { error: sizeError } = await supabase
      .from("product_sizes")
      .insert(sizeInserts);

    if (sizeError) {
      console.error("❌ Failed to add sizes:", sizeError.message);
      process.exit(1);
    }

    console.log(`✅ Added ${sizeInserts.length} sizes: ${productData.availableSizes.join(", ")}`);

    // STEP 6: Add Colors
    console.log("\n6️⃣  ADDING COLOR VARIANTS...");
    
    const colorInserts = productData.availableColors.map((color, index) => ({
      product_id: productId,
      name: color.name,
      hex: color.hex,
      sort_order: index,
    }));

    const { error: colorError } = await supabase
      .from("product_colors")
      .insert(colorInserts);

    if (colorError) {
      console.error("❌ Failed to add colors:", colorError.message);
      process.exit(1);
    }

    console.log(`✅ Added ${colorInserts.length} color(s):`);
    colorInserts.forEach((c) => {
      console.log(`   • ${c.name} (${c.hex})`);
    });

    // STEP 7: Verification
    console.log("\n7️⃣  VERIFICATION...");
    
    const { data: verifyProduct, error: verifyError } = await supabase
      .from("products")
      .select("*, product_images(*), product_sizes(*), product_colors(*)")
      .eq("id", productId)
      .single();

    if (verifyError) {
      console.error("❌ Verification failed:", verifyError.message);
      process.exit(1);
    }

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
    console.log(`   Images: ${verifyProduct.product_images?.length || 0}`);
    console.log(`   Sizes: ${verifyProduct.product_sizes?.length || 0}`);
    console.log(`   Colors: ${verifyProduct.product_colors?.length || 0}`);

    console.log("\n✅ PRODUCT ADDITION COMPLETE!");
    console.log(`\n📦 Product URL: https://www.grailsofficial.in/product/${verifyProduct.slug}`);

  } catch (error) {
    console.error("❌ Unexpected error:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main();
