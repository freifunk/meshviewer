import { afterEach, describe, expect, it, vi } from "vitest";
import type { VNode } from "snabbdom";
import type { LinkInfo } from "../config_default.js";

vi.mock("snabbdom", async () => ({
  h: (await import("snabbdom/build/h.js")).h,
  init: () => vi.fn((_old: unknown, vnode: unknown) => vnode),
  attributesModule: {},
  classModule: {},
  eventListenersModule: {},
  propsModule: {},
  styleModule: {},
}));

const { showStat } = await import("./domUtils.js");

function findVNode(node: VNode | string | undefined, predicate: (v: VNode) => boolean): VNode | undefined {
  if (!node || typeof node === "string") return undefined;
  if (predicate(node)) return node;
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      const match = findVNode(child as VNode | string | undefined, predicate);
      if (match) return match;
    }
  }
  return undefined;
}

describe("showStat", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders loading spinner, aria-hidden attribute, and error fallback for image stats", () => {
    vi.stubGlobal("window", { config: {} });
    const info = {
      name: "Test Chart",
      href: "https://example.com/{NODE_ID}",
      image: "https://example.com/chart/{NODE_ID}.png",
    } as LinkInfo;

    const vnode = showStat(info, { "{NODE_ID}": "node-1" });
    const container = findVNode(vnode, (n) => Boolean(n.data?.class?.["stat-img-container"]));
    const spinner = findVNode(vnode, (n) => Boolean(n.data?.class?.["stat-loading-spinner"]));
    const errorMsg = findVNode(vnode, (n) => Boolean(n.data?.class?.["stat-error-msg"]));

    expect(container?.data?.class?.["is-loading"]).toBe(true);
    expect(spinner?.data?.attrs?.["aria-hidden"]).toBe("true");
    expect(errorMsg?.text).toBe("Test Chart");
  });

  it("falls back to name when title is omitted on non-image stats", () => {
    vi.stubGlobal("window", { config: {} });
    const info = {
      name: "Fallback Name",
      href: "https://example.com/{NODE_ID}",
    } as LinkInfo;

    const vnode = showStat(info, { "{NODE_ID}": "node-1" });
    expect(JSON.stringify(vnode)).toContain("Fallback Name");
  });
});
