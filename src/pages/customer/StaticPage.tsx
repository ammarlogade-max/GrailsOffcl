import { Link, useLocation } from "react-router-dom";
import { useCMSStore, type StoreSettings } from "../../store/cmsStore";
import { useSEO } from "../../lib/useSEO";

type StaticSection = {
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
};

type StaticPageContent = {
  title: string;
  description: string;
  sections: StaticSection[];
};

function supportLine(settings: StoreSettings) {
  const supportEmail = settings.supportEmail || "grailsoffcl@gmail.com";
  const supportPhone = settings.supportPhone || "8446088292";
  const parts = [
    supportEmail ? `email ${supportEmail}` : "",
    supportPhone ? `call ${supportPhone}` : "",
  ].filter(Boolean);

  return parts.length ? parts.join(", or ") : "use our official support channel";
}

function pages(): Record<string, StaticPageContent> {
  const brand = "Grails Official";
  const email = "grailsoffcl@gmail.com";
  const phone = "8446088292";

  return {
    "/about": {
      title: "About Grails Official",
      description: `Learn more about ${brand}, our sneaker standards, and our shopping experience.`,
      sections: [
        {
          paragraphs: [
            "At Grails Official, sneakers are more than footwear - they are a part of personal style, culture, and self-expression.",
            "We focus on bringing a carefully curated collection of premium-quality sneakers and streetwear-inspired products designed for sneaker enthusiasts across India.",
            "Our collection is built around style, comfort, and quality. Instead of chasing every trend, we carefully select products that offer the perfect balance of design, durability, and everyday wearability.",
          ],
        },
        {
          heading: "Quality And Experience",
          paragraphs: [
            "Every product undergoes a quality inspection before dispatch to ensure consistency and customer satisfaction.",
            "We believe shopping should be simple, transparent, and reliable. From browsing to delivery, our goal is to provide a smooth experience that customers can trust.",
            "Whether you're looking for iconic sneaker silhouettes, everyday essentials, or the latest trends, Grails Official is committed to helping you find products that match your style and confidence.",
            "Find your style with Grails Official.",
          ],
        },
      ],
    },
    "/contact": {
      title: "Contact Us",
      description: `Contact ${brand} for order, product, delivery, and support questions.`,
      sections: [
        {
          heading: "Contact Information",
          paragraphs: [
            "Grails Official",
            `Email: ${email}`,
            `Phone: ${phone}`,
            "Location: Adajan, Surat, Gujarat, India",
          ],
        },
        {
          heading: "Customer Support",
          paragraphs: [
            "For order updates, product inquiries, and support requests, customers may contact us through email or phone during business hours.",
          ],
        },
      ],
    },
    "/cash-on-delivery": {
      title: "Cash On Delivery",
      description: `Read how Cash on Delivery orders work at ${brand}.`,
      sections: [
        {
          paragraphs: [
            "At Grails Official, we offer Cash on Delivery on eligible orders across India.",
            "To maintain a reliable ordering process and reduce fake orders, certain orders may require confirmation before dispatch.",
            "Customers are requested to place COD orders only when they intend to accept the delivery.",
            "For faster processing and quicker dispatch, prepaid orders are recommended.",
            "COD availability may vary depending on delivery location and courier serviceability.",
          ],
        },
        {
          heading: "COD Support",
          paragraphs: [
            "For support regarding COD orders, contact:",
            email,
            phone,
          ],
        },
      ],
    },
    "/returns": {
      title: "Returns And Exchange",
      description: `Read the return and exchange policy for ${brand}.`,
      sections: [
        {
          paragraphs: [
            `${brand} follows a strict quality check process before dispatch. We also offer a clear cancellation and return policy for eligible orders where items are damaged, incorrect, or not as described.`,
            "If you need to cancel or return an item, our support team will guide you through the process and confirm eligibility based on the product condition and order status.",
          ],
        },
        {
          heading: "Return Eligibility",
          bullets: [
            "The issue should be reported within 48 hours of delivery.",
            "The product must be unused, unworn, undamaged, and in original condition unless it arrived damaged or incorrect.",
            "Original packaging, tags, accessories, box, and labels should be intact when possible.",
            "A complete unboxing video may be requested for verification when needed.",
            "Every return or exchange request is reviewed after proper inspection.",
          ],
        },
        {
          heading: "Process For Returns And Exchanges",
          bullets: [
            "If approved, customers may need to self-ship the product back, as reverse pickup may not always be available.",
            "The product must be packed securely in the same condition as received.",
            "Returns and exchanges are processed only after the returned product passes inspection.",
            "Replacement or refund is provided based on item eligibility and availability.",
          ],
        },
        {
          heading: "Important Conditions",
          bullets: [
            "Returns are accepted for eligible products according to our cancellation and return policy.",
            "Exchange is allowed once per order for eligible items.",
            "If the product is found used, damaged, or tampered with after delivery, the return may be rejected or adjusted.",
            "For watches and similar products, removal of protective plastic or signs of use may affect eligibility.",
            "Shipping charges for sending the product back may be borne by the customer unless otherwise agreed with support.",
            "Refunds are issued as per the return policy and applicable laws.",
          ],
        },
      ],
    },
    "/privacy-policy": {
      title: "Privacy Policy",
      description: `Read how ${brand} collects, uses, and protects customer information.`,
      sections: [
        {
          heading: "Information We Collect",
          bullets: ["Name", "Email", "Phone Number", "Shipping Address", "Order Information"],
        },
        {
          heading: "How We Use Data",
          bullets: [
            "Order processing",
            "Customer support",
            "Fraud prevention",
            "Website improvements",
          ],
        },
        {
          heading: "Payment Security",
          paragraphs: [
            "Grails Official does not store payment card details.",
            "Payments are processed through secure third-party providers.",
          ],
        },
        {
          heading: "Cookies And Analytics",
          paragraphs: [
            "The website may use cookies and analytics tools to improve user experience and measure traffic.",
          ],
        },
        {
          heading: "Data Sharing",
          paragraphs: [
            "Customer data is only shared with payment providers and delivery partners when required to complete an order.",
            "Customer information is never sold to third parties.",
          ],
        },
        {
          heading: "Contact",
          paragraphs: [
            email,
            phone,
          ],
        },
      ],
    },
    "/terms": {
      title: "Terms And Conditions",
      description: `Read the terms and conditions for shopping with ${brand}.`,
      sections: [
        {
          paragraphs: [
            `Welcome to ${brand}. By placing an order with us, you agree to the following terms and conditions. Please read them carefully before making a purchase.`,
          ],
        },
        {
          heading: "Product Information And Quality",
          bullets: [
            "Products are quality checked before dispatch.",
            "Minor variations may occur due to lighting and photography.",
            "Product images are for representation purposes.",
          ],
        },
        {
          heading: "Payment And Orders",
          bullets: [
            "Orders must be confirmed before processing.",
            "Grails Official reserves the right to cancel suspicious or fraudulent orders.",
            "Incorrect pricing due to technical errors may be cancelled and refunded.",
          ],
        },
        {
          heading: "Shipping And Delivery",
          bullets: [
            "Delivery timelines are estimates.",
            "Delays caused by courier companies are outside our control.",
          ],
        },
        {
          heading: "Limitation Of Liability",
          paragraphs: [
            "Grails Official's liability is limited to the amount paid for the product.",
          ],
        },
        {
          heading: "Policy Updates",
          paragraphs: [
            "Grails Official may update policies without prior notice.",
          ],
        },
        {
          heading: "Contact And Support",
          paragraphs: [
            `Email: ${email}`,
            `Phone: ${phone}`,
            "Location: Adajan, Surat, Gujarat",
          ],
        },
        {
          heading: "Warranty Disclaimer",
          paragraphs: [
            "Grails Official does not provide manufacturer warranties unless explicitly mentioned on the product page.",
            "Products are quality checked before dispatch.",
          ],
        },
      ],
    },
    "/shipping-policy": {
      title: "Shipping Policy",
      description: `Read shipping timelines, delivery coverage, and delivery terms for ${brand}.`,
      sections: [
        {
          paragraphs: [
            "Grails Official ships products across India.",
          ],
        },
        {
          heading: "Processing Time",
          paragraphs: [
            "Orders are typically processed within 1-3 business days.",
          ],
        },
        {
          heading: "Delivery Time",
          paragraphs: [
            "Metro Cities: 3-7 business days",
            "Other Locations: 5-10 business days",
          ],
        },
        {
          heading: "Delays",
          paragraphs: [
            "Delivery timelines may vary due to courier delays, weather conditions, public holidays, or other external factors.",
          ],
        },
        {
          heading: "Shipping Charges",
          paragraphs: [
            "Any applicable shipping charges will be displayed during checkout.",
          ],
        },
        {
          heading: "Support",
          paragraphs: [
            email,
            phone,
          ],
        },
      ],
    },
  };
}

