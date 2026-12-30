import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Language } from "./language.js";
import { Router } from "./router.js";

describe("Router.deepUrl", () => {
  it("navigates without adding an extra hash prefix", () => {
    const navigate = vi.fn();
    const fakeRouter = {
      currentState: {
        lang: "de",
        view: "map",
        node: undefined,
        link: undefined,
        zoom: undefined,
        lat: undefined,
        lng: undefined,
      },
      getParams() {
        return {};
      },
      navigate,
      paramsToUrl: Router.prototype.paramsToUrl,
      generateLink: Router.prototype.generateLink,
    };

    Router.prototype.deepUrl.call(fakeRouter, { view: "graph" });

    expect(navigate).toHaveBeenCalledWith("/de/graph");
  });
});

describe("Router.gotoNode", () => {
  it("ignores node ids that only match inherited object properties", () => {
    const target = { gotoNode: vi.fn() };
    const fakeRouter = { objects: { nodeDict: {} }, targets: [target] };

    Router.prototype.gotoNode.call(fakeRouter as never, { nodeId: "constructor" });

    expect(target.gotoNode).not.toHaveBeenCalled();
  });
});

describe("Router.customRoute language change", () => {
  const hashSetter = vi.fn<(v: string) => void>();
  const reload = vi.fn<() => void>();

  beforeEach(() => {
    hashSetter.mockReset();
    reload.mockReset();
    vi.stubGlobal("location", {
      get hash() {
        return "";
      },
      set hash(v: string) {
        hashSetter(v);
      },
      reload,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rebuilds the hash from currentState when navigate omits the # prefix", () => {
    const fakeRouter = {
      state: { lang: "de", view: "map" },
      currentState: {},
      language: { getLocale: (l: string) => l },
      targets: [],
      init: true,
      objects: { nodes: { all: [], lost: [], new: [], offline: [], online: [] }, links: [], nodeDict: {} },
      view: vi.fn(),
      gotoNode: vi.fn(),
      gotoLink: vi.fn(),
      resetView: vi.fn(),
      getParams: () => ({}),
      paramsToUrl: Router.prototype.paramsToUrl,
      generateLink: Router.prototype.generateLink,
    };

    // Mimic what Navigo passes to the handler after deepUrl({lang: "en"})
    // navigates to "/en/map" — note hashString is "" because there is no "#".
    const match = {
      data: ["en", "map", undefined, undefined, undefined, undefined, undefined],
      hashString: "",
    };

    Router.prototype.customRoute.call(fakeRouter as never, match as never);

    expect(hashSetter).toHaveBeenCalledWith("/en/map");
    expect(reload).toHaveBeenCalled();
  });
});

describe("Router.customRoute language typed into the address", () => {
  const reload = vi.fn<() => void>();

  beforeEach(() => {
    reload.mockReset();
    vi.stubGlobal("location", { hash: "", reload });
    vi.stubGlobal("window", { config: { supportedLocale: ["en", "cz", "de"] } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function visit(current: string, typed: string) {
    const fakeRouter = {
      state: { lang: current, view: "map" },
      language: Language(),
      init: true,
      resetView: vi.fn(),
      getParams: () => ({}),
      paramsToUrl: Router.prototype.paramsToUrl,
      generateLink: Router.prototype.generateLink,
    };
    const match = { data: [typed, "map", undefined, undefined, undefined, undefined, undefined] };

    Router.prototype.customRoute.call(fakeRouter as never, match as never);
  }

  it.each([
    ["en", "cs"],
    ["en", "cz"],
    ["cz", "de"],
  ])("reloads from %s to %s", (current, typed) => {
    visit(current, typed);

    expect(reload).toHaveBeenCalled();
  });

  it.each([
    ["cz", "cs"],
    ["cz", "cz"],
    ["en", "xx"],
    ["cz", "xx"],
  ])("stays on %s for %s", (current, typed) => {
    visit(current, typed);

    expect(reload).not.toHaveBeenCalled();
  });

  it.each(["#/cs", "#/cs/", "#/cs?x=1", "#/cs/map"])("reads the language from %s", (hash) => {
    vi.stubGlobal("location", { hash });
    const fakeRouter = { state: { lang: "en" }, language: Language() };

    Router.prototype.getLang.call(fakeRouter as never);

    expect(fakeRouter.state.lang).toBe("cz");
  });

  it.each(["#/xx", "#/DE", "#/xx/map"])("leaves the language alone for %s", (hash) => {
    vi.stubGlobal("location", { hash });
    const fakeRouter = { state: { lang: "de" }, language: Language() };

    expect(Router.prototype.getLang.call(fakeRouter as never)).toBeNull();
    expect(fakeRouter.state.lang).toBe("de");
  });
});
