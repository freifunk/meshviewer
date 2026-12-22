import { afterEach, describe, expect, it, vi } from "vitest";
import exampleConfig from "../../config.example.json";
import { config } from "../config_default.js";
import { Node as NodeData } from "../utils/node.js";
import { Node } from "./node.js";

const patch = vi.hoisted(() => vi.fn((_old: unknown, vnode: unknown) => vnode));
vi.mock("snabbdom", async () => ({
  h: (await import("snabbdom/build/h.js")).h,
  init: () => patch,
  attributesModule: {},
  classModule: {},
  eventListenersModule: {},
  propsModule: {},
  styleModule: {},
}));
vi.mock("leaflet", () => ({}));

describe("node infobox warnings", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    patch.mockClear();
  });

  it("renders and refreshes rule warnings without a hardware row", () => {
    vi.stubGlobal("document", { createElement: () => ({}) });
    vi.stubGlobal("window", {
      config: {
        ...config,
        nodeAttr: [],
        devicePictures: "",
        nodeWarningRules: exampleConfig.nodeWarningRules,
      },
      router: {},
    });
    const device = {
      node_id: "id",
      hostname: "router",
      model: "Ubiquiti EdgeRouter X",
      firmware: { base: "gluon-v2023.2.5+" },
      neighbours: [],
    } as unknown as NodeData;
    const infobox = Node({ appendChild() {} } as unknown as HTMLElement, device, () => "", {});

    infobox.render();
    expect(JSON.stringify(patch.mock.lastCall?.[1])).toContain(exampleConfig.nodeWarningRules[0]!.text);

    const migrated = { ...device, firmware: { base: "gluon-v2025.1.3+", release: "" } };
    infobox.setData({ nodeDict: { id: migrated } } as never);
    expect(JSON.stringify(patch.mock.lastCall?.[1])).not.toContain(exampleConfig.nodeWarningRules[0]!.text);

    window.config.deprecation_enabled = false;
    infobox.setData({ nodeDict: { id: device } } as never);
    expect(JSON.stringify(patch.mock.lastCall?.[1])).toContain(exampleConfig.nodeWarningRules[0]!.text);
  });

  it("keeps the model warning toggle separate from rule warnings", () => {
    vi.stubGlobal("document", { createElement: () => ({}) });
    vi.stubGlobal("window", {
      config: {
        ...config,
        nodeAttr: [{ name: "node.hardware", value: "model" }],
        deprecated: ["Ubiquiti EdgeRouter X"],
        deprecation_text: "model warning",
        deprecation_enabled: false,
        devicePictures: "",
        nodeWarningRules: exampleConfig.nodeWarningRules,
      },
      router: {},
    });
    const device = {
      node_id: "id",
      hostname: "router",
      model: "Ubiquiti EdgeRouter X",
      firmware: { base: "gluon-v2023.2.5+" },
      neighbours: [],
    } as unknown as NodeData;
    const infobox = Node({ appendChild() {} } as unknown as HTMLElement, device, () => "", {});

    infobox.render();
    expect(JSON.stringify(patch.mock.lastCall?.[1])).toContain(exampleConfig.nodeWarningRules[0]!.text);
    expect(JSON.stringify(patch.mock.lastCall?.[1])).not.toContain("model warning");

    window.config.deprecation_enabled = true;
    infobox.render();
    expect(JSON.stringify(patch.mock.lastCall?.[1])).toContain("model warning");
  });
});

describe("node infobox gateway row", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    patch.mockClear();
  });

  it("stacks the IPv6 gateway below the IPv4 gateway when present", () => {
    vi.stubGlobal("document", { createElement: () => ({}) });
    vi.stubGlobal("window", {
      config: {
        ...config,
        nodeAttr: [],
        devicePictures: "",
      },
      router: {},
    });
    const device = {
      node_id: "id",
      hostname: "router",
      neighbours: [],
      gateway_nexthop: "nexthop",
      gateway: "gw4",
      gateway6: "gw6",
    } as unknown as NodeData;
    const infobox = Node({ appendChild() {} } as unknown as HTMLElement, device, () => "", {});

    infobox.render();
    const vnode = JSON.stringify(patch.mock.lastCall?.[1]);
    expect(vnode).toContain("gateway-6");
    expect(vnode).toContain("IPv6");

    const singleStack = { ...device, gateway6: undefined };
    infobox.setData({ nodeDict: { id: singleStack } } as never);
    expect(JSON.stringify(patch.mock.lastCall?.[1])).not.toContain("gateway-6");
  });
});
