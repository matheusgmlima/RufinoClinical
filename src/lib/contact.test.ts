import { describe, expect, it } from "vitest";

import { whatsappUrl } from "./contact";

describe("whatsappUrl", () => {
  it("builds a wa.me link with the country code and the message", () => {
    expect(whatsappUrl("Pedido #1004")).toBe("https://wa.me/5581999990804?text=Pedido%20%231004");
    expect(whatsappUrl()).toBe("https://wa.me/5581999990804");
  });
});
