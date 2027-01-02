import { afterEach, describe, expect, it, vi } from "vitest";
import { main } from "./main.js";
import type { ObjectsLinksAndNodes } from "./datadistributor.js";

const setData = vi.fn();

vi.mock("leaflet", () => ({}));
// Its modules need a window at import.
vi.mock("snabbdom", () => ({ h: () => ({}), init: () => () => {} }));
vi.mock("./gui.js", () => ({ Gui: () => ({ setData }) }));
vi.mock("./utils/router.js", () => ({
  Router: class {
    setData() {}
    resolve() {}
  },
}));
vi.mock("./utils/language.js", () => ({ _: { phrases: { loaded: "" } }, Language: () => ({ init() {} }) }));
vi.mock("./utils/helper.js", async (original) => ({
  ...(await original<object>()),
  getJSON: async () => ({
    timestamp: "2026-01-01T00:00:00",
    nodes: [{ node_id: "a", clients: 2 }, { node_id: "b" }],
    links: [],
  }),
}));

describe("main", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads a missing client count as 0", async () => {
    const window = { config: { dataPath: ["data/"], maxAge: 14 }, location: { hash: "" }, setInterval() {} };
    vi.stubGlobal("window", Object.assign(window, { parent: window }));

    main();

    await vi.waitFor(() => expect(setData).toHaveBeenCalled());
    const data = setData.mock.calls[0]![0] as ObjectsLinksAndNodes;
    expect(data.nodes.all.map((node) => node.clients)).toEqual([2, 0]);
  });
});
