"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ProductImage } from "@/components/product/product-image";
import type { ProductSummary } from "@/lib/catalog/queries";
import { formatBRL } from "@/lib/money";

const INTERVAL_MS = 4500;

/**
 * Featured products sliding by on their own inside the hero panel. Pauses while hovered or
 * focused, and stays still for visitors who asked the system for reduced motion.
 */
export function HeroCarousel({ products }: { products: ProductSummary[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = products.length;

  useEffect(() => {
    if (count < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 sm:p-10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      aria-roledescription="carrossel"
      aria-label="Destaques"
    >
      <div className="w-full max-w-[12rem] overflow-hidden rounded-3xl bg-cream shadow-[0_30px_60px_-25px_rgb(40_4_12/0.7)] sm:max-w-[15rem] lg:max-w-sm">
        <div
          className="flex transition-transform duration-700 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {products.map((product, i) => (
            <Link
              key={product.id}
              href={`/produtos/${product.slug}`}
              aria-hidden={i !== index}
              tabIndex={i === index ? 0 : -1}
              className="block w-full shrink-0 p-3"
            >
              <ProductImage image={product.image} sizes="(min-width: 1024px) 384px, 288px" className="aspect-square" />
              <div className="px-2 pb-1 pt-3">
                <p className="text-xs font-medium text-ink-muted">Destaque</p>
                <p className="truncate font-semibold text-ink">{product.name}</p>
                <p className="text-sm font-semibold text-wine tabular-nums">
                  {product.hasPriceRange ? "A partir de " : ""}
                  {formatBRL(product.priceCents)}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {count > 1 ? (
        <div className="flex gap-2">
          {products.map((product, i) => (
            <button
              key={product.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Mostrar ${product.name}`}
              aria-current={i === index}
              className="flex size-6 items-center justify-center"
            >
              <span className={`h-2 rounded-full transition-all ${i === index ? "w-6 bg-cream" : "w-2 bg-cream/40"}`} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
