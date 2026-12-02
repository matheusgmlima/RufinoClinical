import { describe, expect, it } from "vitest";

import { stockBackEmail } from "./stock-emails";

const SITE = "https://loja.example";

describe("stockBackEmail", () => {
  it("links to the product and names the option", () => {
    const { subject, html, text } = stockBackEmail(
      { productName: "Cinta <b>121</b>", productSlug: "rigel-121", variantName: "M" },
      SITE,
    );
    expect(subject).toBe("Chegou: Cinta <b>121</b> (M)");
    expect(html).toContain(`${SITE}/produtos/rigel-121`);
    expect(html).not.toContain("<b>121</b>");
    expect(text).toContain(`${SITE}/produtos/rigel-121`);
  });

  it("leaves out the single option name", () => {
    expect(stockBackEmail({ productName: "Placa", productSlug: "placa", variantName: "Único" }, SITE).subject).toBe(
      "Chegou: Placa",
    );
  });
});
