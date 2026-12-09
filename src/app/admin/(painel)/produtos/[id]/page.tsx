import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { deleteProduct } from "@/app/actions/admin/catalog";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ImageCard, ImageUpload } from "@/components/admin/image-manager";
import { ProductForm } from "@/components/admin/product-form";
import { PublishToggle } from "@/components/admin/publish-toggle";
import { ActiveBadge, Panel } from "@/components/admin/ui";
import { StockStepper, VariantForm } from "@/components/admin/variant-forms";
import { requireAdmin } from "@/lib/auth/admin";
import { productImageUrl } from "@/lib/catalog/images";
import { formatDateTime } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { formatOrderNumber } from "@/lib/orders/number";

export const metadata: Metadata = { title: "Produto" };

const PRODUCT_FIELDS = `id, category_id, slug, name, brand, model_code, short_description, description, usage_instructions,
  indications, anvisa_registration, is_active, is_featured, position, seo_title, seo_description, updated_at,
  variants:product_variants(id, sku, name, price_cents, compare_at_price_cents, stock_quantity, weight_grams,
    length_cm, width_cm, height_cm, position, is_active, cost:variant_costs(cost_cents),
    parts:variant_components!variant_components_bundle_variant_id_fkey(quantity),
    kits:variant_components!variant_components_component_variant_id_fkey(quantity)),
  images:product_images(id, storage_path, alt, position, variant_id)`;

const MOVEMENT_LABEL: Record<string, string> = {
  order_reserved: "Pedido",
  order_released: "Pedido cancelado",
  admin_adjustment: "Ajuste manual",
  bundle: "Kit e peças avulsas",
  return: "Devolução",
};

