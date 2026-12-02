import { describe, expect, it } from "vitest";

import { formatOrderNumber } from "./number";

describe("formatOrderNumber", () => {
  it("pads to four digits", () => {
    expect(formatOrderNumber(1)).toBe("#0001");
    expect(formatOrderNumber(1042)).toBe("#1042");
    expect(formatOrderNumber(12345)).toBe("#12345");
  });
});
