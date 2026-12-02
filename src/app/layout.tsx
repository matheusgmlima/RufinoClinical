import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { connection } from "next/server";

import { CartDrawer } from "@/components/cart/cart-drawer";
import { CartProvider } from "@/components/cart/cart-provider";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { getViewer } from "@/lib/auth/session";
import { getCategories, getStoreSettings, type Category, type StoreSettings } from "@/lib/catalog/queries";
import { publicEnv } from "@/lib/env/public";

import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: {
    default: "Rufino Clinical | Fisioterapia dermatofuncional",
    template: "%s | Rufino Clinical",
  },
  description:
    "Loja de fisioterapia dermatofuncional em Recife: cintas e sutiãs pós-operatórios, placas, leggings para lipedema, meias de compressão e kinesio tape. Envio para todo o Brasil.",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Rufino Clinical",
  },
  // Store pages are indexed; private ones (account, checkout, orders, login, admin) opt out on their own.
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#fbf7f4",
};

type Viewer = Awaited<ReturnType<typeof getViewer>>;

async function loadShell(): Promise<{ categories: Category[]; settings: StoreSettings | null; viewer: Viewer }> {
  // The greeting is a nicety: if it fails, the header just shows the account icon.
  const viewer = getViewer().catch(() => null);
  try {
    const [categories, settings] = await Promise.all([getCategories(), getStoreSettings()]);
    return { categories, settings, viewer: await viewer };
  } catch {
    // The shell degrades to "Todos os produtos" and no promo bar if the catalog is briefly unavailable.
    return { categories: [], settings: null, viewer: await viewer };
  }
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Every page renders per request so Next.js can apply the CSP nonce from src/proxy.ts.
  await connection();
  const { categories, settings, viewer } = await loadShell();

  return (
    <html lang="pt-BR" className={`${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <CartProvider>
          <a
            href="#conteudo"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-wine focus:px-4 focus:py-2 focus:text-cream"
          >
            Pular para o conteúdo
          </a>
          <div data-storefront className="contents">
            <Header categories={categories} settings={settings} viewer={viewer} />
          </div>
          <main id="conteudo" className="flex flex-1 flex-col">
            {children}
          </main>
          <div data-storefront className="contents">
            <Footer categories={categories} />
            <CartDrawer />
          </div>
        </CartProvider>
      </body>
    </html>
  );
}
