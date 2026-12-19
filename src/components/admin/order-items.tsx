"use client";

import { ArrowsLeftRight, Info } from "@phosphor-icons/react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";

import { swapOrderItem, type ActionResult } from "@/app/actions/admin/orders";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/field";
import { formatBRL } from "@/lib/money";

export type AdminOrderItem = {
  id: string;
  productName: string;
  variantName: string;
  sku: string;
  quantity: number;
  totalCents: number;
  /** Null when the variant no longer exists (the order keeps the name it was sold with). */
  product: {
    id: string;
    slug: string;
    isActive: boolean;
    brand: string | null;
    modelCode: string | null;
    stock: number;
    images: { url: string; alt: string }[];
  } | null;
  /** Variants at the same price with enough stock, when the order can still change. */
  swapOptions: { variantId: string; label: string; stock: number }[] | null;
};

const OFFLINE: ActionResult = { error: "Sem conexão com a loja. Confira a internet e tente de novo." };

function Modal({
  dialog,
  title,
  children,
}: {
  dialog: React.RefObject<HTMLDialogElement | null>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <dialog
      ref={dialog}
      onClick={(event) => event.target === dialog.current && dialog.current?.close()}
      className="m-auto w-[min(100%-2rem,36rem)] rounded-3xl bg-white p-0 text-ink shadow-card backdrop:bg-ink/40"
    >
      <div className="grid gap-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="rounded-full px-3 py-1 text-sm font-semibold text-wine hover:bg-wine/5"
          >
            Fechar
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function ItemRow({ orderId, item }: { orderId: string; item: AdminOrderItem }) {
  const details = useRef<HTMLDialogElement>(null);
  const swap = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState("");
  const [result, setResult] = useState<ActionResult>({});
  const [pending, start] = useTransition();
  const cover = item.product?.images[0];

  return (
    <li className="flex gap-3 py-3 text-sm">
      <button
        type="button"
        onClick={() => details.current?.showModal()}
        className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-blush"
        aria-label={`Ver detalhes de ${item.productName}`}
      >
        {cover ? <Image src={cover.url} alt="" fill sizes="56px" className="object-cover" /> : null}
      </button>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{item.productName}</p>
        <p className="text-ink-muted">
          {item.variantName} · {item.quantity} {item.quantity === 1 ? "unidade" : "unidades"}
        </p>
        <p className="text-xs text-ink-muted">
          SKU {item.sku}
          {item.product?.modelCode ? ` · Cód. ${item.product.modelCode}` : ""}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => details.current?.showModal()}
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-semibold text-wine hover:border-wine/40"
          >
            <Info size={14} aria-hidden="true" />
            Detalhes
          </button>
          {item.swapOptions ? (
            <button
              type="button"
              onClick={() => {
                setResult({});
                swap.current?.showModal();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-semibold text-wine hover:border-wine/40"
            >
              <ArrowsLeftRight size={14} aria-hidden="true" />
              Trocar
            </button>
          ) : null}
        </div>
      </div>
      <p className="shrink-0 font-semibold tabular-nums">{formatBRL(item.totalCents)}</p>

      <Modal dialog={details} title={item.productName}>
        {item.product?.images.length ? (
          <div className="flex snap-x gap-2 overflow-x-auto pb-1">
            {item.product.images.map((image, index) => (
              <div key={`${index}-${image.url}`} className="relative size-40 shrink-0 snap-start overflow-hidden rounded-2xl bg-blush">
                <Image src={image.url} alt={image.alt} fill sizes="160px" className="object-cover" />
              </div>
            ))}
          </div>
        ) : null}
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {[
            ["Variante", item.variantName],
            ["Quantidade", String(item.quantity)],
            ["SKU", item.sku],
            ["Código do fabricante", item.product?.modelCode ?? "—"],
            ["Marca", item.product?.brand ?? "—"],
            ["Estoque agora", item.product ? String(item.product.stock) : "—"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-ink-muted">{label}</dt>
              <dd className="mt-0.5 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {item.product ? (
          <div className="flex flex-wrap gap-3 text-sm font-semibold">
            <Link href={`/admin/produtos/${item.product.id}`} className="text-wine hover:underline">
              Abrir no painel
            </Link>
            {item.product.isActive ? (
              <a href={`/produtos/${item.product.slug}`} target="_blank" rel="noreferrer" className="text-wine hover:underline">
                Ver na loja
              </a>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">Este produto não existe mais no catálogo.</p>
        )}
      </Modal>

      {item.swapOptions ? (
        <Modal dialog={swap} title="Trocar item do pedido">
          <p className="text-sm text-ink-muted">
            Troca <strong className="text-ink">{item.productName} ({item.variantName})</strong> por outro produto do mesmo
            preço. O total e o pagamento não mudam; o estoque volta para o item antigo e sai do novo.
          </p>
          {result.error ? <FormAlert>{result.error}</FormAlert> : null}
          {result.notice ? <FormAlert tone="success">{result.notice}</FormAlert> : null}
          {item.swapOptions.length ? (
            <>
              <fieldset className="grid max-h-72 gap-2 overflow-y-auto">
                <legend className="sr-only">Trocar por</legend>
                {item.swapOptions.map((option) => (
                  <label
                    key={option.variantId}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3 text-sm ${
                      choice === option.variantId ? "border-wine bg-wine/5" : "border-line"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name={`swap-${item.id}`}
                        value={option.variantId}
                        checked={choice === option.variantId}
                        onChange={() => setChoice(option.variantId)}
                        className="accent-wine"
                      />
                      {option.label}
                    </span>
                    <span className="shrink-0 text-xs text-ink-muted">{option.stock} em estoque</span>
                  </label>
                ))}
              </fieldset>
              <Button
                disabled={!choice || pending}
                onClick={() =>
                  start(async () => {
                    const outcome = await swapOrderItem(orderId, item.id, choice).catch(() => OFFLINE);
                    setResult(outcome);
                    if (outcome.notice) setChoice("");
                  })
                }
              >
                {pending ? "Trocando..." : "Confirmar troca"}
              </Button>
            </>
          ) : (
            <p className="text-sm text-ink-muted">Nenhum outro produto com o mesmo preço e estoque disponível.</p>
          )}
        </Modal>
      ) : null}
    </li>
  );
}

/** Items of an order in the panel: photo, codes and details of each, and the swap (same price). */
export function OrderItems({ orderId, items }: { orderId: string; items: AdminOrderItem[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <ItemRow key={item.id} orderId={orderId} item={item} />
      ))}
    </ul>
  );
}