export default async function AdminProductPage({ params }: PageProps<"/admin/produtos/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: product }, { data: categories }, { data: movements }] = await Promise.all([
    supabase.from("products").select(PRODUCT_FIELDS).eq("id", id).maybeSingle(),
    supabase.from("categories").select("id, name").order("position").order("name"),
    supabase
      .from("stock_movements")
      .select("id, delta, reason, created_at, order:orders(id, number), variant:product_variants!inner(name, product_id)")
      .eq("variant.product_id", id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  if (!product) notFound();

  const { variants: variantRows, images: imageRows, ...fields } = product;
  const variants = variantRows.toSorted((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  const images = imageRows
    .toSorted((a, b) => a.position - b.position)
    .map(({ storage_path, ...image }) => ({ ...image, url: productImageUrl(storage_path) }));

  const total = variants.reduce((sum, variant) => sum + (variant.is_active ? variant.stock_quantity : 0), 0);

  return (
    <>
      <Link href="/admin/produtos" className="text-sm font-semibold text-wine hover:underline">
        ← Produtos
      </Link>
      <div className="mb-6 mt-3 grid gap-4 sm:flex sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{product.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-muted">
            <ActiveBadge active={product.is_active} />
            <span className="tabular-nums">{total} em estoque</span>
            {product.is_active ? (
              <Link href={`/produtos/${product.slug}`} className="font-semibold text-wine hover:underline">
                Ver na loja
              </Link>
            ) : null}
          </p>
        </div>
        <PublishToggle productId={product.id} active={product.is_active} />
      </div>

      {/* Phone: one column in order of use (stock, photos, details). Wide screens: two columns. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="contents xl:col-span-3 xl:grid xl:content-start xl:gap-6">
          <Panel title="Estoque e preço">
            {variants.length ? (
              <ul className="grid gap-3">
                {variants.map((variant) => (
                  <li key={variant.id} className="grid gap-3 rounded-2xl border border-line p-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 font-semibold">
                        {variant.name}
                        {variant.is_active ? null : <span className="font-normal text-ink-muted"> · pausada</span>}
                      </p>
                      <p className="shrink-0 tabular-nums">
                        {variant.compare_at_price_cents ? (
                          <s className="mr-2 text-sm text-ink-muted">{formatBRL(variant.compare_at_price_cents)}</s>
                        ) : null}
                        {formatBRL(variant.price_cents)}
                      </p>
                    </div>
                    {/* Keyed by the stock: a saved change comes back from the server and resets the field. */}
                    <StockStepper
                      key={variant.stock_quantity}
                      productId={product.id}
                      variantId={variant.id}
                      stock={variant.stock_quantity}
                    />
                    {variant.parts.length ? (
                      <p className="text-xs text-ink-muted">
                        Kit: o estoque é o número de kits completos que as peças avulsas formam. Mudar aqui muda o
                        estoque de cada peça.
                      </p>
                    ) : variant.kits.length ? (
                      <p className="text-xs text-ink-muted">
                        Esta peça também compõe um kit: cada venda ou ajuste aqui atualiza o estoque do kit.
                      </p>
                    ) : null}
                    <details className="border-t border-line pt-3">
                      <summary className="cursor-pointer text-sm font-semibold text-wine">
                        Editar preço e embalagem
                      </summary>
                      <div className="pt-4">
                        <VariantForm productId={product.id} variant={{ ...variant, cost_cents: variant.cost?.cost_cents ?? null }} />
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">Adicione a primeira variante (pode ser “Único”).</p>
            )}
            <details className="mt-3 rounded-2xl border border-dashed border-wine/30 p-4" open={!variants.length}>
              <summary className="cursor-pointer font-semibold text-wine">+ Adicionar variante</summary>
              <div className="pt-4">
                <VariantForm productId={product.id} />
              </div>
            </details>
          </Panel>

          <div className="order-1 xl:order-none">
            <Panel title="Dados do produto">
              <ProductForm product={fields} categories={categories ?? []} />
            </Panel>
          </div>
        </div>

        <div className="contents xl:col-span-2 xl:grid xl:content-start xl:gap-6">
          <Panel title="Fotos">
            <div className="grid gap-4">
              <ImageUpload productId={product.id} defaultAlt={product.name} />
              {images.length ? (
                <ul className="grid grid-cols-2 gap-3">
                  {images.map((image, index) => (
                    <ImageCard
                      key={image.id}
                      productId={product.id}
                      image={image}
                      cover={index === 0}
                      variants={variants.map(({ id: variantId, name }) => ({ id: variantId, name }))}
                    />
                  ))}
                </ul>
              ) : null}
            </div>
          </Panel>

          <details className="surface order-2 p-5 lg:p-6 xl:order-none">
            <summary className="cursor-pointer text-lg font-semibold text-ink">Histórico de estoque</summary>
            <div className="pt-4">
              {movements?.length ? (
                <ul className="divide-y divide-line text-sm">
                  {movements.map((movement) => (
                    <li key={movement.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block">
                          {MOVEMENT_LABEL[movement.reason] ?? movement.reason}
                          {movement.order ? (
                            <>
                              {" "}
                              <Link href={`/admin/pedidos/${movement.order.id}`} className="text-wine hover:underline">
                                {formatOrderNumber(movement.order.number)}
                              </Link>
                            </>
                          ) : null}
                        </span>
                        <span className="block text-xs text-ink-muted">
                          {movement.variant.name} · {formatDateTime(movement.created_at)}
                        </span>
                      </span>
                      <span className={`tabular-nums font-semibold ${movement.delta > 0 ? "text-ink" : "text-wine"}`}>
                        {movement.delta > 0 ? `+${movement.delta}` : movement.delta}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-muted">Nenhuma movimentação.</p>
              )}
            </div>
          </details>

          <div className="order-3 xl:order-none">
            <ConfirmDelete
              label="Excluir produto"
              question={`Excluir “${product.name}”? Isso não pode ser desfeito.`}
              action={deleteProduct.bind(null, product.id)}
            />
          </div>
        </div>
      </div>
    </>
  );
}
