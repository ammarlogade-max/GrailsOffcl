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
  const parts = [
    settings.supportEmail ? `email ${settings.supportEmail}` : "",
    settings.supportPhone ? `call ${settings.supportPhone}` : "",
    settings.whatsappNumber ? `WhatsApp ${settings.whatsappNumber}` : "",
  ].filter(Boolean);

  return parts.length ? parts.join(", or ") : "use our official support channel";
}

function pages(settings: StoreSettings): Record<string, StaticPageContent> {
  const brand = settings.brandName || "our store";

  return {
    "/about": {
      title: "About Us",
      description: `Learn more about ${brand}, our product standards, and our shopping experience.`,
      sections: [
        {
          paragraphs: [
            `${brand} focuses on carefully selected fashion and lifestyle products that balance style, comfort, and reliability.`,
            "We choose products that fit naturally into everyday use, from shoes and accessories to apparel and other curated items.",
          ],
        },
        {
          heading: "Our Approach",
          paragraphs: [
            "Every product is checked before dispatch so customers receive items in proper condition. Our goal is to keep the shopping experience clear, dependable, and easy to trust.",
            "We believe good style should be simple to choose and easy to wear. Browse carefully, choose confidently, and enjoy what you receive.",
          ],
        },
      ],
    },
    "/contact": {
      title: "Contact Us",
      description: `Contact ${brand} for order, product, delivery, and support questions.`,
      sections: [
        {
          paragraphs: [
            "Need help with an order, product sizing, payment, delivery, exchange request, or any other support question? Our team is here to help.",
            `For support, please ${supportLine(settings)}.`,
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
            `${brand} may use a Semi COD confirmation process instead of full Cash on Delivery. This helps reduce fake orders, refused deliveries, and unnecessary courier penalties.`,
            "For COD orders, a small advance payment may be required to confirm the order. Once confirmed, the order is packed and shipped, and the remaining amount can be paid at delivery.",
          ],
        },
        {
          heading: "Important COD Terms",
          bullets: [
            "The advance amount confirms the purchase and reserves the product for you.",
            "The advance may be non-refundable if the order is refused at delivery after dispatch.",
            "Customers should place COD orders only when they are sure about the purchase.",
            "Prepaid orders are recommended for a faster and smoother experience.",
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
            `${brand} follows a strict quality check process before dispatch. Because of the nature of our products, returns are not accepted under normal circumstances.`,
            "An exchange option may be available for genuine issues such as size problems, product mismatch, or defective products, subject to verification and approval.",
          ],
        },
        {
          heading: "Exchange Eligibility",
          bullets: [
            "The issue must be reported within 48 hours of delivery.",
            "The product must be unused, unworn, undamaged, and in original condition.",
            "Original packaging, tags, accessories, box, and labels must be intact.",
            "A complete unboxing video from start to finish, without pause, may be required for verification.",
            "Every exchange request is reviewed after proper inspection.",
          ],
        },
        {
          heading: "Exchange Process",
          bullets: [
            "If approved, customers may need to self-ship the product back, as reverse pickup may not be available.",
            "The product must be packed securely in the same condition as received.",
            "Exchange is processed only after the returned product passes inspection.",
            "Replacement depends on availability. A product of equal or higher value may be selected where applicable.",
          ],
        },
        {
          heading: "Important Conditions",
          bullets: [
            "No returns are accepted under normal circumstances.",
            "Exchange is allowed only once per order.",
            "If the product is found used, damaged, or tampered with, exchange may be rejected or additional charges may apply.",
            "For watches and similar products, removal of protective plastic or signs of use may lead to rejection or deduction.",
            "Shipping charges for sending the product back are borne by the customer unless confirmed otherwise by support.",
            "No refunds are issued unless specifically required by applicable law.",
          ],
        },
      ],
    },
    "/privacy-policy": {
      title: "Privacy Policy",
      description: `Read how ${brand} collects, uses, and protects customer information.`,
      sections: [
        {
          paragraphs: [
            `At ${brand}, we value your privacy and are committed to protecting your personal information when you browse our website, contact us, or place an order.`,
          ],
        },
        {
          heading: "Information We Collect",
          bullets: ["Name", "Phone number", "Email address", "Shipping and billing address", "Order details"],
        },
        {
          heading: "How We Use Your Information",
          bullets: [
            "Process, confirm, and deliver orders.",
            "Share order updates and provide support.",
            "Improve our services and customer experience.",
            "Prevent fraud, misuse, and fake orders.",
          ],
        },
        {
          heading: "Payment Information",
          paragraphs: [
            `${brand} does not store customer card or payment details. Payments are handled through secure third-party payment providers where applicable.`,
          ],
        },
        {
          heading: "Data Protection And Sharing",
          paragraphs: [
            "We take reasonable steps to protect customer information from unauthorized access, misuse, or disclosure.",
            "We do not sell personal information. Information is shared only where needed, such as with delivery partners for shipping and payment providers for processing transactions.",
          ],
        },
        {
          heading: "Cookies And Website Usage",
          paragraphs: [
            "Our website may use basic cookies or analytics tools to improve browsing, remember preferences, understand traffic, and maintain a better shopping experience.",
          ],
        },
        {
          heading: "Customer Responsibility",
          paragraphs: [
            "Customers are responsible for providing accurate contact and delivery information. Incorrect details may result in delays or delivery issues.",
          ],
        },
        {
          heading: "Policy Updates",
          paragraphs: [
            `${brand} may update this Privacy Policy when needed. Any changes will be reflected on this page.`,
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
            "All products are checked and inspected before dispatch.",
            "Minor variation in color, finish, or appearance may occur due to lighting, photography, or screen differences.",
            "Some products may be imported or sourced from independent suppliers and may not be sourced from official brand representatives.",
          ],
        },
        {
          heading: "Order Confirmation And Payment",
          bullets: [
            "An advance payment may be required to confirm selected orders, including COD orders.",
            "Orders without required confirmation or advance payment may not be processed or shipped.",
            "For COD orders, the remaining balance is payable at delivery.",
            "For prepaid orders, full payment must be completed before dispatch.",
            `${brand} does not store or save customer payment details.`,
          ],
        },
        {
          heading: "No Return Policy",
          paragraphs: [
            "Returns are not accepted under normal circumstances. All sales are treated as final, so customers should review product details carefully before ordering.",
          ],
        },
        {
          heading: "Exchange Policy",
          bullets: [
            "Exchange is allowed only for genuine issues and is subject to approval and verification.",
            "Exchange requests must be raised within 48 hours of delivery.",
            "The product must be unused, unworn, undamaged, and in original condition.",
            "All tags, accessories, box, packaging, and labels must be intact.",
            "A complete unboxing video may be required for verification.",
            "Exchange is allowed only once per order.",
            "No refunds are provided under normal circumstances.",
          ],
        },
        {
          heading: "Special Condition For Watches",
          paragraphs: [
            "For watches and similar products, protective plastic on the strap, dial, or body should remain intact. If removed, the product may be treated as used and exchange may be rejected or deductions may apply.",
          ],
        },
        {
          heading: "Exchange Shipping",
          paragraphs: [
            "Reverse pickup may not be available. Customers may need to courier the product back for exchange after approval from support.",
          ],
        },
        {
          heading: "Shipping And Delivery",
          paragraphs: [
            "Delivery timelines are estimates and may vary due to courier delays, weather, operational issues, customs, or other external factors. We are not responsible for delays caused by courier partners.",
          ],
        },
        {
          heading: "Guarantee And Warranty",
          paragraphs: [
            `${brand} does not provide a separate guarantee or warranty unless clearly mentioned on the product page. Each product is inspected before dispatch to ensure proper quality.`,
          ],
        },
        {
          heading: "Limitation Of Liability",
          paragraphs: [
            "We are not liable for indirect or consequential damages. Any liability, where applicable, is limited to the product value paid.",
          ],
        },
        {
          heading: "Policy Updates",
          paragraphs: [
            `${brand} may update these terms at any time. Updated policies apply once posted on this website.`,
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
            "Shipping charges and delivery estimates are calculated during checkout based on the cart value, delivery location, and selected shipping method.",
            "Delivery timelines are estimates and may change due to courier delays, weather, customs, or operational factors outside our control.",
          ],
        },
        {
          heading: "Order Tracking",
          paragraphs: [
            "Tracking details are shared when available after dispatch. Customers should provide accurate contact and address information to avoid delivery issues.",
          ],
        },
      ],
    },
  };
}

