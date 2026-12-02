"use client";

import { List, X } from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { AdminNav } from "./admin-nav";

const TITLES: [string, string][] = [
  ["/admin/pedidos", "Pedidos"],
  ["/admin/produtos", "Produtos"],
  ["/admin/categorias", "Categorias"],
  ["/admin/cupons", "Cupons"],
  ["/admin/configuracoes", "Configurações"],
  ["/admin/auditoria", "Auditoria"],
];

/**
 * Phone: a bar with the current section and a Menu button that opens every section at once.
 * Wide screens: the sidebar, always open. `footer` holds the store link and sign out.
 */
export function AdminMenu({ email, footer }: { email: string; footer: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const section = TITLES.find(([href]) => pathname.startsWith(href))?.[1] ?? "Visão geral";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="admin-menu"
        className="inline-flex h-11 items-center gap-2 rounded-full border border-cream/25 px-4 text-sm font-medium text-cream lg:hidden"
      >
        {open ? <X size={18} aria-hidden="true" /> : <List size={18} aria-hidden="true" />}
        {open ? "Fechar" : section}
      </button>
      <div id="admin-menu" className={`${open ? "grid" : "hidden"} basis-full gap-4 pt-2 lg:grid lg:pt-0`}>
        <p className="min-w-0 truncate text-xs text-cream/70 lg:order-first">{email}</p>
        <AdminNav onNavigate={() => setOpen(false)} />
        {footer}
      </div>
    </>
  );
}
