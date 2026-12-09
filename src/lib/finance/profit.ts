import type { Enums } from "@/lib/supabase/database.types";

// Profit of an order, the way the store sees it: what came in (total paid, shipping included)
// minus what went out (goods at purchase cost, the gateway fee and the shipping the store paid).
// Taxes and other expenses are not included.

export type Fees = { cardPercent: number; pixPercent: number; boletoCents: number };

export type OrderMoney = {
  total_cents: number;
  payment_method: Enums<"payment_method"> | null;
  goods_cost_cents: number;
  shipping_paid_cents: number | null;
  /** Pickup orders cost no shipping; others count it once the admin types it in. */
  shipping_method: Enums<"shipping_method">;
};

/** Mercado Pago fee for one payment, from the rates in settings. */
export function gatewayFeeCents(total: number, method: Enums<"payment_method"> | null, fees: Fees): number {
  switch (method) {
    case "credit_card":
      return Math.round((total * fees.cardPercent) / 100);
    case "pix":
      return Math.round((total * fees.pixPercent) / 100);
    case "boleto":
      return fees.boletoCents;
    default:
      return 0;
  }
}

export type OrderProfit = {
  revenue: number;
  goods: number;
  fee: number;
  shipping: number;
  profit: number;
  /** Shipping cost not typed in yet: the profit is still too high. */
  shippingMissing: boolean;
};

export function orderProfit(order: OrderMoney, fees: Fees): OrderProfit {
  const fee = gatewayFeeCents(order.total_cents, order.payment_method, fees);
  const shippingMissing = order.shipping_method !== "pickup" && order.shipping_paid_cents === null;
  const shipping = order.shipping_paid_cents ?? 0;
  return {
    revenue: order.total_cents,
    goods: order.goods_cost_cents,
    fee,
    shipping,
    profit: order.total_cents - order.goods_cost_cents - fee - shipping,
    shippingMissing,
  };
}

export function sumProfits(rows: OrderProfit[]): OrderProfit {
  return rows.reduce(
    (sum, row) => ({
      revenue: sum.revenue + row.revenue,
      goods: sum.goods + row.goods,
      fee: sum.fee + row.fee,
      shipping: sum.shipping + row.shipping,
      profit: sum.profit + row.profit,
      shippingMissing: sum.shippingMissing || row.shippingMissing,
    }),
    { revenue: 0, goods: 0, fee: 0, shipping: 0, profit: 0, shippingMissing: false },
  );
}

/** Margin over revenue, in percent with one decimal ("27,3%"); a dash without revenue. */
export function formatMargin(profit: number, revenue: number): string {
  if (revenue <= 0) return "—";
  return `${((profit / revenue) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;
}
