import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import ProductImage from "./ProductImage";
import type { Collection } from "../../data/types";

interface CollectionSliderProps {
  collections: Collection[];
}

export default function CollectionSlider({ collections }: CollectionSliderProps) {
  const active = useMemo(
    () =>
      collections
        .filter((collection) => collection.active && collection.showOnHomepage)
        .sort((a, b) => a.homepageSortOrder - b.homepageSortOrder),
    [collections]
  );
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setIndex((current) => (active.length === 0 ? 0 : Math.min(current, active.length - 1)));
  }, [active.length]);

  useEffect(() => {
    if (active.length <= 1 || paused) return;
    timerRef.current = setInterval(() => setIndex((current) => (current + 1) % active.length), 5000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [active.length, paused]);

  if (active.length === 0) return null;

  function go(nextIndex: number) {
    setIndex((nextIndex + active.length) % active.length);
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex items-end justify-between mb-6 sm:mb-8">
        <div>
          <div className="eyebrow text-[var(--color-primary)] mb-1.5">Shop by</div>
          <h2 className="text-display text-3xl sm:text-4xl">Collections</h2>
          <p className="text-neutral-500 mt-1.5 text-sm sm:text-base">Curated product groups from the admin panel</p>
        </div>
      </div>

      <div
        className="relative h-[260px] sm:h-[350px] rounded-xl overflow-hidden bg-neutral-100"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {active.map((collection, slideIndex) => (
          <Link
            key={collection.id}
            to={`/collections/${collection.slug}`}
            className="absolute inset-0 transition-opacity duration-700"
            style={{
              opacity: slideIndex === index ? 1 : 0,
              pointerEvents: slideIndex === index ? "auto" : "none",
            }}
            aria-hidden={slideIndex !== index}
          >
            <ProductImage src={collection.bannerPhoto || ""} alt={collection.name} className="absolute inset-0" eager={slideIndex === 0} />
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/45 to-black/10" />
            <div className="relative z-10 h-full flex flex-col justify-end p-6 sm:p-10 text-white max-w-2xl">
              <span className="hang-tag bg-[var(--color-primary)] text-white w-fit text-[10px]">
                {collection.productIds.length} products
              </span>
              <h3 className="text-display text-4xl sm:text-6xl mt-4">{collection.sectionTitle || collection.name}</h3>
              {collection.description && <p className="text-sm sm:text-base text-neutral-200 mt-3 line-clamp-2">{collection.description}</p>}
              <span className="btn btn-sm w-fit mt-5 bg-white text-black">
                Explore Collection <ArrowRight size={14} />
              </span>
            </div>
          </Link>
        ))}

        {active.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Previous collection"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/70"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Next collection"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/70"
            >
              <ChevronRight size={18} />
            </button>
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
              {active.map((collection, slideIndex) => (
                <button
                  key={collection.id}
                  type="button"
                  onClick={() => go(slideIndex)}
                  aria-label={`Go to ${collection.name}`}
                  className={`h-2 rounded-full transition-all ${slideIndex === index ? "w-8 bg-white" : "w-2 bg-white/50"}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
