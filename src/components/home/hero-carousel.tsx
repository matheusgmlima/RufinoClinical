"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ProductImage } from "@/components/product/product-image";
import type { ProductSummary } from "@/lib/catalog/queries";
import { formatBRL } from "@/lib/money";

const INTERVAL_MS = 4500;

/**
 * The small "Destaque" card at the bottom of the hero panel, sliding through the featured products
 * on its own. Pauses while hovered or focused, and stays still for visitors who asked the system
 * for reduced motion.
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
      className="absolute inset-x-4 bottom-4 overflow-hidden rounded-2xl bg-cream shadow-[0_20px_50px_-20px_rgb(63_6_17/0.6)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-80"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      aria-roledescription="carrossel"
      aria-label="Destaques"
    >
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
            className="flex w-full shrink-0 items-center gap-4 p-3 pr-5"
          >
            <ProductImage image={product.image} sizes="72px" className="size-18 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink-muted">Destaque</p>
              <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
              <p className="text-sm font-semibold text-wine tabular-nums">
                {product.hasPriceRange ? "A partir de " : ""}
                {formatBRL(product.priceCents)}
              </p>
            </div>
          </Link>
        ))}
      </div>

      {count > 1 ? (
        <div className="absolute right-3 top-2 flex">
          {products.map((product, i) => (
            <button
              key={product.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Mostrar ${product.name}`}
              aria-current={i === index}
              className="flex h-5 w-4 items-center justify-center"
            >
              <span className={`h-1.5 rounded-full transition-all ${i === index ? "w-3 bg-wine" : "w-1.5 bg-wine/25"}`} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
