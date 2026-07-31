import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { HeroContent } from "../../store/cmsStore";
import ProductImage from "./ProductImage";

interface HeroSectionProps {
  hero: HeroContent;
}

/**
 * Renders the homepage hero per the SRS's HeroSection architecture:
 * <VideoHero/> when bg_type is 'video', <ImageHero/> otherwise. The video
 * path autoplays muted and loops (the only way browsers allow autoplay),
 * is lazy about bandwidth on mobile (preload="metadata", not the whole
 * file), and falls back to the poster/photo image if the video fails to
 * load or can't play — a slow connection or an unsupported codec should
 * never leave the hero blank.
 */
export default function HeroSection({ hero }: HeroSectionProps) {
  const [videoFailed, setVideoFailed] = useState(false);
  const alignClass =
    hero.textAlignment === "center"
      ? "items-center text-center mx-auto"
      : hero.textAlignment === "right"
        ? "items-end text-right ml-auto"
        : "items-start text-left";

  const showVideo = hero.bgType === "video" && !!hero.videoUrl && !videoFailed;

  return (
    <section className="relative min-h-[510px] overflow-hidden cut-edge-bottom sm:min-h-[620px]" style={{ background: "var(--color-secondary)" }}>
      <div className="absolute inset-0 opacity-95 overflow-hidden">
        {showVideo ? (
          <video
            className="w-full h-full object-cover"
            src={hero.videoUrl}
            poster={hero.posterImage || hero.photo}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            onError={() => setVideoFailed(true)}
          />
        ) : (
          <ProductImage src={hero.photo} alt={hero.heading} eager className="object-cover" />
        )}
      </div>
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(90deg, rgba(10,10,10,${Math.max(hero.overlayOpacity, 0.46)}) 0%, rgba(10,10,10,${Math.max(hero.overlayOpacity - 0.08, 0.34)}) 48%, rgba(10,10,10,0.22) 100%)`,
        }}
      />
      <div className="relative max-w-7xl mx-auto px-6 py-20 sm:px-8 sm:py-28">
        <div className={`flex flex-col gap-4 sm:gap-5 max-w-2xl ${alignClass}`}>
          <span className="hang-tag bg-[var(--color-primary)] text-white w-fit">{hero.offerBadgeText}</span>
          <h1 className="text-display text-white text-[2.5rem] sm:text-6xl lg:text-7xl">{hero.heading}</h1>
          <p className="text-neutral-100 text-lg leading-relaxed sm:text-xl max-w-xl">{hero.subheading}</p>
          <div className="flex w-full flex-col items-start gap-4 mt-2 sm:mt-3">
            <Link to={hero.ctaPrimaryLink} className="btn btn-primary btn-lg min-w-[180px] px-7 sm:min-w-[205px]">
              {hero.ctaPrimaryText} <ArrowRight size={16} />
            </Link>
            <Link
              to={hero.ctaSecondaryLink}
              className="btn btn-lg w-[268px] max-w-full border border-white/20 bg-white/16 text-white shadow-[0_12px_28px_-18px_rgba(255,255,255,0.7)] backdrop-blur-[2px] hover:bg-white/22 hover:border-white/30"
            >
              {hero.ctaSecondaryText}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
