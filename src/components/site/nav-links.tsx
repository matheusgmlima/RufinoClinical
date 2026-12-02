"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Categories live as filters on /produtos; the header only points to the main places.
const ITEMS = [
  { href: "/produtos", label: "Produtos" },
  { href: "/#duvidas", label: "Dúvidas frequentes" },
  { href: "/trocas-e-devolucoes", label: "Trocas e devoluções" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="hidden h-full items-stretch gap-8 text-sm font-medium lg:flex">
      {ITEMS.map((item) => {
        const current = item.href === "/produtos" ? pathname.startsWith("/produtos") : pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`relative flex items-center transition-colors hover:text-wine after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-full after:bg-wine after:transition-opacity ${
              current ? "text-wine after:opacity-100" : "text-ink-muted after:opacity-0"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
