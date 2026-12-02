import { button, layout, paragraph, strong } from "./layout";
import type { RenderedEmail } from "./order-emails";

// "Chegou": the product someone asked about is back in stock. Pure, like the order e-mails.

export type StockAlert = { productName: string; productSlug: string; variantName: string };

export function stockBackEmail(alert: StockAlert, siteUrl: string): RenderedEmail {
  const url = `${siteUrl}/produtos/${encodeURIComponent(alert.productSlug)}`;
  // "Único" is the only option of a product without sizes: no need to name it.
  const option = alert.variantName && alert.variantName !== "Único" ? ` (${alert.variantName})` : "";
  const subject = `Chegou: ${alert.productName}${option}`;
  const html =
    paragraph(`Boa notícia: ${strong(alert.productName + option)} voltou ao estoque da Rufino Clinical.`) +
    paragraph("As unidades são limitadas. Se ainda quiser, garanta a sua.") +
    button("Ver o produto", url) +
    paragraph("Você recebeu este aviso porque pediu para ser avisado. Ele é enviado uma vez só.");
  return {
    subject,
    html: layout({ title: "Voltou ao estoque", preheader: `${alert.productName}${option} está disponível.`, content: html, siteUrl }),
    text: [
      `${alert.productName}${option} voltou ao estoque da Rufino Clinical.`,
      "As unidades são limitadas. Se ainda quiser, garanta a sua.",
      url,
      "Você recebeu este aviso porque pediu para ser avisado. Ele é enviado uma vez só.",
    ].join("\n\n"),
  };
}
