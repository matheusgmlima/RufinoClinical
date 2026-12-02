"use client";

import { BellSimple, Check } from "@phosphor-icons/react";
import { useState, useTransition } from "react";

import { requestStockAlert } from "@/app/actions/stock-alerts";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import type { FormState } from "@/lib/forms";

/** "Avise-me quando chegar" for a sold-out option. Signed-in visitors get their e-mail filled in. */
export function StockAlertForm({ variantId, defaultEmail }: { variantId: string; defaultEmail: string }) {
  const [email, setEmail] = useState(defaultEmail);
  const [result, setResult] = useState<FormState>({ status: "idle" });
  const [pending, start] = useTransition();
  const id = `alert-${variantId}`;

  if (result.status === "ok") {
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl bg-blush px-4 py-3 text-sm text-ink">
        <Check size={18} weight="bold" className="shrink-0 text-wine" aria-hidden="true" />
        {result.message}
      </p>
    );
  }

  return (
    <form
      className="grid gap-2 rounded-2xl border border-line p-4"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          setResult((await requestStockAlert({ variantId, email }).catch(() => null)) ?? {
            status: "error",
            message: "Sem conexão. Tente de novo.",
          });
        });
      }}
    >
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        Avise-me quando chegar
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={254}
          placeholder="seu@email.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={result.status === "error" ? true : undefined}
          aria-describedby={result.status === "error" ? `${id}-error` : undefined}
          className={inputClass}
        />
        <Button type="submit" variant="secondary" disabled={pending} className="h-12 shrink-0">
          <BellSimple size={18} aria-hidden="true" />
          {pending ? "Enviando..." : "Avisar"}
        </Button>
      </div>
      {result.status === "error" ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-wine">
          {result.message}
        </p>
      ) : (
        <p className="text-xs text-ink-muted">Enviamos um e-mail só, quando o produto voltar.</p>
      )}
    </form>
  );
}
