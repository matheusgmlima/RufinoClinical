import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotForm } from "@/components/auth/forgot-form";

export const metadata: Metadata = { title: "Recuperar senha", robots: { index: false, follow: false } };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/recuperar-senha">) {
  const { erro } = await searchParams;
  return (
    <AuthShell
      title="Recuperar senha"
      lead="Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha."
    >
      <ForgotForm otherDevice={erro === "aparelho"} />
    </AuthShell>
  );
}
