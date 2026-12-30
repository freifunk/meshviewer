import * as d3Drag from "d3-drag";
import * as d3Ease from "d3-ease";
import * as d3Force from "d3-force";
import * as d3Interpolate from "d3-interpolate";
import * as d3Selection from "d3-selection";
import * as d3Timer from "d3-timer";
import * as d3Zoom from "d3-zoom";

import math from "./utils/math.js";
import * as helper from "./utils/helper.js";
import draw, { MapLink, MapNode } from "./forcegraph/draw.js";
import { Sidebar } from "./sidebar.js";
import { ClientPointEvent } from "d3-selection";
import { ObjectsLinksAndNodes } from "./datadistributor.js";
import { Link, LinkScale, Node, NodeId } from "./utils/node.js";

export const ForceGraph = function (linkScale: LinkScale, sidebar: ReturnType<typeof Sidebar>) {
  const self: {
    setData: (data: ObjectsLinksAndNodes) => void;
    resetView: () => void;
    gotoNode: (nodeData: Node, nodeDict: { [k: NodeId]: Node }) => void;
    gotoLink: (linkData: [Link, ...Link[]]) => void;
    gotoLocation: () => void;
    destroy: () => void;
    render: (d: HTMLElement) => void;
  } = {
    setData: () => {},
    resetView: () => {},
    gotoNode: () => {},
    gotoLink: () => {},
    gotoLocation: () => {},
    destroy: () => {},
    render: () => {},
  };
  let el: HTMLElement;
  let canvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D;
  let force: d3Force.Simulation<MapNode, undefined> | null;
  let forceLink: d3Force.ForceLink<MapNode, MapLink>;

  let transform = d3Zoom.zoomIdentity;
  let intNodes: MapNode[] = [];
  const dictNodes = Object.create(null) as Record<string, MapNode>;
  let intLinks: MapLink[] = [];
  let movetoTimer: ReturnType<typeof setTimeout>;
  let initial = 1.8;
  let positioned = false;

  const NODE_RADIUS_DRAG = 10;
  const NODE_RADIUS_SELECT = 15;
  const LINK_RADIUS_SELECT = 12;
  const ZOOM_ANIMATE_DURATION = 350;

  const ZOOM_MIN = 1 / 8;
  const ZOOM_MAX = 3;

  const FORCE_ALPHA = 0.01;

  draw.setTransform(transform);

  function resizeCanvas() {
    canvas.width = el.offsetWidth;
    canvas.height = el.offsetHeight;
    draw.setMaxArea(canvas.width, canvas.height);
  }

  function transformPosition(p: { k: number; x: number; y: number }) {
    // @ts-expect-error d3 zoom transform mutation
    transform.x = p.x;
    // @ts-expect-error d3 zoom transform mutation
    transform.y = p.y;
    // @ts-expect-error d3 zoom transform mutation
    transform.k = p.k;
  }

  function moveTo(callback: () => [number, number, number], forceMove?: boolean) {
    clearTimeout(movetoTimer);
    if (!forceMove && force && force.alpha() > 0.3) {
      movetoTimer = setTimeout(function timerOfMoveTo() {
        moveTo(callback);
      }, 300);
      return;
    }
    const [x, y, k] = callback();
    const end = {
      k: k,
      x: (canvas.width + sidebar.getWidth()) / 2 - x * k,
      y: canvas.height / 2 - y * k,
    };

    if (!positioned) {
      positioned = true;
      transformPosition(end);
      redraw();
      return;
    }

    const start = { x: transform.x, y: transform.y, k: transform.k };

    const interpolate = d3Interpolate.interpolateObject(start, end);

    const timer = d3Timer.timer(function (t) {
      if (t >= ZOOM_ANIMATE_DURATION) {
        timer.stop();
        return;
      }

      const v = interpolate(d3Ease.easeQuadInOut(t / ZOOM_ANIMATE_DURATION));
      transformPosition(v);
      window.requestAnimationFrame(redraw);
    });
  }

  function onClick(event: Event & ClientPointEvent) {
    if (event.defaultPrevented) {
      return;
    }

    const click = transform.invert([event.clientX, event.clientY]);
    const point = { x: click[0], y: click[1] };
    const node = force?.find(point.x, point.y, NODE_RADIUS_SELECT);
    const router = window.router;

    if (node !== undefined) {
      router.fullUrl({ node: node.o.node_id });
      return;
    }

    let closedLink: MapLink | undefined;
    let radius = LINK_RADIUS_SELECT;
    intLinks.forEach(function (link: MapLink) {
      const distance = math.distanceLink(point, link.source, link.target);
      if (distance < radius) {
        closedLink = link;
        radius = distance;
      }
    });

    if (closedLink !== undefined) {
      router.fullUrl({ link: closedLink.o.id });
    }
  }

  function redraw() {
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.k, transform.k);

    intLinks.forEach((l) => draw.drawLink(l));
    intNodes.forEach((n) => draw.drawNode(n));

    ctx.restore();
  }

  el = document.createElement("div");
  el.classList.add("graph");

  forceLink = d3Force
    .forceLink<MapNode, MapLink>()
    .distance(function (link) {
      if (link.o.type.indexOf("vpn") === 0) {
        return 0;
      }
      return 75;
    })
    .strength(function (link) {
      if (link.o.type.indexOf("vpn") === 0) {
        return 0.02;
      }
      const metric = helper.linkMetric(link.o.source_tq, link.o.source_tp) ?? 0;
      return Math.max(0.5, metric);
    });

  const zoom = d3Zoom
    .zoom()
    .scaleExtent([ZOOM_MIN, ZOOM_MAX])
    .on("zoom", function (event) {
      transform = event.transform;
      draw.setTransform(transform);
      redraw();
    });

  force = d3Force
    .forceSimulation<MapNode>()
    .force("link", forceLink)
    .force("charge", d3Force.forceManyBody())
    .force("x", d3Force.forceX().strength(0.02))
    .force("y", d3Force.forceY().strength(0.02))
    .force("collide", d3Force.forceCollide())
    .on("tick", redraw)
    .alphaDecay(0.025);

  // Moves the node at once: a quick click or drop can end before the next tick.
  function pinNode(node: MapNode, x: number, y: number) {
    node.x = node.fx = transform.invertX(x);
    node.y = node.fy = transform.invertY(y);
  }

  const drag = d3Drag
    .drag()
    .subject(function (event) {
      const e = transform.invert([event.x, event.y]);
      const node = force?.find(e[0], e[1], NODE_RADIUS_DRAG);

      // Screen coordinates, like the pointer, so that d3-drag adds no offset.
      return node && { x: event.x, y: event.y, node };
    })
    .on("start", function (event) {
      if (!event.active && force) {
        force.alphaTarget(FORCE_ALPHA).restart();
      }
      pinNode(event.subject.node, event.x, event.y);
    })
    .on("drag", function (event) {
      pinNode(event.subject.node, event.x, event.y);
    })
    .on("end", function (event) {
      if (!event.active && force) {
        force.alphaTarget(0);
      }
      event.subject.node.fx = null;
      event.subject.node.fy = null;
    });

  const canvasEl = d3Selection.select(el).append("canvas").on("click", onClick);
  canvasEl.call(drag as unknown as (selection: typeof canvasEl) => void);
  canvasEl.call(zoom as unknown as (selection: typeof canvasEl) => void);
  canvas = canvasEl.node()!;

  ctx = canvas.getContext("2d")!;
  draw.setCTX(ctx);

  window.addEventListener("resize", function () {
    resizeCanvas();
    redraw();
  });

  self.setData = function setData(data: ObjectsLinksAndNodes) {
    const nd = data.nodeDict ?? (Object.create(null) as Record<string, Node>);

    intNodes = data.nodes.all.map(function (nodeData) {
      let node = dictNodes[nodeData.node_id];
      if (!node) {
        node = {} as MapNode;
        dictNodes[nodeData.node_id] = node;
      }

      node.o = nodeData;

      return node;
    });

    intLinks = data.links.flatMap(function (link) {
      const sourceRaw = nd[link.source.node_id];
      const targetRaw = nd[link.target.node_id];
      if (!sourceRaw?.is_online || !targetRaw?.is_online) {
        return [];
      }
      const source = dictNodes[link.source.node_id];
      const target = dictNodes[link.target.node_id];
      if (!source || !target) {
        return [];
      }
      return [
        {
          o: link,
          source,
          target,
          color: linkScale(helper.linkMetric(link.source_tq, link.source_tp) ?? 0),
          color_to: linkScale(helper.linkMetric(link.target_tq, link.target_tp) ?? 0),
          x: 0,
          y: 0,
        },
      ];
    });

    force!.nodes(intNodes);
    forceLink.links(intLinks);

    force!.alpha(initial).velocityDecay(0.15).restart();
    if (initial === 1.8) {
      initial = 0.5;
    }

    resizeCanvas();
  };

  self.resetView = function resetView() {
    moveTo(function calcToReset() {
      const config = window.config;
      draw.setHighlight(null);
      return [0, 0, (ZOOM_MIN + config.forceGraph.zoomModifier) / 2];
    }, true);
  };

  self.gotoNode = function gotoNode(nodeData: Node) {
    moveTo(function calcToNode() {
      draw.setHighlight({ type: "node", id: nodeData.node_id });
      const node = dictNodes[nodeData.node_id];
      if (node) {
        return [node.x, node.y, (ZOOM_MAX + 1) / 2];
      }
      const config = window.config;
      draw.setHighlight(null);
      return [0, 0, (ZOOM_MIN + config.forceGraph.zoomModifier) / 2];
    });
  };

  self.gotoLink = function gotoLink(linkData: [Link, ...Link[]]) {
    moveTo(function calcToLink() {
      draw.setHighlight({ type: "link", id: linkData[0].id });
      const link = intLinks.find(function (link) {
        return link.o.id === linkData[0].id;
      });
      if (link) {
        return [(link.source.x + link.target.x) / 2, (link.source.y + link.target.y) / 2, ZOOM_MAX / 2 + ZOOM_MIN];
      }
      const config = window.config;
      draw.setHighlight(null);
      return [0, 0, (ZOOM_MIN + config.forceGraph.zoomModifier) / 2];
    });
  };

  self.gotoLocation = function gotoLocation() {
    // ignore
  };

  self.destroy = function destroy() {
    force?.stop();
    canvas.parentNode?.removeChild(canvas);
    force = null;

    if (el.parentNode) {
      el.parentNode.removeChild(el);
    }
  };

  self.render = function render(d: HTMLElement) {
    d.appendChild(el);
    resizeCanvas();
  };

  return self;
};
