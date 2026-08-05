import { Link, useLocation } from "react-router-dom";
import { useCMSStore } from "../../store/cmsStore";
import { useSEO } from "../../lib/useSEO";

const pages: Record<string, { title: string; description: string; body: string[] }> = {
  "/about": {
    title: "About Us",
    description: "Learn about Grail's Official and our premium sneaker store.",
    body: [
      "Grail's Official curates premium replica sneakers for customers who care about style, comfort, and honest pricing.",
      "We focus on clear product details, responsive support, and a reliable shopping experience from browsing to delivery.",
    ],
  },
  "/contact": {
    title: "Contact Us",
    description: "Contact Grail's Official for order, product, and support questions.",
    body: [
      "Need help with an order, product sizing, payment, or delivery? Reach out and our support team will help you as quickly as possible.",
      "Use the contact details below or send us a message on WhatsApp for the fastest response.",
    ],
  },
  "/returns": {
    title: "Returns",
    description: "Read the Grail's Official returns and exchange policy.",
    body: [
      "Returns and exchanges are reviewed against the product condition, delivery status, and the request window shown at checkout.",
      "Please keep the product unused, with original packaging and order details available when contacting support.",
    ],
  },
  "/privacy-policy": {
    title: "Privacy Policy",
    description: "Read how Grail's Official handles customer privacy and personal information.",
    body: [
      "We collect only the information needed to operate the store, process orders, deliver products, and provide customer support.",
      "Customer information is handled with care and is not sold. Payment and account services may be processed by trusted service providers.",
    ],
  },
  "/terms": {
    title: "Terms",
    description: "Read the Grail's Official terms of service.",
    body: [
      "By using this website, you agree to provide accurate order information and use the store only for lawful purchases.",
      "Product availability, pricing, offers, delivery timelines, and policies may be updated as the store evolves.",
    ],
  },
  "/shipping-policy": {
    title: "Shipping Policy",
    description: "Read shipping timelines, delivery coverage, and charges for Grail's Official orders.",
    body: [
      "Shipping charges and delivery estimates are calculated during checkout based on cart value, shipping method, and delivery location.",
      "Tracking information is shared when available so you can follow your order after dispatch.",
    ],
  },
};

export default function StaticPage() {
  const location = useLocation();
  const settings = useCMSStore((s) => s.settings);
  const page = pages[location.pathname] ?? pages["/about"];

  useSEO({
    title: page.title,
    description: page.description,
    path: location.pathname,
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
      <div className="space-y-4">
        <p className="font-label text-sm uppercase tracking-wider text-[var(--color-primary)]">{settings.brandName}</p>
        <h1 className="font-display text-4xl sm:text-5xl text-neutral-900">{page.title}</h1>
        <p className="text-neutral-500 leading-7">{page.description}</p>
      </div>

      <div className="mt-10 space-y-5 text-neutral-700 leading-8">
        {page.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      <div className="mt-10 rounded-lg bg-neutral-50 p-5 text-sm text-neutral-600">
        <p className="font-medium text-neutral-900">Need help?</p>
        <p className="mt-2">
          Email {settings.supportEmail || "support@grailsofficial.in"} or call {settings.supportPhone || settings.whatsappNumber || "our support team"}.
        </p>
        <Link to="/faq" className="mt-4 inline-flex text-[var(--color-primary)] font-medium">
          Visit FAQs
        </Link>
      </div>
    </div>
  );
}
