import { format as d3Format } from "d3-format";
import { describe, expect, it, vi } from "vitest";
import { uniqueTickValues, xAxisTickFormatter } from "./chart.js";

vi.mock("snabbdom", async () => ({
  h: (await import("snabbdom/build/h.js")).h,
  init: () => vi.fn(),
  classModule: {},
  eventListenersModule: {},
  propsModule: {},
  styleModule: {},
}));

describe("uniqueTickValues", () => {
  it("drops ticks whose integer format collapses into duplicate labels", () => {
    const fmt = d3Format(".0f");
    expect(uniqueTickValues([0, 0.5, 1, 1.5, 2], (t) => fmt(t))).toEqual([0, 1, 2]);
  });

  it("keeps every tick when the labels are distinct", () => {
    const fmt = d3Format(".2~s");
    expect(uniqueTickValues([0, 500, 1000], (t) => fmt(t) + "B/s")).toEqual([0, 500, 1000]);
  });

  it("keeps the last tick of a duplicate run so grid lines sit on labeled values", () => {
    const fmt = d3Format(".0f");
    expect(uniqueTickValues([1.5, 2, 2.5], (t) => fmt(t))).toEqual([2, 2.5]);
  });
});

describe("xAxisTickFormatter", () => {
  const midnight = new Date(2026, 11, 1, 0, 0);
  const noon = new Date(2026, 11, 1, 12, 0);

  it("uses time-of-day for spans up to one day", () => {
    expect(xAxisTickFormatter(12 * 36e5)(noon)).toBe("12:00");
    expect(xAxisTickFormatter(864e5)(midnight)).toBe("00:00");
  });

  it("labels day boundaries with the date for spans of one to two days", () => {
    const fmt = xAxisTickFormatter(30 * 36e5);
    expect(fmt(noon)).toBe("12:00");
    expect(fmt(midnight)).toBe("01.12.");
  });

  it("uses day.month for longer spans", () => {
    expect(xAxisTickFormatter(5 * 864e5)(noon)).toBe("01.12.");
    expect(xAxisTickFormatter(5 * 864e5)(midnight)).toBe("01.12.");
  });
});
