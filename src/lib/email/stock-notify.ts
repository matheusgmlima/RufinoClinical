import "server-only";
import { after } from "next/server";

import { publicEnv } from "@/lib/env/public";
import type { createClient } from "@/lib/supabase/server";

import { emailEnabled, sendEmail } from "./send";
import { stockBackEmail } from "./stock-emails";

/**
 * After an admin puts stock back: takes the waiting "avise-me" requests of every variant that is in
 * stock again (the database deletes them as it hands them over, so nobody is e-mailed twice) and
 * sends the e-mails after the response. Runs with the admin's own session (take_stock_alerts
 * checks is_admin), never the service role. Without e-mail configured the requests stay waiting.
 */
export async function notifyStockAlerts(supabase: Awaited<ReturnType<typeof createClient>>) {
  if (!emailEnabled()) return;
  const { data: alerts, error } = await supabase.rpc("take_stock_alerts");
  if (error) {
    console.error("stock alerts failed", error.message);
    return;
  }
  if (!alerts?.length) return;
  const siteUrl = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  after(async () => {
    const results = await Promise.allSettled(
      alerts.map((alert) =>
        sendEmail(
          alert.email,
          stockBackEmail(
            { productName: alert.product_name, productSlug: alert.product_slug, variantName: alert.variant_name },
            siteUrl,
          ),
          `stock-back/${alert.product_slug}/${alert.variant_name}/${alert.email}/${new Date().toISOString().slice(0, 10)}`,
        ),
      ),
    );
    const failed = results.filter((result) => result.status === "rejected").length;
    if (failed) console.error("stock alert e-mails failed", { failed, total: alerts.length });
  });
}
