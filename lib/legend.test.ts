import { afterEach, describe, expect, it, vi } from "vitest";
import { Legend } from "./legend.js";
import { _ } from "./utils/language.js";

vi.mock("snabbdom", async () => ({
  h: (await import("snabbdom/build/h.js")).h,
  init: () => () => {},
  attributesModule: {},
  classModule: {},
  eventListenersModule: {},
  propsModule: {},
  styleModule: {},
}));
vi.mock("leaflet", () => ({}));

describe("Legend", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("counts a missing client count as 0 in the total", () => {
    vi.stubGlobal("document", { createTextNode: () => ({}) });
    const t = vi.spyOn(_, "t");
    const legend = Legend({} as Parameters<typeof Legend>[0]);

    legend.setData({
      nodes: { online: [{ clients: 2 }, {}, { clients: 3 }] },
    } as unknown as Parameters<typeof legend.setData>[0]);

    expect(t).toHaveBeenCalledWith("sidebar.clients", { smart_count: 5 });
  });
});
