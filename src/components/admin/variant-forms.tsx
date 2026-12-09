"use client";

import { Minus, Plus } from "@phosphor-icons/react";
import { useEffect, useRef, useState, useTransition } from "react";

import { saveVariant, setStock } from "@/app/actions/admin/catalog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { FormState } from "@/lib/forms";
import { centsToField } from "@/lib/money";

import { Checkbox, FormMessage } from "./fields";
import { useAdminForm } from "./use-admin-form";

export type VariantValues = {
  id: string;
  sku: string;
  name: string;
  price_cents: number;
  compare_at_price_cents: number | null;
  weight_grams: number;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  position: number;
  is_active: boolean;
  /** Purchase cost (admin-only table), for the profit report. */
  cost_cents?: number | null;
};

const decimal = (value: number) => String(value).replace(".", ",");

/** Adds a variant (no `variant`) or edits one. Field ids carry a prefix: several forms share the page. */
export function VariantForm({ productId, variant }: { productId: string; variant?: VariantValues }) {
  const { state, errors, onSubmit, pending } = useAdminForm(saveVariant.bind(null, productId, variant?.id ?? null));
  const form = useRef<HTMLFormElement>(null);
  const p = variant ? `v-${variant.id}` : "v-new";

  // A new variant clears the form for the next one; an edit keeps what was saved on screen.
  useEffect(() => {
    if (!variant && state.status === "ok") form.current?.reset();
  }, [state, variant]);

  return (
    <form ref={form} onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <Field id={`${p}-name`} label="Nome" error={errors.name} hint={variant ? undefined : "Ex.: P, M, G ou Único."}>
        <Input id={`${p}-name`} name="name" defaultValue={variant?.name} maxLength={80} hint={!variant} error={errors.name} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id={`${p}-price`} label="Preço (R$)" error={errors.price}>
          <Input
            id={`${p}-price`}
            name="price"
            inputMode="decimal"
            placeholder="49,90"
            defaultValue={variant ? centsToField(variant.price_cents) : ""}
            error={errors.price}
          />
        </Field>
        {variant ? (
          <Field id={`${p}-compare`} label="Preço riscado" error={errors.compare_at_price} optional>
            <Input
              id={`${p}-compare`}
              name="compare_at_price"
              inputMode="decimal"
              defaultValue={variant.compare_at_price_cents ? centsToField(variant.compare_at_price_cents) : ""}
              error={errors.compare_at_price}
            />
          </Field>
        ) : (
          <Field id={`${p}-stock`} label="Estoque" error={errors.initial_stock}>
            <Input id={`${p}-stock`} name="initial_stock" inputMode="numeric" placeholder="0" error={errors.initial_stock} />
          </Field>
        )}
      </div>
      <Field
        id={`${p}-cost`}
        label="Custo de compra (R$)"
        error={errors.cost}
        hint="Só aparece no painel. Usado no cálculo do lucro."
        optional
      >
        <Input
          id={`${p}-cost`}
          name="cost"
          inputMode="decimal"
          placeholder="25,00"
          defaultValue={variant?.cost_cents != null ? centsToField(variant.cost_cents) : ""}
          className="max-w-40"
          hint
          error={errors.cost}
        />
      </Field>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-semibold text-ink">Embalagem (para o frete)</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field id={`${p}-weight`} label="Peso (g)" error={errors.weight_grams}>
            <Input
              id={`${p}-weight`}
              name="weight_grams"
              inputMode="numeric"
              defaultValue={variant?.weight_grams}
              error={errors.weight_grams}
            />
          </Field>
          <Field id={`${p}-length`} label="Compr. (cm)" error={errors.length_cm}>
            <Input
              id={`${p}-length`}
              name="length_cm"
              inputMode="decimal"
              defaultValue={variant ? decimal(variant.length_cm) : ""}
              error={errors.length_cm}
            />
          </Field>
          <Field id={`${p}-width`} label="Largura (cm)" error={errors.width_cm}>
            <Input
              id={`${p}-width`}
              name="width_cm"
              inputMode="decimal"
              defaultValue={variant ? decimal(variant.width_cm) : ""}
              error={errors.width_cm}
            />
          </Field>
          <Field id={`${p}-height`} label="Altura (cm)" error={errors.height_cm}>
            <Input
              id={`${p}-height`}
              name="height_cm"
              inputMode="decimal"
              defaultValue={variant ? decimal(variant.height_cm) : ""}
              error={errors.height_cm}
            />
          </Field>
        </div>
      </fieldset>

      <details open={!!(errors.sku || errors.position || (!variant && errors.compare_at_price))}>
        <summary className="cursor-pointer text-sm font-semibold text-wine">Mais opções</summary>
        <div className="grid gap-4 pt-4">
          <div className="grid grid-cols-2 gap-3">
            <Field id={`${p}-sku`} label="Código (SKU)" error={errors.sku} optional>
              <Input
                id={`${p}-sku`}
                name="sku"
                defaultValue={variant?.sku}
                maxLength={40}
                autoComplete="off"
                className="uppercase"
                error={errors.sku}
              />
            </Field>
            <Field id={`${p}-position`} label="Ordem" error={errors.position}>
              <Input
                id={`${p}-position`}
                name="position"
                inputMode="numeric"
                defaultValue={variant?.position ?? 0}
                error={errors.position}
              />
            </Field>
          </div>
          {variant ? null : (
            <Field id={`${p}-compare`} label="Preço riscado (R$)" error={errors.compare_at_price} optional>
              <Input id={`${p}-compare`} name="compare_at_price" inputMode="decimal" error={errors.compare_at_price} />
            </Field>
          )}
          <Checkbox
            id={`${p}-active`}
            name="is_active"
            label="Disponível para venda"
            defaultChecked={variant?.is_active ?? true}
          />
        </div>
      </details>

      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Salvando..." : variant ? "Salvar" : "Adicionar"}
      </Button>
    </form>
  );
}

