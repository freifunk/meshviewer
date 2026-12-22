import { h, VNode } from "snabbdom";
import { _ } from "./language.js";
import { LinkInfo } from "../config_default.js";
import { listReplace, listReplaceUrl } from "./formatters.js";

export function attributeEntry(children: VNode[], label: string, value: string | VNode) {
  if (value !== undefined) {
    if (typeof value !== "object") {
      value = h("td", value);
    }

    children.push(h("tr", [h("th", _.t(label)), value]));
  }
}

export function showStat(linkInfo: LinkInfo, subst: ReplaceMapping): VNode {
  let content: VNode;
  if (linkInfo.image) {
    const src = listReplaceUrl(linkInfo.image, subst);
    const spinner = h("span", {
      class: { "stat-loading-spinner": true },
      attrs: { "aria-hidden": "true" },
    });
    const errorFallback = h(
      "span",
      {
        class: { "stat-error-msg": true },
      },
      linkInfo.name,
    );
    const img = h("img", {
      props: {
        src,
        width: linkInfo.width,
        height: linkInfo.height,
        alt: _.t("loading", { name: linkInfo.name }),
      },
      on: {
        load: function (e: Event) {
          const target = e.target as HTMLImageElement | null;
          const wrapper = target?.closest(".stat-img-container") as HTMLElement | null;
          if (wrapper) {
            wrapper.classList.remove("is-loading");
            wrapper.classList.remove("is-error");
            wrapper.classList.add("is-loaded");
          }
        },
        error: function (e: Event) {
          const target = e.target as HTMLImageElement | null;
          const wrapper = target?.closest(".stat-img-container") as HTMLElement | null;
          if (target) {
            target.style.display = "none";
          }
          if (wrapper) {
            wrapper.classList.remove("is-loading");
            wrapper.classList.remove("is-loaded");
            wrapper.classList.add("is-error");
          }
        },
      },
    });
    content = h(
      "span",
      {
        class: { "stat-img-container": true, "is-loading": true },
      },
      [spinner, img, errorFallback],
    );
  } else {
    content = h("p", listReplace(linkInfo.title ?? linkInfo.name ?? "", subst));
  }

  if (linkInfo.href) {
    return h(
      "div",
      h(
        "a",
        {
          props: {
            href: listReplaceUrl(linkInfo.href, subst),
            target: "_blank",
            title: listReplace(linkInfo.title ?? linkInfo.name ?? "", subst),
          },
        },
        content,
      ),
    );
  }
  return h("div", content);
}
export const showDevicePicture = function showDevicePicture(pictures: string, subst: ReplaceMapping) {
  if (!pictures) {
    return null;
  }

  return h("img", {
    props: { src: listReplaceUrl(pictures, subst) },
    class: { "hw-img": true },
    on: {
      // hide non-existent images
      error: function (e: Event) {
        const target = e.target as HTMLElement | null;
        if (target) {
          target.style.display = "none";
        }
      },
    },
  });
};

export const fullscreen = function fullscreen(btn: HTMLButtonElement) {
  const fel = document.documentElement;
  if (!document.fullscreenElement && !document.webkitFullscreenElement && !document.mozFullScreenElement) {
    const enter =
      fel.requestFullscreen?.bind(fel) ?? fel.webkitRequestFullScreen?.bind(fel) ?? fel.mozRequestFullScreen?.bind(fel);
    if (enter) {
      // The prefixed variants return undefined instead of a promise.
      Promise.resolve(enter())
        .then(function () {
          btn.classList.remove("ion-full-enter");
          btn.classList.add("ion-full-exit");
        })
        .catch(function (e: unknown) {
          console.warn("Entering fullscreen failed:", e);
        });
    }
  } else {
    const exit =
      document.exitFullscreen?.bind(document) ??
      document.webkitExitFullscreen?.bind(document) ??
      document.mozCancelFullScreen?.bind(document);
    if (exit) {
      Promise.resolve(exit())
        .then(function () {
          btn.classList.remove("ion-full-exit");
          btn.classList.add("ion-full-enter");
        })
        .catch(function (e: unknown) {
          console.warn("Exiting fullscreen failed:", e);
        });
    }
  }
};
