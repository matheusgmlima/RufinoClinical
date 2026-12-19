"use client";

import { useState, useTransition } from "react";

import { changeOrderShipping, type ActionResult } from "@/app/actions/admin/orders";
import { Button } from "@/components/ui/button";
import { FormAlert, inputClass } from "@/components/ui/field";

const OPTIONS = [
  { value: "moto", label: "Entrega Flash (motoboy)" },
  { value: "car", label: "Entrega Flash (carro)" },
  { value: "pickup", label: "Retirada na loja" },
  { value: "pac", label: "Correios PAC" },
  { value: "sedex", label: "Correios SEDEX" },
];

/** Changes how an order travels when the customer asks; the amount charged stays the same. */
export function ShippingChange({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const [result, setResult] = useState<ActionResult>({});
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <div className="grid gap-2">
        {result.notice ? <FormAlert tone="success">{result.notice}</FormAlert> : null}
        <button
          type="button"
          onClick={() => {
            setResult({});
            setOpen(true);
          }}
          className="justify-self-start text-sm font-semibold text-wine hover:underline"
        >
          Alterar forma de entrega
        </button>
      </div>
    );
  }

  return (
    <div className="grid gap-3 rounded-2xl border border-line p-4">
      <p className="text-sm text-ink-muted">
        Use quando o cliente pedir outra forma de entrega. O valor cobrado não muda; se houver diferença de frete,
        acerte direto com o cliente.
      </p>
      {result.error ? <FormAlert>{result.error}</FormAlert> : null}
      <label htmlFor={`ship-${orderId}`} className="sr-only">
        Nova forma de entrega
      </label>
      <select
        id={`ship-${orderId}`}
        value={choice}
        onChange={(event) => setChoice(event.target.value)}
        className={inputClass}
      >
        <option value="">Escolha a nova forma</option>
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!choice || pending}
          onClick={() =>
            start(async () => {
              const outcome: ActionResult = await changeOrderShipping(orderId, choice).catch(() => ({
                error: "Sem conexão com a loja. Confira a internet e tente de novo.",
              }));
              setResult(outcome);
              if (outcome.notice) {
                setOpen(false);
                setChoice("");
              }
            })
          }
        >
          {pending ? "Salvando..." : "Salvar"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
