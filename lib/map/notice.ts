import L from "leaflet";
import { escape } from "../utils/escape.js";

// Small dismissable banner shown on the map for non-fatal problems such as a
// geo layer that could not be loaded. Messages are appended, one line each.
export const Notice = function (map: L.Map) {
  let control: L.Control | undefined;
  let lines: HTMLElement | undefined;

  function ensure(): HTMLElement {
    if (lines) {
      return lines;
    }
    const div = L.DomUtil.create("div", "map-notice");
    L.DomEvent.disableClickPropagation(div);
    L.DomEvent.disableScrollPropagation(div);
    const close = L.DomUtil.create("button", "map-notice-close", div);
    close.type = "button";
    close.innerHTML = "&times;";
    close.setAttribute("aria-label", "Dismiss");
    close.addEventListener("click", clear);

    // Only the messages scroll, so the close button stays in place.
    const list = L.DomUtil.create("div", "map-notice-lines", div);

    control = new L.Control({ position: "bottomright" });
    control.onAdd = () => div;
    control.addTo(map);
    lines = list;
    return list;
  }

  function show(message: string) {
    const line = document.createElement("p");
    line.innerHTML = escape(message);
    ensure().appendChild(line);
  }

  function clear() {
    if (control) {
      control.remove();
    }
    control = undefined;
    lines = undefined;
  }

  return { show, clear };
};
