"use client";

import { useState, useTransition } from "react";

import { setProductActive } from "@/app/actions/admin/catalog";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/field";

/** One tap to show the product in the store or hide it again. */
export function PublishToggle({ productId, active }: { productId: string; active: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();

  function toggle() {
    setError(undefined);
    start(async () => {
      const result = await setProductActive(productId, !active).catch(() => null);
      if (result?.status !== "ok") setError(result?.message ?? "Sem conexão. Tente de novo.");
    });
  }

  return (
    <div className="grid gap-2">
      <Button onClick={toggle} disabled={pending} variant={active ? "secondary" : "primary"} className="w-full sm:w-auto">
        {pending ? "Salvando..." : active ? "Tirar da loja" : "Publicar na loja"}
      </Button>
      {error ? <FormAlert>{error}</FormAlert> : null}
    </div>
  );
}
