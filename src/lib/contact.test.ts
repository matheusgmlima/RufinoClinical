import { describe, expect, it } from "vitest";

import { customerWhatsappUrl, whatsappUrl } from "./contact";

describe("whatsappUrl", () => {
  it("builds a wa.me link with the country code and the message", () => {
    expect(whatsappUrl("Pedido #1004")).toBe("https://wa.me/5581999990804?text=Pedido%20%231004");
    expect(whatsappUrl()).toBe("https://wa.me/5581999990804");
  });
});

describe("customerWhatsappUrl", () => {
  it("adds the country code and the message", () => {
    expect(customerWhatsappUrl("81988887777", "Oi!")).toBe("https://wa.me/5581988887777?text=Oi!");
    expect(customerWhatsappUrl("5581988887777")).toBe("https://wa.me/5581988887777");
  });

  it("rejects numbers that cannot be a Brazilian phone", () => {
    expect(customerWhatsappUrl("123")).toBeNull();
  });
});
