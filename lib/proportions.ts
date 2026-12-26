import * as d3Interpolate from "d3-interpolate";
import moment, { Moment } from "moment";
import {
  attributesModule,
  classModule,
  eventListenersModule,
  h,
  init,
  propsModule,
  styleModule,
  VNode,
} from "snabbdom";
import { DataDistributor, Filter, GenericFilter, ObjectsLinksAndNodes } from "./datadistributor.js";
import { GenericNodeFilter } from "./filters/genericnode.js";
import * as helper from "./utils/helper.js";
import { _ } from "./utils/language.js";
import { getDomainName, Node } from "./utils/node.js";
import { compare } from "./utils/version.js";
import { createChartVNode } from "./infobox/chart.js";

type TableNode = {
  element: HTMLTableElement;
  vnode?: VNode;
};

type Modifier = (value: unknown, ctx?: ObjectsLinksAndNodes) => string | null;

type MappingEntry = {
  keys: string[];
  nodeValueModifier?: Modifier;
};

type StatusFieldKey =
  | "node.status"
  | "node.firmware"
  | "node.baseversion"
  | "node.deprecationStatus"
  | "node.hardware"
  | "node.visible"
  | "node.update"
  | "node.selectedGatewayIPv4"
  | "node.selectedGatewayIPv6"
  | "node.domain"
  | "node.contact";

const statusFieldMapping: Partial<Record<StatusFieldKey, MappingEntry>> = {
  "node.status": {
    keys: ["is_online"],
    nodeValueModifier: function (d: unknown) {
      return d ? "online" : "offline";
    },
  },
  "node.firmware": {
    keys: ["firmware", "release"],
  },
  "node.baseversion": {
    keys: ["firmware", "base"],
  },
  "node.deprecationStatus": {
    keys: ["model"],
    nodeValueModifier: function (d: unknown) {
      if (typeof d === "string") {
        if (window.config.deprecated && window.config.deprecated.includes(d)) return _.t("deprecation");
        if (window.config.eol && window.config.eol.includes(d)) return _.t("eol");
      }
      return _.t("no");
    },
  },
  "node.hardware": {
    keys: ["model"],
  },
  "node.visible": {
    keys: ["location"],
    nodeValueModifier: function (d: unknown) {
      const loc = d as { longitude?: number; latitude?: number } | null | undefined;
      return loc && loc.longitude && loc.latitude ? _.t("yes") : _.t("no");
    },
  },
  "node.update": {
    keys: ["autoupdater"],
    nodeValueModifier: function (d: unknown) {
      const updater = d as { enabled?: boolean; branch?: string } | null | undefined;
      if (updater && updater.enabled && updater.branch) {
        return updater.branch;
      }
      return _.t("node.deactivated");
    },
  },
  "node.selectedGatewayIPv4": {
    keys: ["gateway"],
  },
  "node.selectedGatewayIPv6": {
    keys: ["gateway6"],
  },
  "node.domain": {
    keys: ["domain"],
    nodeValueModifier: (d: unknown) => (typeof d === "string" ? getDomainName(d) : null),
  },
};

const patch = init([attributesModule, classModule, propsModule, styleModule, eventListenersModule]);

