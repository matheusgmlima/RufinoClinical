"use client";

import {
  ChartLineUp,
  ClockCounterClockwise,
  Gear,
  Package,
  Receipt,
  SquaresFour,
  Tag,
  Ticket,
  type Icon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS: { href: string; label: string; icon: Icon }[] = [
  { href: "/admin", label: "Visão geral", icon: SquaresFour },
  { href: "/admin/pedidos", label: "Pedidos", icon: Receipt },
  { href: "/admin/produtos", label: "Produtos", icon: Package },
  { href: "/admin/categorias", label: "Categorias", icon: Tag },
  { href: "/admin/cupons", label: "Cupons", icon: Ticket },
  { href: "/admin/financeiro", label: "Financeiro", icon: ChartLineUp },
  { href: "/admin/configuracoes", label: "Configurações", icon: Gear },
  { href: "/admin/auditoria", label: "Auditoria", icon: ClockCounterClockwise },
];

/** Section links: a 2-column grid in the phone menu, a column in the sidebar. */
export function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Painel">
      <ul className="grid grid-cols-2 gap-1 lg:flex lg:flex-col">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const current = href === "/admin" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                onClick={onNavigate}
                className={`flex h-11 items-center gap-3 whitespace-nowrap rounded-full px-4 text-sm font-medium transition ${
                  current ? "bg-cream text-wine-deep" : "text-cream/85 hover:bg-cream/10 hover:text-cream"
                }`}
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
