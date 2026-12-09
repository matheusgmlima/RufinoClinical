import { COMPANY } from "@/lib/legal/company";

/** wa.me link to the store's WhatsApp, with an optional message already typed. Null without a phone. */
export function whatsappUrl(message?: string): string | null {
  const digits = COMPANY.phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const number = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

/** wa.me link to a customer's phone (Brazilian, with area code), with a message already typed. */
export function customerWhatsappUrl(phone: string, message?: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) return null;
  const number = digits.startsWith("55") && digits.length > 11 ? digits : `55${digits}`;
  return `https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
