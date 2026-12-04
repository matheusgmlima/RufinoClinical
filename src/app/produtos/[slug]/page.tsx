import { ArrowCounterClockwise, Info, Moped, PixLogo, Plus, Storefront, Truck } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductCard } from "@/components/product/product-card";
import { ProductGallery } from "@/components/product/product-gallery";
import { ProductPurchase } from "@/components/product/product-purchase";
import { ProductView } from "@/components/product/product-view";
import { getDeliverySettings, getProductBySlug, getProducts, getStoreSettings } from "@/lib/catalog/queries";
import { getSessionUser } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env/public";
import { formatBRL } from "@/lib/money";
import { productJsonLd } from "@/lib/seo/json-ld";
import { formatCutoff } from "@/lib/shipping/options";
import { JsonLdScript } from "@/components/seo/json-ld-script";

export async function generateMetadata({ params }: PageProps<"/produtos/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Produto não encontrado" };
  return {
    title: product.seoTitle ?? product.name,
    description: product.seoDescription ?? product.shortDescription ?? undefined,
    alternates: { canonical: `/produtos/${product.slug}` },
    openGraph: {
      type: "website",
      title: product.name,
      description: product.shortDescription ?? undefined,
      images: product.images.slice(0, 1).map((image) => ({ url: image.url, alt: image.alt })),
    },
  };
}

