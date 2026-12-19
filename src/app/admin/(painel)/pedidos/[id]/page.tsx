import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ShippingPaidForm } from "@/components/admin/finance-forms";
import { ArchiveOrder, OrderActions } from "@/components/admin/order-actions";
import { OrderItems, type AdminOrderItem } from "@/components/admin/order-items";
import { ShippingChange } from "@/components/admin/shipping-change";
import { productImageUrl } from "@/lib/catalog/images";
import { AdminHeader, Panel, StatusBadge } from "@/components/admin/ui";
import { OrderSummary } from "@/components/checkout/order-summary";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { formatMargin, orderProfit } from "@/lib/finance/profit";
import { formatBRL } from "@/lib/money";
import { orderStatusLabel, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/orders/status";
import { customerWhatsappUrl } from "@/lib/contact";
import { orderShippingLabel } from "@/lib/shipping/options";
import { formatCep, formatDocument, formatPhone } from "@/lib/validation/br";
import { formatOrderNumber } from "@/lib/orders/number";

export const metadata: Metadata = { title: "Pedido" };

const ORDER_FIELDS = `id, number, status, customer_name, customer_email, customer_phone, customer_document,
  shipping_address, shipping_method, shipping_service, shipping_tracking_code, subtotal_cents, discount_cents, payment_discount_cents, shipping_cents,
  total_cents, payment_method, installments, coupon_code, gateway_payment_id, created_at, paid_at, shipped_at, archived_at,
  delivered_at, canceled_at,
  items:order_items(id, variant_id, product_name, variant_name, sku, quantity, unit_price_cents, total_cents,
    variant:product_variants(stock_quantity, product:products(id, slug, is_active, brand, model_code,
      images:product_images(storage_path, alt, position)))),
  payments(id, provider_payment_id, status, status_detail, method, installments, amount_cents, created_at),
  note:order_notes(notes),
  costs:order_costs(goods_cost_cents, shipping_paid_cents, uncosted_items)`;

type Address = {
  recipient_name: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  state: string;
  zip_code: string;
};

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-ink">{children}</dd>
    </div>
  );
}

