import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { SITE_URL } from "../../lib/useSEO";
import { useToastStore } from "../../store/toastStore";
import type { Product } from "../../data/types";

export default function ProductShareButton({ product, className = "" }: { product: Product; className?: string }) {
  const [copied, setCopied] = useState(false);
  const showToast = useToastStore((state) => state.show);
  const productUrl = `${SITE_URL}/product/${product.slug}`;
  const shareText = `${product.name} by ${product.brand}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${productUrl}`)}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(productUrl);
      setCopied(true);
      showToast("Product link copied", "success");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("Could not copy link. Please copy the product URL from your browser.", "error");
    }
  }

  async function shareProduct() {
    if (!navigator.share) {
      await copyLink();
      return;
    }
    try {
      await navigator.share({ title: shareText, text: shareText, url: productUrl });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        showToast("Unable to share this product", "error");
      }
    }
  }

  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-emerald-700 shadow transition hover:bg-emerald-50"
        aria-label={`Share ${product.name} on WhatsApp`}
        title="Share on WhatsApp"
      >
        <span className="text-[11px] font-bold" aria-hidden="true">WA</span>
      </a>
      <button
        type="button"
        onClick={(event) => { event.preventDefault(); event.stopPropagation(); void shareProduct(); }}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-neutral-700 shadow transition hover:bg-neutral-100"
        aria-label={`Share ${product.name}`}
        title="More sharing options"
      >
        <Share2 size={15} />
      </button>
      <button
        type="button"
        onClick={(event) => { event.preventDefault(); event.stopPropagation(); void copyLink(); }}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-neutral-700 shadow transition hover:bg-neutral-100"
        aria-label={`Copy link to ${product.name}`}
        title={copied ? "Link copied" : "Copy product link"}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />}
      </button>
    </div>
  );
}
