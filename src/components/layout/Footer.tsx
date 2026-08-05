import { Link } from "react-router-dom";
import { Share2, PlaySquare, MessageCircle } from "lucide-react";
import { useCMSStore } from "../../store/cmsStore";
import { createWhatsAppUrl } from "../../lib/whatsapp";

const requiredFooterGroups = [
  {
    groupName: "Help",
    links: [
      { label: "Track Order", url: "/track" },
      { label: "Cash On Delivery", url: "/cash-on-delivery" },
      { label: "Returns And Exchange", url: "/returns" },
      { label: "FAQs", url: "/faq" },
      { label: "Contact Us", url: "/contact" },
    ],
  },
  {
    groupName: "Company",
    links: [
      { label: "About Us", url: "/about" },
      { label: "Privacy Policy", url: "/privacy-policy" },
      { label: "Terms And Conditions", url: "/terms" },
      { label: "Shipping Policy", url: "/shipping-policy" },
    ],
  },
];

function normalizedFooterGroups(footerGroups: ReturnType<typeof useCMSStore.getState>["footerGroups"]) {
  return footerGroups.map((group) => {
    const required = requiredFooterGroups.find((g) => g.groupName.toLowerCase() === group.groupName.toLowerCase());
    if (!required) return group;

    const keepCmsLinks = group.links.filter((link) => {
      const label = link.label.toLowerCase();
      const url = link.url.toLowerCase();
      return ![
        "about",
        "careers",
        "cash",
        "cod",
        "contact",
        "faq",
        "privacy",
        "return",
        "shipping",
        "terms",
        "track",
      ].some((term) => label.includes(term) || url.includes(term));
    });

    return {
      ...group,
      links: [...required.links, ...keepCmsLinks],
    };
  });
}

export default function Footer() {
  const settings = useCMSStore((s) => s.settings);
  const footerGroups = useCMSStore((s) => s.footerGroups);
  const groups = normalizedFooterGroups(footerGroups);
  const whatsappUrl = createWhatsAppUrl(settings.whatsappNumber);

  return (
    <footer style={{ background: "var(--color-secondary)" }} className="text-neutral-300 mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-2 md:grid-cols-5 gap-8">
        <div className="col-span-2">
          <span className="font-display text-2xl text-white">{settings.brandName}</span>
          <p className="text-sm mt-3 max-w-xs text-neutral-400 leading-relaxed">{settings.footerAboutText}</p>
          <div className="flex items-center gap-3 mt-4">
            <a href={settings.facebookUrl} target="_blank" rel="noreferrer" className="p-2 bg-white/10 rounded-full hover:bg-white/20">
              <Share2 size={16} />
            </a>
            <a href={settings.youtubeUrl} target="_blank" rel="noreferrer" className="p-2 bg-white/10 rounded-full hover:bg-white/20">
              <PlaySquare size={16} />
            </a>
            <a
              href={whatsappUrl ?? "#"}
              target="_blank"
              rel="noreferrer"
              className="p-2 bg-white/10 rounded-full hover:bg-white/20"
              aria-disabled={!whatsappUrl}
              onClick={(e) => { if (!whatsappUrl) e.preventDefault(); }}
            >
              <MessageCircle size={16} />
            </a>
          </div>
        </div>
        {groups.map((g) => (
          <div key={g.groupName}>
            <h4 className="font-label text-sm text-white mb-3 tracking-wider">{g.groupName}</h4>
            <ul className="space-y-2 text-sm">
              {g.links.map((l) => (
                <li key={l.label}>
                  <Link to={l.url} className="hover:text-white transition-colors">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 py-5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-500">
          <span>{settings.footerCopyrightText}</span>
          <span>{settings.businessAddress}</span>
        </div>
      </div>
    </footer>
  );
}