export default function StaticPage() {
  const location = useLocation();
  const settings = useCMSStore((s) => s.settings);
  const pagePath = location.pathname === "/cod" ? "/cash-on-delivery" : location.pathname;
  const page = pages(settings)[pagePath] ?? pages(settings)["/about"];

  useSEO({
    title: page.title,
    description: page.description,
    path: pagePath,
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
      <div className="space-y-4">
        <p className="font-label text-sm uppercase tracking-wider text-[var(--color-primary)]">{settings.brandName}</p>
        <h1 className="font-display text-4xl sm:text-5xl text-neutral-900">{page.title}</h1>
        <p className="text-neutral-500 leading-7">{page.description}</p>
      </div>

      <div className="mt-10 space-y-9 text-neutral-700 leading-8">
        {page.sections.map((section, index) => (
          <section key={`${section.heading ?? "section"}-${index}`} className="space-y-4">
            {section.heading && <h2 className="font-display text-2xl text-neutral-900">{section.heading}</h2>}
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.bullets && (
              <ul className="list-disc space-y-2 pl-5">
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <div className="mt-10 rounded-lg bg-neutral-50 p-5 text-sm text-neutral-600">
        <p className="font-medium text-neutral-900">Need help?</p>
        <p className="mt-2">For questions about this page, please {supportLine(settings)}.</p>
        <Link to="/faq" className="mt-4 inline-flex text-[var(--color-primary)] font-medium">
          Visit FAQs
        </Link>
      </div>
    </div>
  );
}
