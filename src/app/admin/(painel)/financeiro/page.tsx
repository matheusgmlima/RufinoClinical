import type { Metadata } from "next";
import Link from "next/link";

import { FeesForm } from "@/components/admin/finance-forms";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime, startOfMonthInSaoPaulo } from "@/lib/dates";
import { formatMargin, orderProfit, sumProfits, type Fees } from "@/lib/finance/profit";
import { formatBRL } from "@/lib/money";
import { formatOrderNumber } from "@/lib/orders/number";
import type { Enums } from "@/lib/supabase/database.types";

export const metadata: Metadata = { title: "Financeiro" };

const SOLD: Enums<"order_status">[] = ["paid", "preparing", "shipped", "delivered"];
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "2026-12" of the São Paulo month the instant falls in. */
function monthKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(date);
}

/** Start of the given month and of the next one, as ISO instants (São Paulo time). */
function monthRange(key: string): { start: string; end: string; prev: string; next: string } {
  const [year, month] = key.split("-").map(Number);
  const mid = (offset: number) => new Date(Date.UTC(year, month - 1 + offset, 15));
  return {
    start: startOfMonthInSaoPaulo(mid(0)),
    end: startOfMonthInSaoPaulo(mid(1)),
    prev: monthKey(mid(-1)),
    next: monthKey(mid(1)),
  };
}

