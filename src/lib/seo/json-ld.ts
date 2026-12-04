import type { ProductDetail } from "@/lib/catalog/queries";
import { COMPANY } from "@/lib/legal/company";

// schema.org data for search engines (Google shows price and stock in results from it). Built from
// the same data as the page, never from anything the visitor sends.

/** Serializes for a <script type="application/ld+json">: "<" escaped so text can never close the tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function productJsonLd(product: ProductDetail, site: string) {
  const url = `${site}/produtos/${product.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.seoDescription ?? product.shortDescription ?? product.description ?? undefined,
    image: product.images.map((image) => image.url),
    url,
    ...(product.brand ? { brand: { "@type": "Brand", name: product.brand } } : {}),
    ...(product.modelCode ? { mpn: product.modelCode } : {}),
    category: product.category?.name,
    offers: product.variants.map((variant) => ({
      "@type": "Offer",
      name: variant.name,
      url,
      price: (variant.priceCents / 100).toFixed(2),
      priceCurrency: "BRL",
      availability: variant.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: COMPANY.tradeName },
    })),
  };
}

export function storeJsonLd(site: string) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Store",
      name: COMPANY.tradeName,
      url: site,
      logo: `${site}/apple-icon.png`,
      image: `${site}/opengraph-image.png`,
      email: COMPANY.email || undefined,
      telephone: COMPANY.phone || undefined,
      address: {
        "@type": "PostalAddress",
        streetAddress: "Rua Desembargador Motta Júnior, 54, Casa Amarela",
        addressLocality: "Recife",
        addressRegion: "PE",
        postalCode: "52051-360",
        addressCountry: "BR",
      },
    },
    { "@context": "https://schema.org", "@type": "WebSite", name: COMPANY.tradeName, url: site },
  ];
}
