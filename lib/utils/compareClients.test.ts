import { describe, expect, it } from "vitest";
import { compareClients } from "./compareClients.js";

describe("compareClients", () => {
  it("orders by count", () => {
    expect(compareClients(2, 5)).toBeLessThan(0);
    expect(compareClients(5, 2)).toBeGreaterThan(0);
    expect(compareClients(3, 3)).toBe(0);
  });

  it("treats a missing count as 0", () => {
    expect(compareClients(undefined, 5)).toBe(-5);
    expect(compareClients(5, undefined)).toBe(5);
    expect(compareClients(undefined, 0)).toBe(0);
    expect(compareClients()).toBe(0);
  });
});
