import { z } from "zod";

import { formatBRL } from "@/lib/money";
import type { Enums } from "@/lib/supabase/database.types";

export type ShippingMethod = Enums<"shipping_method">;
export const SHIPPING_METHODS = ["standard", "local", "pickup"] as const satisfies readonly ShippingMethod[];

// One entry of private.shipping_options (quote_order and estimate_shipping).
const int = z.number().int();
export const shippingOptionSchema = z.object({
  method: z.enum(SHIPPING_METHODS),
  // Carrier service from a Melhor Envio quote ("Correios PAC"); absent with the flat regional rate.
  service_id: int.positive().optional(),
  service: z.string().optional(),
  price_cents: int,
  min_days: int.optional(),
  max_days: int.optional(),
  // Same-day delivery: motorcycle for small orders, car for large ones (by the cart's size).
  vehicle: z.enum(["moto", "car"]).optional(),
  cutoff: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
});
export type ShippingOption = z.infer<typeof shippingOptionSchema>;

export const SHIPPING_METHOD_LABEL: Record<ShippingMethod, string> = {
  standard: "Entrega pelos Correios ou transportadora",
  local: "Entrega no mesmo dia",
  pickup: "Retirar na loja",
};

// Nearby buyers see the courier first: it is what the store offers them over the carrier.
const ORDER: Record<ShippingMethod, number> = { local: 0, pickup: 1, standard: 2 };

export function sortShippingOptions(options: ShippingOption[]): ShippingOption[] {
  return options.toSorted((a, b) => ORDER[a.method] - ORDER[b.method]);
}

/** Title of an option: the carrier service when quoted, else the kind of delivery. */
export function shippingTitle(option: Pick<ShippingOption, "method" | "service">): string {
  return option.service ?? SHIPPING_METHOD_LABEL[option.method];
}

/** One option among several carrier services. */
export function shippingKey(option: Pick<ShippingOption, "method" | "service_id">): string {
  return option.method === "standard" ? `standard-${option.service_id ?? "flat"}` : option.method;
}

/** How an order travels, as saved on it (the carrier service, or the vehicle of a same-day delivery). */
export function orderShippingLabel(method: ShippingMethod, service: string | null): string {
  if (method === "local") return service?.includes("carro") ? "Entrega no mesmo dia (carro)" : "Entrega no mesmo dia (motoboy)";
  return method === "standard" && service && service !== "Entrega padrão" ? service : SHIPPING_METHOD_LABEL[method];
}

const SHIPPING_METHOD_SHORT: Record<ShippingMethod, string> = {
  standard: "Correios/transportadora",
  local: "Motoboy",
  pickup: "Retirada",
};

/** Short tag for order lists. */
export function orderShippingShort(method: ShippingMethod, service: string | null): string {
  return method === "local" && service?.includes("carro") ? "Carro" : SHIPPING_METHOD_SHORT[method];
}

/** Business days the store takes to post a carrier order. */
export const HANDLING_DAYS = 2;

/** "16:00" -> "16h", "16:30" -> "16h30". */
export function formatCutoff(cutoff: string): string {
  const [hours, minutes] = cutoff.split(":");
  return `${Number(hours)}h${minutes === "00" ? "" : minutes}`;
}

export function shippingPrice(option: ShippingOption): string {
  return option.price_cents === 0 ? "Grátis" : formatBRL(option.price_cents);
}

/** When it arrives, in one line. */
export function shippingDetail(option: ShippingOption): string {
  switch (option.method) {
    case "local":
      return `Chega hoje com pagamento confirmado até ${formatCutoff(option.cutoff ?? "16:00")}, todos os dias. Depois disso, no dia seguinte.`;
    case "pickup":
      return "Avisamos quando estiver pronto para retirar.";
    default:
      return option.min_days && option.max_days
        ? `Postagem em até ${HANDLING_DAYS} dias úteis e entrega em ${option.min_days} a ${option.max_days} dias úteis.`
        : "Prazo informado na postagem.";
  }
}
