import { describe, expect, it, vi } from "vitest";
import moment from "moment";
import { Nodelist } from "./nodelist.js";

const setData = vi.fn();

// Its modules need a window at import.
vi.mock("snabbdom", () => ({ h: () => ({}), init: () => () => {} }));
vi.mock("./sorttable.js", () => ({ SortTable: () => ({ setData }) }));

describe("Nodelist", () => {
  it("reads a missing uptime as 0", () => {
    vi.stubGlobal("window", {});
    const now = moment.utc("2026-01-02T00:00:00");

    Nodelist().setData({
      now,
      nodes: { all: [{ is_online: true, uptime: "2026-01-01T00:00:00Z" }, { is_online: true }] },
    } as unknown as Parameters<ReturnType<typeof Nodelist>["setData"]>[0]);

    const nodes = setData.mock.calls[0]![0] as { uptime: number }[];
    expect(nodes.map((node) => node.uptime)).toEqual([86_400_000, 0]);
  });
});
