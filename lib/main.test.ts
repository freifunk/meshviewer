import { afterEach, expect, it, vi } from "vitest";
import { main } from "./main.js";

// helper.js loads snabbdom, which reads window when it is imported.
vi.hoisted(() => vi.stubGlobal("window", {}));

// What the router knows at the moment the GUI gets the data.
const seen = vi.hoisted((): string[][] => []);

vi.mock("leaflet", () => ({}));
vi.mock("./utils/language.js", () => ({
  _: { phrases: { loaded: "yes" } },
  Language: () => ({ init: () => {} }),
}));
vi.mock("./utils/router.js", () => ({
  Router: class {
    objects = { nodeDict: {} };
    setData(data: { nodeDict: object }) {
      this.objects = data;
    }
    resolve() {}
  },
}));
vi.mock("./gui.js", () => ({
  Gui: () => ({
    // Applying the filters from the URL resolves the route from in here.
    setData: () => seen.push(Object.keys(window.router.objects.nodeDict ?? {})),
  }),
}));
vi.mock("./utils/helper.js", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getJSON: async () => ({
    timestamp: "2027-01-01T00:00:00Z",
    nodes: [{ node_id: "a", is_online: true, firstseen: "2027-01-01", lastseen: "2027-01-01" }],
    links: [],
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

it("gives the router the nodes before the GUI applies the filters", async () => {
  const window = { config: { dataPath: ["/"], maxAge: 14 }, location: { hash: "" }, setInterval: () => 0 };
  vi.stubGlobal("window", Object.assign(window, { parent: window }));

  main();

  await vi.waitFor(() => expect(seen).toEqual([["a"]]));
});
