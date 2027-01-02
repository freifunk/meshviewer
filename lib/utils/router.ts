import Navigo, { Match } from "navigo";
import { appLocale, Language } from "./language.js";
import { Link, Node, NodeId } from "./node.js";
import { ObjectsLinksAndNodes } from "../datadistributor.js";
import { MESHVIEWER_ROUTE_PATTERN } from "./routerUtils.js";
import { hasOwn } from "./object.js";

export interface TargetLocation {
  lng: number;
  zoom: number;
  lat: number;
}

export interface Target {
  resetView(): void;
  gotoNode(node: Node, nodeDict: { [k: NodeId]: Node }): void;
  gotoLink(link: [Link, ...Link[]]): void;
  gotoLocation(locationData: TargetLocation): void;
}

interface Views {
  [k: string]: () => void;
}

type RouteData = Record<string, string> | string[] | null;

function routeGroup(data: RouteData, index: number): string | undefined {
  if (data == null) {
    return undefined;
  }
  if (Array.isArray(data)) {
    return data[index];
  }
  return data[String(index)];
}

export class Router extends Navigo {
  init = false;
  objects: ObjectsLinksAndNodes = {
    nodes: { all: [], lost: [], new: [], offline: [], online: [] },
    links: [],
    nodeDict: {},
  };
  targets: Target[] = [];
  views: Views = {};
  currentState: {
    lang?: string;
    view?: string;
    node?: string;
    link?: string;
    zoom?: string;
    lat?: string;
    lng?: string;
  } = {};
  state: { lang: string | null; view: string } = { lang: null, view: "map" };
  language!: ReturnType<typeof Language>;

  constructor(language: ReturnType<typeof Language>) {
    super("/", { hash: true });
    this.language = language;
    this.state.lang = language.getLocale();
    this.initRoutes();
  }

  resetView() {
    this.targets.forEach(function (target) {
      target.resetView();
    });
  }

  gotoNode(node: { nodeId: NodeId }) {
    const dict = this.objects.nodeDict ?? {};
    const n = hasOwn(dict, node.nodeId) ? dict[node.nodeId] : undefined;
    if (n) {
      this.targets.forEach((target) => {
        target.gotoNode(n, dict);
      });
    }
  }

  gotoLink(linkData: { linkId: string }) {
    const link = this.objects.links.filter(function (value) {
      return value.id === linkData.linkId;
    });
    const [first, ...rest] = link;
    if (first) {
      const nonEmpty: [Link, ...Link[]] = [first, ...rest];
      this.targets.forEach(function (target) {
        target.gotoLink(nonEmpty);
      });
    }
  }

  view(data: { view: string }) {
    const view = this.views[data.view];
    if (view) {
      view();
      this.state.view = data.view;
      this.resetView();
    }
  }

  customRoute(match?: Match) {
    const d = match?.data as RouteData;
    const lang = routeGroup(d, 0);
    let viewValue: string | undefined = routeGroup(d, 1);
    const node = routeGroup(d, 2);
    const link = routeGroup(d, 3);
    const zoom = routeGroup(d, 4);
    const lat = routeGroup(d, 5);
    const lng = routeGroup(d, 6);

    this.currentState = {
      lang,
      view: viewValue,
      node,
      link,
      zoom,
      lat,
      lng,
    };

    // Only a supported language or an alias of one: anything else falls back to the default.
    const locale = lang && appLocale(lang);
    if (lang && locale !== this.state.lang && locale === this.language.getLocale(lang)) {
      console.debug("Language change reload");
      location.hash = this.generateLink().substring(1);
      location.reload();
    }

    if (!this.init || (viewValue && viewValue !== this.state.view)) {
      if (!viewValue) {
        viewValue = this.state.view;
      }
      this.view({ view: viewValue });
      this.init = true;
    }

    if (node) {
      this.gotoNode({ nodeId: node });
    } else if (link) {
      this.gotoLink({ linkId: link });
    } else if (lat) {
      this.targets.forEach((target) => {
        target.gotoLocation({
          zoom: parseInt(this.currentState.zoom ?? "0", 10),
          lat: parseFloat(this.currentState.lat ?? "0"),
          lng: parseFloat(this.currentState.lng ?? "0"),
        });
      });
    } else {
      this.resetView();
    }
  }

