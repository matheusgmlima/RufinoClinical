import { describe, expect, it } from "vitest";

import { formatMargin, gatewayFeeCents, orderProfit, sumProfits } from "./profit";

const fees = { cardPercent: 3.98, pixPercent: 0.99, boletoCents: 349 };

describe("profit", () => {
  it("charges the gateway fee of each payment method", () => {
    expect(gatewayFeeCents(10000, "credit_card", fees)).toBe(398);
    expect(gatewayFeeCents(5490, "pix", fees)).toBe(54);
    expect(gatewayFeeCents(10000, "boleto", fees)).toBe(349);
    expect(gatewayFeeCents(10000, null, fees)).toBe(0);
  });

  it("takes goods, fee and the shipping paid out of what the customer paid", () => {
    const sale = orderProfit(
      { total_cents: 5490, payment_method: "pix", goods_cost_cents: 2500, shipping_paid_cents: 1841, shipping_method: "local" },
      fees,
    );
    expect(sale).toEqual({ revenue: 5490, goods: 2500, fee: 54, shipping: 1841, profit: 1095, shippingMissing: false });
  });

  it("flags delivered orders without the shipping cost, never pickups", () => {
    const base = { total_cents: 1000, payment_method: "pix" as const, goods_cost_cents: 500, shipping_paid_cents: null };
    expect(orderProfit({ ...base, shipping_method: "local" }, fees).shippingMissing).toBe(true);
    expect(orderProfit({ ...base, shipping_method: "pickup" }, fees).shippingMissing).toBe(false);
  });

  it("adds orders up and formats the margin", () => {
    const one = orderProfit(
      { total_cents: 1000, payment_method: null, goods_cost_cents: 600, shipping_paid_cents: 0, shipping_method: "standard" },
      fees,
    );
    const total = sumProfits([one, one]);
    expect(total.profit).toBe(800);
    expect(formatMargin(total.profit, total.revenue).replace(/\s/g, "")).toBe("40,0%");
    expect(formatMargin(0, 0)).toBe("—");
  });
});
