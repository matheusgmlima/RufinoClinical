import { ArrowRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";

import { Benefits } from "@/components/home/benefits";
import { CategoriesBento } from "@/components/home/categories-bento";
import { Faq } from "@/components/home/faq";
import { Hero } from "@/components/home/hero";
import { Statement } from "@/components/home/statement";
import { ProductCard } from "@/components/product/product-card";
import { getCategories, getProducts, getStoreSettings, type ProductImage } from "@/lib/catalog/queries";

export default async function Home() {
  const [settings, featured, categories, products] = await Promise.all([
    getStoreSettings(),
    getProducts({ featured: true }),
    getCategories(),
    getProducts(),
  ]);
  const spotlight = featured.find((p) => p.inStock) ?? null;
  // Real product photos fill the brand panels, featured products first: one per category.
  const photographed = [...featured, ...products].filter((p) => p.image);
  const covers: Record<string, ProductImage> = {};
  for (const product of photographed) {
    if (product.category && !covers[product.category.slug]) covers[product.category.slug] = product.image!;
  }
  // Hero: the first three featured photos (admin order); the first one is the tall tile.
  const mosaic = featured.flatMap((p) => (p.image ? [p.image] : [])).slice(0, 3);

  return (
    <>
      <Hero spotlight={spotlight} mosaic={mosaic} settings={settings} />
      <Benefits settings={settings} />

      {featured.length > 0 ? (
        <section className="container-page py-14 lg:py-28">
          <div className="flex items-end justify-between gap-6">
            <h2 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Destaques</h2>
            <Link href="/produtos" className="group inline-flex items-center gap-2 text-sm font-semibold text-wine">
              Ver todos
              <ArrowRight size={16} weight="bold" className="transition group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 lg:mt-10 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-12">
            {featured.slice(0, 4).map((product) => (
              <ProductCard key={product.id} product={product} settings={settings} />
            ))}
          </div>
        </section>
      ) : null}

      <Statement />
      <CategoriesBento categories={categories} covers={covers} />
      <Faq settings={settings} />
    </>
  );
}