export default async function AdminOrderPage({ params }: PageProps<"/admin/pedidos/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: order }, { data: settings }, { data: isOwner }] = await Promise.all([
    supabase.from("orders").select(ORDER_FIELDS).eq("id", id).maybeSingle(),
    supabase.from("store_settings").select("fee_card_percent, fee_pix_percent, fee_boleto_cents").single(),
    supabase.rpc("is_store_owner"),
  ]);
  if (!order) notFound();
  const sold = ["paid", "preparing", "shipped", "delivered"].includes(order.status);
  const money =
    sold && order.costs && settings
      ? orderProfit(
          { ...order, ...order.costs },
          {
            cardPercent: Number(settings.fee_card_percent),
            pixPercent: Number(settings.fee_pix_percent),
            boletoCents: settings.fee_boleto_cents,
          },
        )
      : null;

  // Same-price swap (a wrong size or model picked by the customer), until the order leaves.
  const swappable = ["pending_payment", "paid", "preparing"].includes(order.status);
  const prices = [...new Set(order.items.map((item) => item.unit_price_cents))];
  const { data: candidates } = swappable
    ? await supabase
        .from("product_variants")
        .select("id, name, price_cents, stock_quantity, product:products!inner(name, is_active)")
        .eq("is_active", true)
        .eq("product.is_active", true)
        .in("price_cents", prices)
    : { data: null };
  const inOrder = new Set(order.items.map((item) => item.variant_id));
  const items: AdminOrderItem[] = order.items.map((item) => {
    const product = item.variant?.product ?? null;
    return {
      id: item.id,
      productName: item.product_name,
      variantName: item.variant_name,
      sku: item.sku,
      quantity: item.quantity,
      totalCents: item.total_cents,
      product: product
        ? {
            id: product.id,
            slug: product.slug,
            isActive: product.is_active,
            brand: product.brand,
            modelCode: product.model_code,
            stock: item.variant?.stock_quantity ?? 0,
            images: product.images
              .toSorted((a, b) => a.position - b.position)
              .map((image) => ({ url: productImageUrl(image.storage_path), alt: image.alt })),
          }
        : null,
      swapOptions: candidates
        ? candidates
            .filter(
              (option) =>
                option.price_cents === item.unit_price_cents &&
                option.stock_quantity >= item.quantity &&
                !inOrder.has(option.id),
            )
            .map((option) => ({
              variantId: option.id,
              label: `${option.product.name} · ${option.name}`,
              stock: option.stock_quantity,
            }))
            .toSorted((a, b) => a.label.localeCompare(b.label))
        : null,
    };
  });

  const address = order.shipping_address as Address;
  const refundable = !!order.gateway_payment_id && ["paid", "preparing", "shipped", "delivered"].includes(order.status);
  const timeline = [
    ["Pedido feito", order.created_at],
    ["Pagamento aprovado", order.paid_at],
    [orderStatusLabel("shipped", order.shipping_method), order.shipped_at],
    [orderStatusLabel("delivered", order.shipping_method), order.delivered_at],
    ["Cancelado", order.canceled_at],
  ].filter((entry): entry is [string, string] => !!entry[1]);

  return (
    <>
      <Link href="/admin/pedidos" className="text-sm font-semibold text-wine hover:underline">
        ← Pedidos
      </Link>
      <AdminHeader
        title={`Pedido ${formatOrderNumber(order.number)}`}
        lead={`${formatDateTime(order.created_at)}${order.payment_method ? ` · ${PAYMENT_METHOD_LABEL[order.payment_method]}` : ""}${order.installments && order.installments > 1 ? ` em ${order.installments}x` : ""}`}
        action={<StatusBadge status={order.status} method={order.shipping_method} />}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="grid content-start gap-6 xl:col-span-2">
          <Panel title="Itens">
            <OrderItems orderId={order.id} items={items} />
            <div className="mt-2 border-t border-line pt-4">
              <OrderSummary lines={[]} totals={order} />
            </div>
          </Panel>

          <Panel title="Pagamentos">
            {order.payments.length ? (
              <ul className="divide-y divide-line text-sm">
                {order.payments.map((payment) => (
                  <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span className="min-w-0">
                      <span className="font-medium">
                        {PAYMENT_STATUS_LABEL[payment.status] ?? payment.status}
                        {payment.status_detail ? ` · ${payment.status_detail}` : ""}
                      </span>
                      <span className="block text-xs text-ink-muted">
                        {formatDateTime(payment.created_at)}
                        {payment.method ? ` · ${PAYMENT_METHOD_LABEL[payment.method]}` : ""} · Mercado Pago{" "}
                        <span className="select-all">{payment.provider_payment_id}</span>
                      </span>
                    </span>
                    <span className="tabular-nums">{formatBRL(payment.amount_cents)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">Nenhuma cobrança gerada.</p>
            )}
          </Panel>

          <Panel title="Histórico">
            <ol className="grid gap-2 text-sm">
              {timeline.map(([label, date]) => (
                <li key={label} className="flex justify-between gap-4">
                  <span>{label}</span>
                  <span className="text-ink-muted tabular-nums">{formatDateTime(date)}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="grid content-start gap-6">
          {isOwner && (order.status === "canceled" || order.status === "refunded") ? (
            <Panel title="Arquivo">
              <ArchiveOrder orderId={order.id} archived={!!order.archived_at} />
            </Panel>
          ) : null}

          <Panel title="Ações">
            <OrderActions
              orderId={order.id}
              status={order.status}
              shippingMethod={order.shipping_method}
              notes={order.note?.notes ?? null}
              refundable={refundable}
              total={formatBRL(order.total_cents)}
            />
          </Panel>

          {money && order.costs ? (
            <Panel title="Financeiro">
              <dl className="grid gap-2 text-sm">
                {[
                  ["Recebido do cliente", formatBRL(money.revenue)],
                  [`Custo dos produtos${order.costs.uncosted_items ? " (incompleto)" : ""}`, `− ${formatBRL(money.goods)}`],
                  ["Taxa do Mercado Pago (estimada)", `− ${formatBRL(money.fee)}`],
                  ["Frete pago", money.shippingMissing ? "a lançar" : `− ${formatBRL(money.shipping)}`],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4">
                    <dt className="text-ink-muted">{label}</dt>
                    <dd className="tabular-nums">{value}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 border-t border-line pt-2 font-semibold">
                  <dt>Lucro{money.shippingMissing ? " (sem o frete)" : ""}</dt>
                  <dd className={`tabular-nums ${money.profit < 0 ? "text-wine" : ""}`}>
                    {formatBRL(money.profit)} · {formatMargin(money.profit, money.revenue)}
                  </dd>
                </div>
              </dl>
              {order.costs.uncosted_items ? (
                <p className="mt-3 text-xs text-ink-muted">
                  {order.costs.uncosted_items} item(ns) sem custo cadastrado quando o pedido foi feito.
                </p>
              ) : null}
              {order.shipping_method !== "pickup" ? (
                <div className="mt-4 border-t border-line pt-4">
                  <ShippingPaidForm orderId={order.id} paidCents={order.costs.shipping_paid_cents} />
                </div>
              ) : null}
            </Panel>
          ) : null}

          <Panel title="Cliente">
            <dl className="grid gap-3 text-sm">
              <Detail label="Nome">{order.customer_name}</Detail>
              <Detail label="E-mail">
                <a href={`mailto:${order.customer_email}`} className="text-wine hover:underline">
                  {order.customer_email}
                </a>
              </Detail>
              {order.customer_phone ? (
                <Detail label="WhatsApp">
                  <a
                    href={
                      customerWhatsappUrl(
                        order.customer_phone,
                        `Olá, ${order.customer_name.split(" ")[0]}! Aqui é da Rufino Clinical, sobre o seu pedido ${formatOrderNumber(order.number)}.`,
                      ) ?? undefined
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="text-wine hover:underline"
                  >
                    {formatPhone(order.customer_phone)}
                  </a>
                </Detail>
              ) : null}
              {order.customer_document ? (
                <Detail label={order.customer_document.length === 14 ? "CNPJ" : "CPF"}>
                  {formatDocument(order.customer_document)}
                </Detail>
              ) : null}
            </dl>
          </Panel>

          <Panel title="Entrega">
            <dl className="grid gap-3 text-sm">
              <Detail label="Forma">
                <span className={order.shipping_method === "standard" ? "" : "font-semibold text-wine"}>
                  {orderShippingLabel(order.shipping_method, order.shipping_service)}
                </span>
              </Detail>
              <Detail label="Destinatário">{address.recipient_name}</Detail>
              <Detail label={order.shipping_method === "pickup" ? "Endereço do cliente" : "Endereço"}>
                {address.street}, {address.number}
                {address.complement ? `, ${address.complement}` : ""}
                <br />
                {address.district}, {address.city} - {address.state}, {formatCep(address.zip_code)}
              </Detail>
              {order.shipping_tracking_code ? (
                <Detail label="Rastreio">
                  <span className="select-all font-semibold">{order.shipping_tracking_code}</span>
                </Detail>
              ) : null}
            </dl>
            {swappable ? (
              <div className="mt-4 border-t border-line pt-4">
                <ShippingChange orderId={order.id} />
              </div>
            ) : null}
          </Panel>
        </div>
      </div>
    </>
  );
}
