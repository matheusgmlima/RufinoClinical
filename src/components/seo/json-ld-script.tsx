import { headers } from "next/headers";

import { jsonLd } from "@/lib/seo/json-ld";

/** schema.org data for search engines. Carries the request's CSP nonce like every other script. */
export async function JsonLdScript({ data }: { data: unknown }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />;
}
