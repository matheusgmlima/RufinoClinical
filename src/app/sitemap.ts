import type { MetadataRoute } from "next";

import { legalReady } from "@/lib/legal/company";
import { publicEnv } from "@/lib/env/public";
import { createAnonClient } from "@/lib/supabase/anon";

// Regenerated at most once an hour: products added or edited in the panel show up on their own.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const supabase = createAnonClient();
  // RLS returns only what is on sale.
  const [{ data: products }, { data: categories }] = await Promise.all([
    supabase.from("products").select("slug, updated_at").eq("is_active", true).order("position"),
    supabase.from("categories").select("slug").order("position"),
  ]);

  const pages: MetadataRoute.Sitemap = [
    { url: `${site}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${site}/produtos`, changeFrequency: "weekly", priority: 0.9 },
    ...(categories ?? []).map((category) => ({
      url: `${site}/produtos?categoria=${encodeURIComponent(category.slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...(products ?? []).map((product) => ({
      url: `${site}/produtos/${encodeURIComponent(product.slug)}`,
      lastModified: product.updated_at,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
  if (legalReady()) {
    for (const path of ["/trocas-e-devolucoes", "/privacidade", "/termos"]) {
      pages.push({ url: `${site}${path}`, changeFrequency: "yearly", priority: 0.3 });
    }
  }
  return pages;
}
