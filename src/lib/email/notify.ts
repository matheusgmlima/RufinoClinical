import "server-only";
import { after } from "next/server";

import { publicEnv } from "@/lib/env/public";
import { serverEnv } from "@/lib/env/server";
import { COMPANY } from "@/lib/legal/company";
import { createAdminClient } from "@/lib/supabase/admin";

import { orderEmail, storeSaleEmail, type EmailOrder, type OrderEmailKind } from "./order-emails";
import { emailEnabled, sendEmail } from "./send";

const EMAIL_FIELDS = `id, number, customer_name, customer_email, payment_method, subtotal_cents, discount_cents,
  payment_discount_cents, shipping_cents, total_cents, coupon_code, shipping_method, shipping_service, shipping_tracking_code, expires_at,
  items:order_items(product_name, variant_name, quantity, total_cents)`;

/**
 * E-mails the customer about an order event after the response is sent, so a slow or failing
 * e-mail never delays or breaks a payment, webhook or admin action. Callers fire it once per real
 * transition (record_payment returns "paid"/"refunded" only once); the idempotency key covers
 * retries. The order is read with the service client: webhooks have no session.
 */
export function notifyOrder(kind: OrderEmailKind, orderId: string) {
  if (!emailEnabled()) return;
  after(async () => {
    try {
      const db = createAdminClient();
      const { data: order } = await db.from("orders").select(EMAIL_FIELDS).eq("id", orderId).maybeSingle();
      if (!order) return;
      let pickup: EmailOrder["pickup"] = null;
      if (order.shipping_method === "pickup") {
        const { data } = await db.from("store_settings").select("pickup_address, pickup_hours").single();
        if (data?.pickup_address) pickup = { address: data.pickup_address, hours: data.pickup_hours };
      }
      const siteUrl = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
      const email = orderEmail(kind, { ...order, pickup } as EmailOrder, siteUrl);
      // A paid order is a sale: the store inbox hears about it too. One failing send never stops the other.
      const storeInbox = serverEnv.EMAIL_REPLY_TO || COMPANY.email;
      const sends = [sendEmail(order.customer_email, email, `order-${kind}/${orderId}`)];
      if (kind === "paid" && storeInbox) {
        sends.push(sendEmail(storeInbox, storeSaleEmail(order as EmailOrder, siteUrl), `store-paid/${orderId}`));
      }
      for (const result of await Promise.allSettled(sends)) {
        if (result.status === "rejected") console.error("order e-mail failed", { kind, orderId, err: result.reason });
      }
    } catch (err) {
      console.error("order e-mail failed", { kind, orderId, err });
    }
  });
}