export default async function FinancePage({ searchParams }: PageProps<"/admin/financeiro">) {
  const { supabase } = await requireAdmin();
  const { mes } = await searchParams;
  const current = monthKey(new Date());
  const key = typeof mes === "string" && MONTH.test(mes) && mes <= current ? mes : current;
  const range = monthRange(key);

  const [{ data: orders }, { data: settings }, { data: variants }] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, number, customer_name, paid_at, status, total_cents, payment_method, shipping_method, costs:order_costs(goods_cost_cents, shipping_paid_cents, uncosted_items)",
      )
      .in("status", SOLD)
      .gte("paid_at", range.start)
      .lt("paid_at", range.end)
      .order("paid_at", { ascending: false }),
    supabase.from("store_settings").select("fee_card_percent, fee_pix_percent, fee_boleto_cents").single(),
    supabase
      .from("product_variants")
      .select("id, name, price_cents, product:products!inner(name, is_active), cost:variant_costs(cost_cents)")
      .eq("is_active", true)
      .eq("product.is_active", true),
  ]);

  const fees: Fees = {
    cardPercent: Number(settings?.fee_card_percent ?? 0),
    pixPercent: Number(settings?.fee_pix_percent ?? 0),
    boletoCents: settings?.fee_boleto_cents ?? 0,
  };
  const rows = (orders ?? []).map((order) => ({
    order,
    money: orderProfit(
      {
        ...order,
        goods_cost_cents: order.costs?.goods_cost_cents ?? 0,
        shipping_paid_cents: order.costs?.shipping_paid_cents ?? null,
      },
      fees,
    ),
  }));
  const total = sumProfits(rows.map((row) => row.money));
  const missingShipping = rows.filter((row) => row.money.shippingMissing).length;
  const uncosted = rows.filter((row) => (row.order.costs?.uncosted_items ?? 0) > 0).length;

  // Margin of each product on sale, like the pricing sheet: price minus cost and the card fee.
  const products = (variants ?? [])
    .map((variant) => {
      const cost = variant.cost?.cost_cents ?? null;
      const fee = Math.round((variant.price_cents * fees.cardPercent) / 100);
      const profit = cost === null ? null : variant.price_cents - cost - fee;
      return { ...variant, cost, profit };
    })
    .toSorted((a, b) => (a.profit ?? Infinity) - (b.profit ?? Infinity) || a.product.name.localeCompare(b.product.name));

  const cards = [
    { label: "Faturamento", value: formatBRL(total.revenue), detail: `${rows.length} ${rows.length === 1 ? "venda" : "vendas"}` },
    { label: "Custo dos produtos", value: formatBRL(total.goods) },
    { label: "Taxas e frete pago", value: formatBRL(total.fee + total.shipping) },
    {
      label: "Lucro",
      value: formatBRL(total.profit),
      detail: `Margem ${formatMargin(total.profit, total.revenue)}`,
      strong: true,
    },
  ];

  return (
    <>
      <AdminHeader
        title="Financeiro"
        lead="Lucro das vendas pagas: o que o cliente pagou menos o custo dos produtos, a taxa do Mercado Pago e o frete pago. Não inclui impostos nem outras despesas."
      />

      <nav aria-label="Mês" className="mb-6 flex items-center gap-3">
        <Link href={`/admin/financeiro?mes=${range.prev}`} className="text-sm font-semibold text-wine hover:underline">
          ← Anterior
        </Link>
        <span className="min-w-40 text-center font-semibold capitalize">{monthName.format(new Date(`${key}-15T00:00:00Z`))}</span>
        {key < current ? (
          <Link href={`/admin/financeiro?mes=${range.next}`} className="text-sm font-semibold text-wine hover:underline">
            Próximo →
          </Link>
        ) : null}
      </nav>

      <ul className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {cards.map((card) => (
          <li
            key={card.label}
            className={`flex flex-col gap-1 rounded-3xl p-4 sm:p-5 ${card.strong ? "bg-wine text-cream shadow-card" : "surface"}`}
          >
            <span className={`text-sm ${card.strong ? "text-cream/85" : "text-ink-muted"}`}>{card.label}</span>
            <span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{card.value}</span>
            {card.detail ? (
              <span className={`text-xs ${card.strong ? "text-cream/85" : "text-ink-muted"}`}>{card.detail}</span>
            ) : null}
          </li>
        ))}
      </ul>

      {missingShipping || uncosted ? (
        <p className="mt-4 rounded-2xl bg-blush px-4 py-3 text-sm text-ink">
          {missingShipping
            ? `${missingShipping} ${missingShipping === 1 ? "venda está" : "vendas estão"} sem o frete pago lançado: o lucro real é menor. Abra o pedido e preencha "Frete pago pela loja". `
            : ""}
          {uncosted ? `${uncosted} ${uncosted === 1 ? "venda tem" : "vendas têm"} item sem custo cadastrado.` : ""}
        </p>
      ) : null}

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <Panel title="Vendas do mês">
            {rows.length ? (
              <div className="-mx-1 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-xs text-ink-muted">
                    <tr>
                      <th className="px-1 py-2 font-medium">Pedido</th>
                      <th className="px-1 py-2 text-right font-medium">Recebido</th>
                      <th className="px-1 py-2 text-right font-medium">Produtos</th>
                      <th className="px-1 py-2 text-right font-medium">Taxa</th>
                      <th className="px-1 py-2 text-right font-medium">Frete pago</th>
                      <th className="px-1 py-2 text-right font-medium">Lucro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map(({ order, money }) => (
                      <tr key={order.id}>
                        <td className="px-1 py-2.5">
                          <Link href={`/admin/pedidos/${order.id}`} className="font-semibold text-wine hover:underline">
                            {formatOrderNumber(order.number)}
                          </Link>
                          <span className="block text-xs text-ink-muted">
                            {order.customer_name.split(" ")[0]} · {order.paid_at ? formatDateTime(order.paid_at) : ""}
                          </span>
                        </td>
                        <td className="px-1 py-2.5 text-right tabular-nums">{formatBRL(money.revenue)}</td>
                        <td className="px-1 py-2.5 text-right tabular-nums">{formatBRL(money.goods)}</td>
                        <td className="px-1 py-2.5 text-right tabular-nums">{formatBRL(money.fee)}</td>
                        <td className="px-1 py-2.5 text-right tabular-nums">
                          {money.shippingMissing ? (
                            <Link href={`/admin/pedidos/${order.id}`} className="font-semibold text-wine hover:underline">
                              Lançar
                            </Link>
                          ) : (
                            formatBRL(money.shipping)
                          )}
                        </td>
                        <td className={`px-1 py-2.5 text-right font-semibold tabular-nums ${money.profit < 0 ? "text-wine" : ""}`}>
                          {formatBRL(money.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">Nenhuma venda paga neste mês.</p>
            )}
          </Panel>
        </div>

        <div className="grid content-start gap-6 xl:col-span-2">
          <Panel title="Margem por produto">
            <p className="mb-3 text-xs text-ink-muted">
              Preço de venda menos o custo de compra e a taxa do cartão, sem frete. O custo se edita em cada produto.
            </p>
            <ul className="divide-y divide-line text-sm">
              {products.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{item.product.name}</span>
                    <span className="text-xs text-ink-muted">
                      {item.name} · venda {formatBRL(item.price_cents)}
                      {item.cost !== null ? ` · custo ${formatBRL(item.cost)}` : ""}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 text-right tabular-nums ${item.profit !== null && item.profit < 0 ? "font-semibold text-wine" : ""}`}
                  >
                    {item.profit === null ? (
                      <span className="text-xs text-ink-muted">sem custo</span>
                    ) : (
                      <>
                        {formatBRL(item.profit)}
                        <span className="block text-xs text-ink-muted">{formatMargin(item.profit, item.price_cents)}</span>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Taxas do Mercado Pago">
            <p className="mb-4 text-xs text-ink-muted">
              Usadas para estimar a taxa de cada venda. Confira os valores em Seu negócio → Custos, no Mercado Pago.
            </p>
            {settings ? <FeesForm fees={{ ...settings, fee_card_percent: Number(settings.fee_card_percent), fee_pix_percent: Number(settings.fee_pix_percent) }} /> : null}
          </Panel>
        </div>
      </div>
    </>
  );
}
