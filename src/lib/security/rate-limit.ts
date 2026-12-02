import "server-only";
import { headers } from "next/headers";

import { createAdminClient } from "@/lib/supabase/admin";

// Budget for lookups that reach third-party APIs (BrasilAPI, Melhor Envio). Cached answers do not
// count, so a real buyer never gets near it; a script cycling through CEPs does.
const PER_VISITOR = { limit: 40, windowSeconds: 10 * 60 };
const WHOLE_STORE = { limit: 1500, windowSeconds: 60 * 60 };

async function visitorIp(): Promise<string> {
  const list = await headers();
  // Vercel sets these from the connection; the client cannot forge them past its edge.
  return list.get("x-real-ip") ?? list.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

// "Avise-me quando chegar" sign-ups: a person asks a few times; a script filling the table does not.
const ALERTS_PER_VISITOR = { limit: 10, windowSeconds: 60 * 60 };

/** Whether this visitor may sign up for another stock alert now. Fails open like the lookups. */
export async function allowStockAlertRequest(): Promise<boolean> {
  try {
    const ip = (await visitorIp()).slice(0, 64);
    const { data, error } = await createAdminClient().rpc("consume_rate_limit", {
      p_key: `alert:${ip}`,
      p_limit: ALERTS_PER_VISITOR.limit,
      p_window_seconds: ALERTS_PER_VISITOR.windowSeconds,
    });
    return error ? true : data !== false;
  } catch {
    return true;
  }
}

/**
 * Whether this request may call an external API now. Counts the hit for the visitor and for the
 * whole store. If the counter itself fails, the call is allowed: a broken limiter must not break
 * checkout (the caches it guards still need the service role to be written).
 */
export async function allowExternalLookup(): Promise<boolean> {
  try {
    const db = createAdminClient();
    const ip = (await visitorIp()).slice(0, 64);
    const hit = async (key: string, rule: typeof PER_VISITOR) => {
      const { data, error } = await db.rpc("consume_rate_limit", {
        p_key: key,
        p_limit: rule.limit,
        p_window_seconds: rule.windowSeconds,
      });
      return error ? true : data !== false;
    };
    const [visitor, store] = await Promise.all([hit(`lookup:${ip}`, PER_VISITOR), hit("lookup:all", WHOLE_STORE)]);
    if (!visitor || !store) console.warn("external lookup rate-limited", { visitor, store });
    return visitor && store;
  } catch {
    return true;
  }
}
