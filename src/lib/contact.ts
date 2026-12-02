import { COMPANY } from "@/lib/legal/company";

/** wa.me link to the store's WhatsApp, with an optional message already typed. Null without a phone. */
export function whatsappUrl(message?: string): string | null {
  const digits = COMPANY.phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const number = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