const stepClass =
  "inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink transition active:scale-95 disabled:opacity-40";

/** Stock as a number with − and +; Save appears once it changes. */
export function StockStepper({ productId, variantId, stock }: { productId: string; variantId: string; stock: number }) {
  const [value, setValue] = useState(String(stock));
  const [result, setResult] = useState<FormState>({ status: "idle" });
  const [pending, start] = useTransition();
  const id = `stock-${variantId}`;
  const parsed = /^\d{1,6}$/.test(value) ? Number(value) : null;
  const current = parsed ?? stock;

  function change(next: string) {
    setResult({ status: "idle" });
    setValue(next);
  }

  function save() {
    if (parsed === null) {
      setResult({ status: "error", message: "Use um número inteiro." });
      return;
    }
    start(async () => {
      const saved = await setStock(productId, variantId, stock, parsed).catch(() => null);
      setResult(saved ?? { status: "error", message: "Sem conexão. Tente de novo." });
    });
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="mr-auto text-sm font-semibold text-ink">
          Estoque
        </label>
        <button
          type="button"
          className={stepClass}
          onClick={() => change(String(Math.max(0, current - 1)))}
          disabled={pending || current <= 0}
          aria-label="Tirar 1"
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <input
          id={id}
          value={value}
          inputMode="numeric"
          onChange={(event) => change(event.target.value.replace(/\D/g, "").slice(0, 6))}
          onFocus={(event) => event.target.select()}
          className="h-12 w-16 rounded-xl border border-line bg-white text-center text-lg font-semibold tabular-nums text-ink focus:border-wine focus:outline-none focus:ring-2 focus:ring-wine/20"
        />
        <button
          type="button"
          className={stepClass}
          onClick={() => change(String(current + 1))}
          disabled={pending}
          aria-label="Pôr mais 1"
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      {parsed !== stock ? (
        <div className="flex gap-2">
          <Button onClick={save} disabled={pending} className="flex-1">
            {pending ? "Salvando..." : `Salvar estoque: ${parsed ?? "?"}`}
          </Button>
          <Button variant="ghost" onClick={() => change(String(stock))} disabled={pending}>
            Desfazer
          </Button>
        </div>
      ) : null}
      {result.status === "error" && result.message ? (
        <p role="alert" className="text-sm font-medium text-wine">
          {result.message}
        </p>
      ) : null}
    </div>
  );
}