export default function StaticPage() {
  const location = useLocation();
  const settings = useCMSStore((s) => s.settings);
  const brand = "Grails Official";
  const pagePath = location.pathname === "/cod" ? "/cash-on-delivery" : location.pathname;
  const allPages = pages();
  const page = allPages[pagePath] ?? allPages["/about"];

  useSEO({
    title: page.title,
    description: page.description,
    path: pagePath,
  });

  return (
    <div className="bg-[#0B0B0B] px-4 py-14 text-[#D1D5DB] sm:px-6 sm:py-20">
      <div className="mx-auto max-w-[900px]">
        <div className="space-y-5">
          <p className="font-label text-sm uppercase tracking-wider text-[var(--color-primary)]">{brand}</p>
          <h1 className="font-display text-4xl text-white sm:text-5xl">{page.title}</h1>
          <p className="max-w-3xl text-base leading-8 text-[#9CA3AF] sm:text-lg">{page.description}</p>
        </div>

        <div className="mt-12 space-y-12 text-base leading-8 text-[#D1D5DB] sm:text-lg">
          {page.sections.map((section, index) => (
            <section key={`${section.heading ?? "section"}-${index}`} className="space-y-5">
              {section.heading && <h2 className="font-display text-2xl text-white sm:text-3xl">{section.heading}</h2>}
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {section.bullets && (
                <ul className="list-disc space-y-3 pl-5 marker:text-[var(--color-primary)]">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <div className="mt-12 rounded-lg border border-white/10 bg-white/[0.04] p-5 text-sm text-[#9CA3AF]">
          <p className="font-medium text-white">Need help?</p>
          <p className="mt-2">For questions about this page, please {supportLine(settings)}.</p>
          <Link to="/faq" className="mt-4 inline-flex font-medium text-[var(--color-primary)]">
            Visit FAQs
          </Link>
        </div>
      </div>
    </div>
  );
}
