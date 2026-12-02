import type { MetadataRoute } from "next";

import { publicEnv } from "@/lib/env/public";

// Search engines get the store; private areas stay out (they also carry noindex on their own).
export default function robots(): MetadataRoute.Robots {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/auth/", "/conta", "/checkout", "/pedido/", "/carrinho"],
    },
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
