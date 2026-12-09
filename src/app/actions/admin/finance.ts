"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { adminClient } from "@/lib/auth/admin";
import { fieldErrors, type FormState } from "@/lib/forms";
import { parseBRL } from "@/lib/money";

// Costs and fees behind the profit report. Every action re-checks the admin session (row in
// admin_users + MFA); RLS on order_costs and the column grants are the second barrier.

const DENIED: FormState = { status: "error", message: "Acesso negado. Entre de novo no painel." };

/** "18,41" -> 1841; "0" is valid (nothing paid). */
const money = (example: string, max = 1000000) =>
  z.string().transform((value, ctx) => {
    const trimmed = value.trim();
    const parsed = /^0+([.,]0+)?$/.test(trimmed) ? 0 : parseBRL(trimmed);
    if (parsed === null || parsed > max) {
      ctx.issues.push({ code: "custom", message: `Valor inválido. Exemplo: ${example}.`, input: value });
      return z.NEVER;
    }
    return parsed;
  });

/** What the store paid to deliver an order (courier app, car, Correios label). Blank clears it. */
export async function saveShippingPaid(orderId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await adminClient();
  if (!supabase || !z.uuid().safeParse(orderId).success) return DENIED;
  const raw = String(formData.get("shipping_paid") ?? "").trim();
  const parsed = raw === "" ? { success: true as const, data: null } : money("18,41").safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: { shipping_paid: "Valor inválido. Exemplo: 18,41." } };

  const { data, error } = await supabase
    .from("order_costs")
    .update({ shipping_paid_cents: parsed.data })
    .eq("order_id", orderId)
    .select("order_id");
  if (error || !data?.length) return { status: "error", message: "Não foi possível salvar o frete pago." };
  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath("/admin/financeiro");
  return { status: "ok", message: "Frete pago salvo." };
}

const percent = z
  .string()
  .trim()
  .transform((value) => Number(value.replace(",", ".")))
  .refine((value) => Number.isFinite(value) && value >= 0 && value <= 20, "Use de 0 a 20%.")
  .transform((value) => Math.round(value * 100) / 100);

const feesSchema = z.object({
  fee_card_percent: percent,
  fee_pix_percent: percent,
  fee_boleto_cents: money("3,49", 10000),
});

/** Mercado Pago rates used to estimate each sale's fee. */
export async function saveFees(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await adminClient();
  if (!supabase) return DENIED;
  const text = (name: string) => String(formData.get(name) ?? "");
  const parsed = feesSchema.safeParse({
    fee_card_percent: text("fee_card_percent"),
    fee_pix_percent: text("fee_pix_percent"),
    fee_boleto_cents: text("fee_boleto"),
  });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    errors.fee_boleto ??= errors.fee_boleto_cents;
    return { status: "error", fieldErrors: errors };
  }
  const { data, error } = await supabase.from("store_settings").update(parsed.data).eq("id", true).select("id");
  if (error || !data?.length) return { status: "error", message: "Não foi possível salvar as taxas." };
  revalidatePath("/admin/financeiro");
  return { status: "ok", message: "Taxas salvas." };
}
