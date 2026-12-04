import { describe, expect, it } from "vitest";

import type { ProductDetail } from "@/lib/catalog/queries";

import { jsonLd, productJsonLd } from "./json-ld";

const product = {
  id: "1",
  slug: "cinta-121",
  name: "Cinta </script><script>alert(1)</script>",
  shortDescription: "Resumo",
  category: { slug: "pos", name: "Pós-operatório", description: null },
  image: null,
  priceCents: 32990,
  compareAtPriceCents: null,
  inStock: true,
  hasPriceRange: false,
  description: null,
  usageInstructions: null,
  indications: null,
  anvisaRegistration: null,
  brand: "Rigel",
  modelCode: "165A",
  seoTitle: null,
  seoDescription: null,
  images: [{ url: "https://img/1.jpg", alt: "", variantId: null }],
  variants: [
    { id: "m", name: "M", priceCents: 32990, compareAtPriceCents: null, stock: 4 },
    { id: "g", name: "G", priceCents: 32990, compareAtPriceCents: null, stock: 0 },
  ],
} satisfies ProductDetail;

describe("productJsonLd", () => {
  it("lists one offer per option with price and stock", () => {
    const data = productJsonLd(product, "https://loja.example");
    expect(data.offers.map((o) => `${o.name}:${o.price}:${o.availability.split("/").pop()}`)).toEqual([
      "M:329.90:InStock",
      "G:329.90:OutOfStock",
    ]);
    expect(data.brand).toEqual({ "@type": "Brand", name: "Rigel" });
    expect(data.mpn).toBe("165A");
    expect(data.url).toBe("https://loja.example/produtos/cinta-121");
  });

  it("cannot close the script tag", () => {
    expect(jsonLd(productJsonLd(product, "https://loja.example"))).not.toContain("</script>");
  });
});
