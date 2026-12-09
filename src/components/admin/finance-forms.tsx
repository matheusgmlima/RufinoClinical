"use client";

import { saveFees, saveShippingPaid } from "@/app/actions/admin/finance";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { centsToField } from "@/lib/money";

import { FormMessage } from "./fields";
import { useAdminForm } from "./use-admin-form";

/** What the store paid to deliver the order (courier app, car or Correios label). */
export function ShippingPaidForm({ orderId, paidCents }: { orderId: string; paidCents: number | null }) {
  const { state, errors, onSubmit, pending } = useAdminForm(saveShippingPaid.bind(null, orderId));
  return (
    <form onSubmit={onSubmit} className="grid gap-3" noValidate>
      <FormMessage state={state} />
      <div className="flex flex-wrap items-end gap-3">
        <Field
          id="shipping_paid"
          label="Frete pago pela loja (R$)"
          error={errors.shipping_paid}
          hint="O que custou o motoboy, o carro ou a etiqueta."
        >
          <Input
            id="shipping_paid"
            inputMode="decimal"
            placeholder="18,41"
            defaultValue={paidCents === null ? "" : centsToField(paidCents)}
            className="max-w-36"
            hint
            error={errors.shipping_paid}
          />
        </Field>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}

type Fees = { fee_card_percent: number; fee_pix_percent: number; fee_boleto_cents: number };

/** Mercado Pago rates used to estimate the fee of each sale. */
export function FeesForm({ fees }: { fees: Fees }) {
  const { state, errors, onSubmit, pending } = useAdminForm(saveFees);
  const decimal = (value: number) => String(value).replace(".", ",");
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormMessage state={state} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field id="fee_card_percent" label="Cartão (%)" error={errors.fee_card_percent}>
          <Input
            id="fee_card_percent"
            inputMode="decimal"
            defaultValue={decimal(fees.fee_card_percent)}
            error={errors.fee_card_percent}
          />
        </Field>
        <Field id="fee_pix_percent" label="Pix (%)" error={errors.fee_pix_percent}>
          <Input id="fee_pix_percent" inputMode="decimal" defaultValue={decimal(fees.fee_pix_percent)} error={errors.fee_pix_percent} />
        </Field>
        <Field id="fee_boleto" label="Boleto (R$ por boleto)" error={errors.fee_boleto}>
          <Input id="fee_boleto" inputMode="decimal" defaultValue={centsToField(fees.fee_boleto_cents)} error={errors.fee_boleto} />
        </Field>
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Salvando..." : "Salvar taxas"}
      </Button>
    </form>
  );
}
