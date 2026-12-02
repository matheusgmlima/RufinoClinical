"use server";

import { z } from "zod";

import { getSessionUser } from "@/lib/auth/session";
import type { FormState } from "@/lib/forms";
import { allowStockAlertRequest } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  variantId: z.uuid(),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email({ error: "Confira o e-mail." })),
});

const MESSAGES: Record<string, FormState> = {
  ok: { status: "ok", message: "Pronto! Avisamos por e-mail quando chegar." },
  in_stock: { status: "error", message: "Este produto acabou de voltar ao estoque. Atualize a página." },
  too_many: { status: "error", message: "Não foi possível registrar o aviso agora. Tente mais tarde." },
  not_found: { status: "error", message: "Produto indisponível. Atualize a página." },
  invalid_email: { status: "error", message: "Confira o e-mail." },
};

/**
 * "Avise-me quando chegar". Rate-limited by IP before reaching the database; the function only
 * accepts sold-out variants on sale and caps requests per address. The e-mail goes out once, when
 * the stock comes back, and the request is deleted then.
 */
export async function requestStockAlert(input: { variantId: string; email: string }): Promise<FormState> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Confira o e-mail." };
  if (!(await allowStockAlertRequest())) return MESSAGES.too_many;

  const user = await getSessionUser();
  const { data, error } = await createAdminClient().rpc("request_stock_alert", {
    p_variant_id: parsed.data.variantId,
    p_email: parsed.data.email,
    p_user_id: user?.id,
  });
  if (error) {
    console.error("stock alert request failed", error.message);
    return { status: "error", message: "Não foi possível registrar o aviso. Tente de novo." };
  }
  return MESSAGES[data] ?? MESSAGES.too_many;
}
