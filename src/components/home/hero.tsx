import { LogoSymbol } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import type { ProductSummary, StoreSettings } from "@/lib/catalog/queries";

import { HeroCarousel } from "./hero-carousel";

export function Hero({ featured, settings }: { featured: ProductSummary[]; settings: StoreSettings }) {
  return (
    <section className="container-page grid items-center gap-8 pb-12 pt-8 lg:grid-cols-12 lg:gap-16 lg:pb-24 lg:pt-16">
      <div className="lg:col-span-6">
        <h1 className="max-w-xl text-4xl font-semibold leading-[1.05] tracking-tight text-ink text-balance md:text-5xl lg:text-6xl">
          Do consultório para a sua recuperação
        </h1>
        <p
          className="rise-in mt-5 max-w-md text-base leading-relaxed sm:text-lg text-ink-muted text-pretty"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          Tapes, compressão e pós-operatório escolhidos por fisioterapeuta e testados na prática clínica, para você ter
          o desempenho que a sua recuperação precisa.
          {settings.pixDiscountPercent > 0 ? ` ${settings.pixDiscountPercent}% off no Pix.` : null}
        </p>
        <div className="rise-in mt-7 flex flex-wrap gap-3 sm:mt-9" style={{ "--i": 2 } as React.CSSProperties}>
          <ButtonLink href="/produtos" size="lg">
            Ver produtos
          </ButtonLink>
        </div>
      </div>

      {/* Brand panel with the featured products sliding by. */}
      <div className="relative lg:col-span-6">
        <div className="relative aspect-[16/11] overflow-hidden rounded-[28px] bg-wine sm:aspect-[4/3] lg:aspect-[4/5]">
          <LogoSymbol className="absolute -right-[12%] -top-[6%] h-[118%] w-auto text-cream/[0.07]" />
          <div className="absolute -left-[20%] top-[34%] h-14 w-[95%] -rotate-[18deg] rounded-full bg-nude/90 sm:h-16" />
          <div className="absolute -left-[10%] top-[52%] h-10 w-[80%] rotate-[9deg] rounded-full bg-blush/25 sm:h-12" />

          <HeroCarousel products={featured} />
        </div>
      </div>
    </section>
  );
}