export default async function ProductPage({ params }: PageProps<"/produtos/[slug]">) {
  const { slug } = await params;
  const [product, settings, delivery, viewer] = await Promise.all([
    getProductBySlug(slug),
    getStoreSettings(),
    getDeliverySettings(),
    getSessionUser().catch(() => null),
  ]);
  if (!product) notFound();

  const related = product.category
    ? (await getProducts({ categorySlug: product.category.slug })).filter((p) => p.id !== product.id).slice(0, 4)
    : [];
  const initialVariant = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const healthNotice = (
    <p className="flex gap-3 text-sm text-ink-muted">
      <Info size={20} className="shrink-0 text-wine" aria-hidden="true" />
      Produto para saúde. Use com orientação de um fisioterapeuta ou médico.
    </p>
  );
  // On phones the long texts collapse into expandable rows.
  const details = [
    {
      title: "Descrição",
      body: product.description,
      extra: product.anvisaRegistration ? `Registro Anvisa: ${product.anvisaRegistration}` : null,
    },
    { title: "Modo de uso", body: product.usageInstructions, extra: null },
    { title: "Indicações", body: product.indications, extra: null },
  ].filter((d) => d.body);

  return (
    <>
      <JsonLdScript data={productJsonLd(product, publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, ""))} />
      <div className="container-page pb-20 pt-8 lg:pt-10">
        <nav aria-label="Você está em" className="text-sm text-ink-muted">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/produtos" className="hover:text-wine">
                Produtos
              </Link>
            </li>
            {product.category ? (
              <>
                <li aria-hidden="true">/</li>
                <li>
                  <Link href={`/produtos?categoria=${product.category.slug}`} className="hover:text-wine">
                    {product.category.name}
                  </Link>
                </li>
              </>
            ) : null}
          </ol>
        </nav>

        <ProductView initialVariantId={initialVariant.id}>
          <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-7">
              <ProductGallery images={product.images} productName={product.name} />
            </div>

            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-24">
                {product.brand || product.modelCode ? (
                  <p className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-ink-muted">
                    {product.brand ? <span>{product.brand}</span> : null}
                    {product.modelCode ? (
                      <span className="rounded-full border border-line bg-blush px-2.5 py-0.5 tabular-nums text-ink">
                        Cód. {product.modelCode}
                      </span>
                    ) : null}
                  </p>
                ) : null}
                <h1 className="text-3xl font-semibold leading-tight tracking-tight text-ink text-balance md:text-4xl">
                  {product.name}
                </h1>
                {product.shortDescription ? (
                  <p className="mt-3 text-lg leading-relaxed text-ink-muted">{product.shortDescription}</p>
                ) : null}

                <div className="mt-8">
                  <ProductPurchase
                    productName={product.name}
                    variants={product.variants}
                    settings={settings}
                    viewerEmail={viewer?.email ?? ""}
                  />
                </div>

                <ul className="mt-9 space-y-3 border-t border-line pt-6 text-sm text-ink-muted">
                  {settings.pixDiscountPercent > 0 ? (
                    <li className="flex items-center gap-3">
                      <PixLogo size={20} className="text-wine" aria-hidden="true" />
                      {settings.pixDiscountPercent}% de desconto pagando com Pix
                    </li>
                  ) : null}
                  {delivery.local ? (
                    <li className="flex items-center gap-3">
                      <Moped size={20} className="shrink-0 text-wine" aria-hidden="true" />
                      <span>
                        <strong className="font-semibold text-ink">
                          Entrega no mesmo dia em {delivery.local.city ?? "nossa cidade"} e região
                        </strong>{" "}
                        a partir de {formatBRL(delivery.local.priceCents)}, pagando até {formatCutoff(delivery.local.cutoff)}, todos
                        os dias
                      </span>
                    </li>
                  ) : null}
                  {delivery.pickup ? (
                    <li className="flex items-center gap-3">
                      <Storefront size={20} className="shrink-0 text-wine" aria-hidden="true" />
                      Retirada grátis na loja
                    </li>
                  ) : null}
                  <li className="flex items-center gap-3">
                    <Truck size={20} className="text-wine" aria-hidden="true" />
                    Frete para todo o Brasil, calculado pelo CEP
                  </li>
                  <li className="flex items-center gap-3">
                    <ArrowCounterClockwise size={20} className="text-wine" aria-hidden="true" />
                    7 dias para desistir após o recebimento
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </ProductView>

        <section className="mt-10 lg:hidden" aria-label="Detalhes do produto">
          <div className="divide-y divide-line border-y border-line">
            {details.map((d) => (
              <details key={d.title} className="group">
                <summary className="flex cursor-pointer items-center justify-between gap-6 py-4 text-base font-semibold text-ink">
                  {d.title}
                  <Plus size={18} weight="bold" className="shrink-0 transition group-open:rotate-45" aria-hidden="true" />
                </summary>
                <div className="space-y-3 pb-5 text-sm leading-relaxed text-ink-muted">
                  <p className="whitespace-pre-line">{d.body}</p>
                  {d.extra ? <p>{d.extra}</p> : null}
                </div>
              </details>
            ))}
          </div>
          <div className="mt-5">{healthNotice}</div>
        </section>

        <section className="mt-20 hidden gap-16 lg:grid lg:grid-cols-12" aria-labelledby="sobre-produto">
          <div className="lg:col-span-7">
            <h2 id="sobre-produto" className="text-2xl font-semibold tracking-tight text-ink">
              Sobre o produto
            </h2>
            {product.description ? (
              <p className="mt-4 max-w-[65ch] whitespace-pre-line leading-relaxed text-ink-muted">{product.description}</p>
            ) : null}
            {product.anvisaRegistration ? (
              <p className="mt-4 text-sm text-ink-muted">Registro Anvisa: {product.anvisaRegistration}</p>
            ) : null}
          </div>
          <div className="grid gap-4 lg:col-span-5">
            {product.usageInstructions ? (
              <div className="rounded-2xl bg-blush p-6">
                <h3 className="font-semibold text-ink">Modo de uso</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-muted">{product.usageInstructions}</p>
              </div>
            ) : null}
            {product.indications ? (
              <div className="rounded-2xl border border-line p-6">
                <h3 className="font-semibold text-ink">Indicações</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-muted">{product.indications}</p>
              </div>
            ) : null}
            {healthNotice}
          </div>
        </section>
      </div>

      {related.length > 0 ? (
        <section className="border-t border-line bg-blush/50">
          <div className="container-page py-14 lg:py-20">
            <h2 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Combina com</h2>
            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 lg:mt-10 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-12">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} settings={settings} />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