  initRoutes() {
    this.on(
      // Redirect legacy URL format
      /^\/?!(.*)?$/,
      (match?: Match) => {
        console.debug("fixing legacy url");
        const d = match?.data as RouteData;
        const first = Array.isArray(d) ? d[0] : d && typeof d === "object" ? Object.values(d)[0] : undefined;
        if (first !== undefined) {
          this.navigate(String(first));
        }
      },
    )
      .on(
        // lang, viewValue, node, link, zoom, lat, lon
        MESHVIEWER_ROUTE_PATTERN,
        (match?: Match) => {
          this.customRoute(match);
        },
      )
      // Default response
      .on(() => {
        console.debug("default route redirect");
        this.fullUrl();
      })
      // 404 response
      .notFound(() => {
        console.debug("notFound redirect");
        this.fullUrl();
      });
  }

  paramsToUrl(params: { [param: string]: string[] }) {
    const entries = Object.entries(params);
    if (!entries.length) {
      return "";
    }
    const qs = new URLSearchParams();
    entries.forEach(function ([k, v]) {
      qs.set(k, v.join(","));
    });
    return "?" + qs.toString();
  }

  generateLink(data?: Record<string, unknown>, full?: boolean) {
    let result = full ? "" : "#";
    // Cast to Record<string, any> to avoid TS strict errors when accessing properties
    const base: Record<string, any> = full ? this.state : this.currentState;

    // 1. Resolve values (prioritizing new data)
    const lang = data && data.lang !== undefined ? data.lang : base.lang;
    const view = data && data.view !== undefined ? data.view : base.view;
    const zoom = data && data.zoom !== undefined ? data.zoom : base.zoom;
    const lat = data && data.lat !== undefined ? data.lat : base.lat;
    const lng = data && data.lng !== undefined ? data.lng : base.lng;

    // 2. Append base path config
    if (lang) result += "/" + String(lang);
    if (view) result += "/" + String(view);

    // 3. Append the single valid target (Prioritize incoming 'data' overrides, fallback to base)
    if (data && data.node !== undefined) {
      result += "/" + String(data.node);
    } else if (data && data.link !== undefined) {
      result += "/" + String(data.link);
    } else if (data && (data.zoom !== undefined || data.lat !== undefined || data.lng !== undefined)) {
      if (lat !== undefined) {
        result += "/" + String(zoom) + "/" + String(lat) + "/" + String(lng);
      }
    } else if (base.node) {
      result += "/" + String(base.node);
    } else if (base.link) {
      result += "/" + String(base.link);
    } else if (lat !== undefined) {
      result += "/" + String(zoom) + "/" + String(lat) + "/" + String(lng);
    }

    // 4. Append query params
    const params = this.getParams();
    result += this.paramsToUrl(params);

    return result;
  }

  fullUrl(data?: Record<string, unknown>, e?: Event | false) {
    if (e) {
      e.preventDefault();
    }
    this.navigate(this.generateLink(data, true));
  }

  deepUrl(data?: Record<string, unknown>, e?: Event | false) {
    if (e) {
      e.preventDefault();
    }
    const target = this.generateLink(data);
    this.navigate(target.startsWith("#") ? target.slice(1) : target);
  }

  getLang() {
    const lang = location.hash.match(/^\/?#?\/(\w{2})(?=[/?]|$)/);
    // An unsupported language must not replace the browser's with the default.
    if (lang && appLocale(lang[1]!) === this.language.getLocale(lang[1])) {
      this.state.lang = this.language.getLocale(lang[1]);
      return lang[1];
    }
    return null;
  }

  // Parse query-like params from the location.hash (everything after '?')
  getParams(): { [param: string]: string[] } {
    const hash = location.hash || "";
    const [, queryString] = hash.split("?");
    const out: { [param: string]: string[] } = {};

    if (!queryString) {
      return out;
    }

    const params = new URLSearchParams(queryString);

    params.forEach(function (value, key) {
      const parts = value.split(",").filter(Boolean);

      if (!out[key]) {
        out[key] = parts;
      } else {
        out[key] = out[key].concat(parts);
      }
    });

    return out;
  }

  // Replace params portion in the current hash with provided params object.
  // If params is empty, the query portion will be removed.
  setParams(params: { [param: string]: string[] }) {
    const hash = location.hash || "";
    const base = hash.split("?")[0] || "";
    location.hash = base + this.paramsToUrl(params);
  }

  addTarget(target: Target) {
    this.targets.push(target);
  }
  removeTarget(target: Target) {
    this.targets = this.targets.filter(function (t) {
      return target !== t;
    });
  }

  addView(key: string, view: () => void) {
    this.views[key] = view;
  }

  currentView(): string | undefined {
    return this.currentState.view;
  }

  setData(data: ObjectsLinksAndNodes) {
    this.objects = data;
  }
}
