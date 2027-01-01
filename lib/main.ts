import moment from "moment";
import * as L from "leaflet";

import { _ } from "./utils/language.js";
import { Router } from "./utils/router.js";
import { Gui } from "./gui.js";
import { Language } from "./utils/language.js";
import * as helper from "./utils/helper.js";
import { Link, Node } from "./utils/node.js";
import { ObjectsLinksAndNodes } from "./datadistributor.js";
import { resolveValidLinks } from "./mainDataUtils.js";
import { showLoaderError } from "./utils/loader.js";

export const main = () => {
  function normalizeHash(hash: string) {
    if (!hash) {
      return "";
    }

    return hash.startsWith("#") ? hash : `#${hash}`;
  }

  function replaceHash(hash: string) {
    const nextHash = normalizeHash(hash);

    if (!nextHash || nextHash === window.location.hash) {
      return;
    }

    window.location.replace(nextHash);
  }

  function postHashToParent() {
    console.log("post: ", window.location.hash);
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ hash: window.location.hash }, "*");
    }
  }

  function initEmbedSync() {
    if (window.parent === window) {
      return;
    }

    // Attach to Navigo's internal methods to post the hash to the parent whenever it changes
    type HistoryMethodName = "pushState" | "replaceState";
    function wrapHistoryMethod(method: HistoryMethodName) {
      const originalMethod = window.history[method].bind(window.history);

      window.history[method] = function (...args) {
        const result = originalMethod(...args);
        postHashToParent();
        return result;
      } as History[HistoryMethodName];
    }

    wrapHistoryMethod("pushState");
    wrapHistoryMethod("replaceState");

    window.addEventListener("hashchange", postHashToParent);
    window.addEventListener("message", function (event) {
      // The embedding page may live on any domain, so check the sender, not the origin.
      if (event.source !== window.parent) {
        return;
      }
      if (event.data && typeof event.data.hash === "string") {
        replaceHash(event.data.hash);
      }
    });
  }

  function handleData(data: { links: Link[]; nodes: Node[]; timestamp: string }[]) {
    const config = window.config;
    let timestamp = "";
    let nodes: Node[] = [];
    let links: Link[] = [];
    const nodeDict = Object.create(null) as Record<string, Node>;

    for (const entry of data) {
      nodes = nodes.concat(entry.nodes);
      timestamp = entry.timestamp;
      links = links.concat(entry.links);
    }

    nodes.forEach(function (node) {
      node.firstseen = moment.utc(node.firstseen).local();
      node.lastseen = moment.utc(node.lastseen).local();
    });

    const age = moment().subtract(config.maxAge, "days");

    const online = nodes.filter(function (node) {
      return node.is_online;
    });
    const offline = nodes.filter(function (node) {
      return !node.is_online;
    });

    const newnodes = helper.limit("firstseen", age, helper.sortByKey("firstseen", online));
    const lostnodes = helper.limit("lastseen", age, helper.sortByKey("lastseen", offline));

    nodes.forEach(function (node) {
      node.neighbours = [];
      nodeDict[node.node_id] = node;
    });

    const validLinks = resolveValidLinks(links, nodeDict);

    validLinks.forEach(function (link) {
      link.id = [link.source.node_id, link.target.node_id].join("-");
      link.source.neighbours.push({ node: link.target, link: link });
      link.target.neighbours.push({ node: link.source, link: link });

      try {
        const source = L.latLng(link.source.location.latitude, link.source.location.longitude);
        const target = L.latLng(link.target.location.latitude, link.target.location.longitude);
        link.latlngs = [source, target];

        link.distance = source.distanceTo(target);
      } catch {
        // ignore exception
      }
    });

    const result: ObjectsLinksAndNodes = {
      now: moment(),
      timestamp: moment.utc(timestamp).local(),
      nodes: {
        all: nodes,
        online: online,
        offline: offline,
        new: newnodes,
        lost: lostnodes,
      },
      links: validLinks,
      nodeDict: nodeDict,
    };
    return result;
  }

  const config = window.config;
  const language = Language();
  const router = (window.router = new Router(language));

  initEmbedSync();

  config.dataPath.forEach(function (_element, i) {
    config.dataPath[i] += "meshviewer.json";
  });

  language.init(router);

  interface RawData {
    links: Link[];
    nodes: Node[];
    timestamp: string;
  }

  function fetchData() {
    return Promise.all(config.dataPath.map((p) => helper.getJSON<RawData>(p)));
  }

  function update() {
    return fetchData().then(handleData);
  }

  // handleData creates moment objects, which keep the locale that is active at that time.
  // Both are loaded in parallel, but the data is only processed once the language is there.
  const languageLoaded = new Promise<void>(function (resolve, reject) {
    let count = 0;
    function waitForLanguage() {
      if (Object.keys(_.phrases ?? {}).length > 0) {
        resolve();
      } else if (count > 500) {
        reject(new Error("translation not loaded after 10 seconds"));
      } else {
        setTimeout(waitForLanguage, 20);
      }
      count++;
    }
    waitForLanguage();
  });

  Promise.all([fetchData(), languageLoaded])
    .then(function ([rawData]) {
      const data = handleData(rawData);
      const gui = Gui(language);
      // The router needs the data first: applying the filters from the URL rewrites the address,
      // which already resolves the route, and resolve() does not run it a second time.
      router.setData(data);
      gui.setData(data);
      router.resolve();
      postHashToParent();

      window.setInterval(function () {
        update()
          .then(function (fresh) {
            gui.setData(fresh);
            router.setData(fresh);
          })
          .catch(function (e: unknown) {
            console.warn("Periodic data update failed:", e);
          });
      }, 60000);
    })
    .catch(function (e: unknown) {
      showLoaderError(e instanceof Error ? e.message : String(e), undefined, "or report to your community");
      console.warn(e);
    });
};
