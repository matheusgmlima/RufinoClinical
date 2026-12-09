import { describe, expect, it } from "vitest";

import { escapeHtml } from "./layout";
import { orderEmail, storeOrderEmail, type EmailOrder } from "./order-emails";

const order: EmailOrder = {
  id: "0b6f0c1e-0000-4000-8000-000000000001",
  number: 1042,
  customer_name: "Ana <script>alert(1)</script> Souza",
  payment_method: "pix",
  subtotal_cents: 9980,
  discount_cents: 998,
  payment_discount_cents: 449,
  shipping_cents: 1990,
  total_cents: 10523,
  coupon_code: "BEMVINDA10",
  shipping_method: "standard",
  shipping_tracking_code: "BR123456789BR",
  expires_at: "2026-10-01T02:30:00Z",
  items: [{ product_name: "Kinesio Tape <b>5 cm</b>", variant_name: "Bege", quantity: 2, total_cents: 9980 }],
};
const SITE = "https://loja.example";

describe("orderEmail", () => {
  it("escapes everything that came from the database", () => {
    const { html } = orderEmail("paid", order, SITE);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>5 cm</b>");
    expect(html).toContain("Kinesio Tape &lt;b&gt;5 cm&lt;/b&gt;");
    expect(html).toContain("Olá, Ana!");
  });

  it("asks for the payment with the deadline in São Paulo time", () => {
    const email = orderEmail("received", order, SITE);
    expect(email.subject).toBe("Pedido #1042 recebido: falta o pagamento");
    expect(email.html).toContain("30/09, 23:30");
    expect(email.html).toContain(`${SITE}/pedido/${order.id}`);
    expect(email.html).toContain("Ver o código Pix");
    expect(orderEmail("received", { ...order, payment_method: "boleto" }, SITE).html).toContain("Ver o boleto");
  });

  it("lists items and totals when the payment is approved", () => {
    const { subject, text } = orderEmail("paid", order, SITE);
    expect(subject).toBe("Pagamento aprovado: pedido #1042");
    expect(text.replace(/\s/g, " ")).toContain("Cupom BEMVINDA10: − R$ 9,98");
    expect(text.replace(/\s/g, " ")).toContain("Total: R$ 105,23");
  });

  it("carries the tracking code when shipped", () => {
    const { subject, html, text } = orderEmail("shipped", order, SITE);
    expect(subject).toBe("Pedido #1042 enviado");
    expect(html).toContain("BR123456789BR");
    expect(text).toContain("Código de rastreio: BR123456789BR");
  });

  it("tells a local delivery left with the courier, without tracking", () => {
    const local = { ...order, shipping_method: "local" as const, shipping_tracking_code: null };
    const { subject, text } = orderEmail("shipped", local, SITE);
    expect(subject).toBe("Pedido #1042 saiu para entrega");
    expect(text).toContain("está a caminho");
    expect(text).not.toContain("Correios");
    expect(orderEmail("paid", local, SITE).text).toContain("pelo WhatsApp o dia e o horário da entrega");
  });

  it("gives the pickup address when a pickup order is ready", () => {
    const pickup = {
      ...order,
      shipping_method: "pickup" as const,
      shipping_tracking_code: null,
      pickup: { address: "Rua <Um>, 10, Recife", hours: "Seg. a sex., 9h às 18h" },
    };
    const { subject, html, text } = orderEmail("shipped", pickup, SITE);
    expect(subject).toBe("Pedido #1042 pronto para retirada");
    expect(html).toContain("Rua &lt;Um&gt;, 10, Recife · Seg. a sex., 9h às 18h");
    expect(text).toContain("Rua <Um>, 10, Recife");
    expect(text).not.toContain("Correios");
  });

  it("explains how the refund arrives for each payment method", () => {
    expect(orderEmail("refunded", { ...order, payment_method: "credit_card" }, SITE).text).toContain("fatura");
    expect(orderEmail("refunded", order, SITE).text).toContain("conta de origem");
    expect(orderEmail("refunded", { ...order, payment_method: "boleto" }, SITE).text).toContain("dados bancários");
  });

  it("tells the store about a sale with a link to the panel", () => {
    const { subject, html, text } = storeOrderEmail("paid", { ...order, shipping_service: "Correios PAC" }, SITE);
    expect(subject).toBe("Nova venda: pedido #1042 (R$\u00a0105,23)");
    expect(html).toContain(`${SITE}/admin/pedidos/${order.id}`);
    expect(html).not.toContain("<script>");
    expect(text).toContain("Entrega: Correios PAC");
  });

  it("tells the store about an order still waiting for Pix", () => {
    const { subject, text } = storeOrderEmail("received", { ...order, payment_method: "pix" }, SITE);
    expect(subject).toBe("Novo pedido #1042: aguardando Pix (R$\u00a0105,23)");
    expect(text).toContain("ainda não pagou o Pix");
    expect(text).toContain(`${SITE}/admin/pedidos/${order.id}`);
  });

  it("greets without a name when there is none", () => {
    expect(orderEmail("paid", { ...order, customer_name: "  " }, SITE).text.startsWith("Olá!")).toBe(true);
  });
});

describe("escapeHtml", () => {
  it("escapes the five HTML special characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
