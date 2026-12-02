import { ArrowSquareOut, SignOut } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";

import { signOut } from "@/app/actions/auth";
import { AdminMenu } from "@/components/admin/admin-menu";
import { Logo } from "@/components/brand/logo";
import { requireAdmin } from "@/lib/auth/admin";

export const metadata: Metadata = {
  title: { default: "Painel", template: "%s | Painel Rufino Clinical" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { user } = await requireAdmin();
  return (
    <div data-admin-shell className="flex flex-1 flex-col bg-blush/70 lg:flex-row">
      <aside className="on-dark bg-wine-deep text-cream lg:w-64 lg:shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:sticky lg:top-0 lg:block lg:space-y-5 lg:px-5 lg:py-8">
          <Link href="/admin" aria-label="Painel, visão geral" className="inline-block rounded-md">
            <Logo tone="cream" className="h-7 w-auto" />
          </Link>
          <AdminMenu
            email={user.email ?? ""}
            footer={
              <div className="grid grid-cols-2 gap-1 border-t border-cream/15 pt-3 lg:block lg:space-y-1 lg:pt-4">
                <Link
                  href="/"
                  className="flex h-11 items-center gap-3 rounded-full px-4 text-sm text-cream/75 hover:bg-cream/10 hover:text-cream"
                >
                  <ArrowSquareOut size={18} aria-hidden="true" />
                  Ver a loja
                </Link>
                <form action={signOut}>
                  <button
                    type="submit"
                    className="flex h-11 w-full items-center gap-3 rounded-full px-4 text-sm text-cream/75 hover:bg-cream/10 hover:text-cream"
                  >
                    <SignOut size={18} aria-hidden="true" />
                    Sair
                  </button>
                </form>
              </div>
            }
          />
        </div>
      </aside>
      <div data-admin-content className="min-w-0 flex-1 px-4 py-8 lg:px-10 lg:py-10">
        {children}
      </div>
    </div>
  );
}
