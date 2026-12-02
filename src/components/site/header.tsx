import { User } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { CartButton } from "@/components/cart/cart-drawer";
import type { Category, StoreSettings } from "@/lib/catalog/queries";
import { cardClaim } from "@/lib/money";

import { MobileMenu } from "./mobile-menu";
import { NavLinks } from "./nav-links";

type Props = {
  categories: Category[];
  settings: StoreSettings | null;
  /** Signed-in visitor (first name may be empty), or null. */
  viewer: { firstName: string } | null;
};

export function Header({ categories, settings, viewer }: Props) {
  // With no Pix discount and no installments the bar still says how to pay.
  const offers = settings
    ? [settings.pixDiscountPercent > 0 ? `${settings.pixDiscountPercent}% off no Pix` : null, cardClaim(settings)]
        .filter(Boolean)
        .join(" e ")
    : "";
  const bar = offers ? offers[0].toUpperCase() + offers.slice(1) : "Pix, cartão de crédito e boleto";
  return (
    <>
      {settings ? (
        <aside aria-label="Condições de pagamento" className="bg-wine text-cream">
          <p className="container-page flex h-9 items-center justify-center text-center text-xs font-medium tracking-wide">
            {bar}
          </p>
        </aside>
      ) : null}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream/90 backdrop-blur-md">
        <div className="container-page flex h-16 items-center gap-4 lg:h-[4.5rem] lg:gap-12">
          <Link href="/" aria-label="Rufino Clinical, página inicial" className="shrink-0 rounded-md">
            <Logo priority className="h-8 w-auto lg:h-9" />
          </Link>
          <Suspense fallback={<NavLinks categories={categories} static />}>
            <NavLinks categories={categories} />
          </Suspense>
          <div className="ml-auto flex items-center gap-1">
            <Link
              // Signed out: straight to the login, which lands on the home page (not on /conta).
              href={viewer ? "/conta" : "/entrar"}
              aria-label={viewer ? (viewer.firstName ? `Minha conta, ${viewer.firstName}` : "Minha conta") : "Entrar"}
              className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-full px-2.5 text-ink transition hover:bg-ink/5"
            >
              {viewer ? (
                <span aria-hidden="true" className="hidden max-w-40 truncate text-sm font-medium sm:inline">
                  {viewer.firstName ? `Olá, ${viewer.firstName}` : "Minha conta"}
                </span>
              ) : null}
              <User size={24} weight={viewer ? "fill" : "regular"} aria-hidden="true" />
            </Link>
            <CartButton />
            <MobileMenu categories={categories} signedIn={!!viewer} />
          </div>
        </div>
      </header>
    </>
  );
}
