"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/field";
import { authErrorMessage } from "@/lib/auth/errors";
import { createClient } from "@/lib/supabase/client";

type Enrollment = { factorId: string; qrCode: string; secret: string; uri: string };

/**
 * Second factor for the admin panel (TOTP app such as Google Authenticator). Runs in the browser
 * so Supabase rate-limits by the admin's own IP; a verified code upgrades the session to aal2.
 */
export function MfaForm({ factorId }: { factorId: string | null }) {
  const router = useRouter();
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const activeFactor = factorId ?? enrollment?.factorId ?? null;

  async function enroll() {
    setPending(true);
    setError(null);
    const { auth } = createClient();
    // A setup that was never confirmed would block a new one with the same name.
    const { data: factors } = await auth.mfa.listFactors();
    for (const stale of factors?.all.filter((f) => f.status === "unverified") ?? []) {
      await auth.mfa.unenroll({ factorId: stale.id });
    }
    const { data, error } = await auth.mfa.enroll({ factorType: "totp", friendlyName: "Rufino Clinical" });
    setPending(false);
    if (error || !data) return setError(authErrorMessage(error));
    setEnrollment({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri });
  }

  async function copySecret() {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeFactor) return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "").replace(/\D/g, "");
    setPending(true);
    setError(null);
    const mfa = createClient().auth.mfa;
    let { error } = await mfa.challengeAndVerify({ factorId: activeFactor, code });
    // Supabase requires the challenge and the verify from the same IP; mobile networks and
    // proxies sometimes switch between the two calls, so a fresh pair usually succeeds.
    for (let retry = 0; retry < 2 && error?.code === "mfa_ip_address_mismatch"; retry++) {
      ({ error } = await mfa.challengeAndVerify({ factorId: activeFactor, code }));
    }
    setPending(false);
    if (error) return setError(authErrorMessage(error));
    router.replace("/admin");
    router.refresh();
  }

  if (!activeFactor) {
    return (
      <div className="grid gap-5">
        {error ? <FormAlert>{error}</FormAlert> : null}
        <p className="text-ink-muted">
          O painel pede um código do celular além da senha. No iPhone, o app Senhas já faz isso. No Android, instale o
          Google Authenticator. Depois, toque no botão abaixo.
        </p>
        <Button size="lg" onClick={enroll} disabled={pending} className="w-full sm:w-auto">
          {pending ? "Preparando..." : "Configurar verificação"}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={verify} className="grid gap-5">
      {error ? <FormAlert>{error}</FormAlert> : null}
      {enrollment ? (
        <div className="grid gap-4 rounded-2xl border border-line bg-white p-5">
          {/* On the phone that will hold the codes, the otpauth link opens the authenticator (on iPhone,
              the built-in Passwords app) with everything filled in: no QR code to read. */}
          <div className="grid gap-2">
            <p className="text-sm font-semibold text-ink">No celular</p>
            <a
              href={enrollment.uri}
              className="inline-flex h-12 items-center justify-center rounded-full bg-wine px-6 text-sm font-semibold text-cream hover:bg-wine-deep"
            >
              Adicionar ao app autenticador
            </a>
            <p className="text-sm text-ink-muted">
              No iPhone, abre o app Senhas (não precisa baixar nada): toque em salvar e volte para esta tela. No Android,
              abre o Google Authenticator.
            </p>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-wine">Não abriu? Use a chave ou o QR Code</summary>
            <div className="mt-3 grid gap-3">
              <p className="text-ink-muted">
                No app autenticador, escolha &quot;Inserir chave de configuração&quot; e cole esta chave:
              </p>
              <code className="select-all break-all rounded-lg bg-blush px-3 py-2 font-semibold text-ink">
                {enrollment.secret}
              </code>
              <Button variant="secondary" onClick={copySecret} className="justify-self-start">
                {copied ? "Chave copiada" : "Copiar chave"}
              </Button>
              <p className="text-ink-muted">Ou, de outro aparelho, leia o QR Code:</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- SVG data URL from Supabase */}
              <img src={enrollment.qrCode} alt="QR Code para o app autenticador" width={184} height={184} />
            </div>
          </details>
          <p className="text-sm text-ink-muted">Depois, digite abaixo os 6 números que o app mostra.</p>
        </div>
      ) : null}
      <Field id="code" label="Código de 6 dígitos do app">
        <Input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          autoFocus
          className="tracking-[0.3em]"
        />
      </Field>
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? "Verificando..." : "Entrar no painel"}
      </Button>
    </form>
  );
}