export const Proportions = function (filterManager: ReturnType<typeof DataDistributor>) {
  const self: {
    setData: (data: ObjectsLinksAndNodes) => void;
    render: (el: HTMLElement) => void;
    renderSingle: (el: HTMLElement, mappingName: string) => void;
  } = {
    setData: () => {},
    render: () => {},
    renderSingle: () => {},
  };
  const config = window.config;
  // Contact statistics and the node.contact filter are opt-in: the mapping is
  // only registered when the operator set showContact (default: false), so
  // neither the statistics table nor filter URLs leak contact data.
  if (config.showContact) {
    statusFieldMapping["node.contact"] = { keys: ["owner"] };
  }
  const scale = d3Interpolate.interpolate(config.forceGraph.tqFrom, config.forceGraph.tqTo);
  let time: Moment = moment();

  const tables: Record<string, TableNode> = {};
  // flag set while we apply filters programmatically from the URL hash
  let appliedUrlFilters = false;

  type CountItem = [string, number, string[], Modifier | undefined];

  function count(nodes: Node[], keys: string[], nodeValueModifier?: Modifier, ctx?: ObjectsLinksAndNodes): CountItem[] {
    const counts = new Map<unknown, number>();

    nodes.forEach(function (node) {
      let dictKey: unknown = helper.dictGet(node, keys);

      if (nodeValueModifier !== undefined) {
        dictKey = nodeValueModifier(dictKey, ctx);
      }

      if (dictKey === null || dictKey === undefined) return;

      counts.set(dictKey, (counts.get(dictKey) || 0) + 1);
    });

    return helper.mergeSpellingVariants(counts).map(function ([value, total]): CountItem {
      return [value, total, keys, nodeValueModifier];
    });
  }

  function addFilter(filter: Filter) {
    return function () {
      filterManager.addFilter(filter);
      return false;
    };
  }

  // Watch filter changes and sync the URL accordingly (but ignore when we are
  // programmatically applying filters from the hash).
  filterManager.watchFilters({
    filtersChanged: function (filters: Filter[]) {
      const gf = filters as GenericFilter[];
      const params: { [param: string]: string[] } = {};

      gf.forEach(function (f) {
        if (!f.getKey) return;

        const name = f.getName();
        const value = f.getValue();
        const negate = f.getNegate();

        // Prefix with "!" when negated
        const encoded = negate ? `!${value}` : value;

        if (!params[name]) {
          params[name] = [encoded];
        } else {
          params[name].push(encoded);
        }
      });

      if (appliedUrlFilters) {
        window.router.setParams(params);
      }
    },
  });

  function fillTable(name: string, table: TableNode | undefined, data: CountItem[]): TableNode {
    const tableNode: TableNode = table ?? {
      element: document.createElement("table"),
      vnode: undefined,
    };

    if (!data || data.length === 0) {
      // keep existing table if any, but nothing to render
      return tableNode;
    }

    const max = Math.max(
      ...data.map(function (item) {
        return item[1];
      }),
    );

    const items = data.map(function (dataItem) {
      const v = max > 0 ? dataItem[1] / max : 0;

      const keys = dataItem[2];
      const value = dataItem[0];
      const modifierFunction = dataItem[3];
      const filter = GenericNodeFilter(name, keys, value, modifierFunction);

      const a = h("a", { on: { click: addFilter(filter) } }, dataItem[0]);

      const th = h("th", a);
      const td = h(
        "td",
        h(
          "span",
          {
            style: {
              width: "calc(25px + " + Math.round(v * 90) + "%)",
              backgroundColor: scale(v),
            },
          },
          dataItem[1].toFixed(0),
        ),
      );

      return h("tr", [th, td]);
    });
    const tableNew = h("table", { props: { className: "proportion" } }, items);
    tableNode.vnode = patch(tableNode.vnode ?? tableNode.element, tableNew);
    return tableNode;
  }

  self.setData = function setData(data: ObjectsLinksAndNodes) {
    const nodes = data.nodes.all;
    time = data.timestamp ?? moment();

    function gatewayNameFromNodeId(nodeid: unknown): string | null {
      if (typeof nodeid !== "string" || !data.nodeDict) {
        return null;
      }
      const gateway = data.nodeDict[nodeid];
      if (gateway) {
        return gateway.hostname;
      }
      return null;
    }

    // set nodeValueModifier for selectedGatewayIP filter later
    // so that access to data.nodeDict can be encapsulated
    const gatewayIPv4Mapping = statusFieldMapping["node.selectedGatewayIPv4"];
    const gatewayIPv6Mapping = statusFieldMapping["node.selectedGatewayIPv6"];
    if (gatewayIPv4Mapping) {
      gatewayIPv4Mapping.nodeValueModifier = gatewayNameFromNodeId;
    }
    if (gatewayIPv6Mapping) {
      gatewayIPv6Mapping.nodeValueModifier = gatewayNameFromNodeId;
    }

    function sortVersionCountAndName(a: CountItem, b: CountItem) {
      // descending by count
      if (b[1] !== a[1]) {
        return b[1] - a[1];
      }
      return compare(a[0], b[0]);
    }
    function processMapping(name: StatusFieldKey, sorter?: (a: CountItem, b: CountItem) => number) {
      const m = statusFieldMapping[name];
      if (!m) {
        return;
      }
      const arr = count(nodes, m.keys, m.nodeValueModifier, data);
      const sorted = sorter
        ? arr.sort(sorter)
        : arr.sort(function (a, b) {
            return b[1] - a[1];
          });
      tables[name] = fillTable(name, tables[name], sorted);
    }

    // process mappings in a concise way
    processMapping("node.status");
    processMapping("node.firmware", sortVersionCountAndName);
    processMapping("node.baseversion", sortVersionCountAndName);
    processMapping("node.deprecationStatus");
    processMapping("node.hardware");
    processMapping("node.visible");
    processMapping("node.update");
    processMapping("node.selectedGatewayIPv4");
    processMapping("node.selectedGatewayIPv6");
    processMapping("node.domain");
    if (config.showContact) {
      processMapping("node.contact");
    }

    if (!appliedUrlFilters) {
      applyFiltersFromHash();
    }
  };

  function applyFiltersFromHash() {
    const params = window.router.getParams();
    const keys = Object.keys(params);
    appliedUrlFilters = true;
    if (keys.length === 0) return;

    for (const [param, values] of Object.entries(params)) {
      if (!helper.hasOwn(statusFieldMapping, param)) {
        console.warn("unknown_filter_param", param);
        continue; // continue instead of return to process other params
      }
      const mapping = statusFieldMapping[param as StatusFieldKey];
      if (!mapping) {
        continue;
      }

      values.forEach(function (encodedValue) {
        const negate = encodedValue.startsWith("!");
        if (negate) {
          encodedValue = encodedValue.slice(1);
        }

        const filter = GenericNodeFilter(
          param,
          mapping.keys,
          helper.collapseWhitespace(encodedValue),
          mapping.nodeValueModifier ?? ((v: unknown) => (v === null || v === undefined ? null : String(v))),
        );
        if (negate) {
          filter.setNegate(true);
        }
        filterManager.addFilter(filter);
      });
    }
  }

  self.render = function render(el: HTMLElement) {
    self.renderSingle(el, "node.status");
    self.renderSingle(el, "node.firmware");
    self.renderSingle(el, "node.baseversion");
    self.renderSingle(el, "node.deprecationStatus");
    self.renderSingle(el, "node.hardware");
    self.renderSingle(el, "node.visible");
    self.renderSingle(el, "node.update");
    self.renderSingle(el, "node.selectedGatewayIPv4");
    self.renderSingle(el, "node.selectedGatewayIPv6");
    self.renderSingle(el, "node.domain");
    if (config.showContact) {
      self.renderSingle(el, "node.contact");
    }

    if (config.globalInfos) {
      const images = document.createElement("div");
      el.appendChild(images);
      const img: VNode[] = [];
      const subst = {
        "{TIME}": String(time.unix()),
        "{LOCALE}": _.locale(),
      };
      config.globalInfos.forEach(function (globalInfo) {
        img.push(h("h2", globalInfo.name));
        img.push(helper.showStat(globalInfo, subst));
      });
      patch(images, h("div", img));
    }

    if (config.globalCharts.length) {
      const chartsEl = document.createElement("div");
      el.appendChild(chartsEl);
      const charts = config.globalCharts.flatMap((chart) => [h("h2", chart.name), createChartVNode(chart, {})]);
      patch(chartsEl, h("div", charts));
    }
  };

  self.renderSingle = function renderSingle(el: HTMLElement, mappingName: string) {
    const tableNode = tables[mappingName];
    if (!tableNode || !tableNode.element) {
      console.warn("wrong mapping name", mappingName);
      return;
    }

    const h2 = document.createElement("h2");
    h2.classList.add("proportion-header");
    h2.textContent = _.t(mappingName);
    h2.onclick = function onclick() {
      tableNode.element.classList.toggle("hide");
    };
    el.appendChild(h2);
    el.appendChild(tableNode.element);
  };
  return self;
};
