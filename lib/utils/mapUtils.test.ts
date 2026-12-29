import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_CLIENT_DOTS, positionClients } from "./mapUtils.js";
import { Node } from "./node.js";

describe("positionClients", () => {
  afterEach(() => vi.unstubAllGlobals());

  const countDots = (clients: number) => {
    vi.stubGlobal("window", { config: { client: { wifi24: "a", wifi5: "b", other: "c" } } });
    const arc = vi.fn();
    const ctx = { beginPath: vi.fn(), fill: vi.fn(), moveTo: vi.fn(), arc, fillStyle: "" };
    const node = { clients, clients_wifi24: clients, clients_wifi5: 0 } as unknown as Node;
    positionClients(ctx as unknown as CanvasRenderingContext2D, { x: 0, y: 0 } as Point, 0, node, 15);
    return arc.mock.calls.length;
  };

  it("draws one dot per client", () => {
    expect(countDots(0)).toBe(0);
    expect(countDots(62)).toBe(62);
  });

  it("limits the number of dots", () => {
    expect(countDots(4294967295)).toBe(MAX_CLIENT_DOTS);
  });
});
