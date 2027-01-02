import moment from "moment";
// The "dist" files extend the same moment instance as the import above.
import "moment/dist/locale/cs";
import "moment/dist/locale/de";
import "moment/dist/locale/fr";
import "moment/dist/locale/ru";
import "moment/dist/locale/tr";
import { getJSON } from "./http.js";
import Polyglot from "node-polyglot";
import { Router } from "./router.js";

export type LanguageCode = string;

// Each locale import above selects itself.
moment.locale("en");

// The app's code for Czech is "cz", in file names and URLs. Browsers, servers and moment call it "cs".
export const languageTag = (locale: LanguageCode) => (locale === "cz" ? "cs" : locale);
export const appLocale = (tag: LanguageCode) => tag.replace(/^cs(?![a-z])/i, "cz");

export let _: Polyglot & { phrases?: Record<string, string> } = new Polyglot({
  phrases: {},
  allowMissing: true,
});

// Polyglot does not know "cz".
const czechPlurals = {
  pluralTypes: { czech: (n: number) => (n === 1 ? 0 : n >= 2 && n <= 4 ? 1 : 2) },
  pluralTypeToLanguages: { czech: ["cz"] },
};

export const Language = function () {
  let router: Router;
  const config = window.config;

  function languageSelect(el: HTMLElement) {
    const select = document.createElement("select");
    select.className = "language-switch";
    select.setAttribute("aria-label", "Language");
    select.addEventListener("change", setSelectLocale);
    el.appendChild(select);

    // Keep english
    select.innerHTML = "<option>Language</option>";
    for (let i = 0; i < config.supportedLocale.length; i++) {
      select.innerHTML +=
        '<option value="' + config.supportedLocale[i] + '">' + config.supportedLocale[i] + "</option>";
    }
  }

  function setSelectLocale(event: Event) {
    const target = event.target as HTMLSelectElement;
    router.deepUrl({ lang: target.value });
  }

  function getLocale(input?: LanguageCode): LanguageCode {
    const requested: LanguageCode = input || (navigator.languages && navigator.languages[0]) || navigator.language;
    const language = appLocale(requested);
    const defaultLocale = config.supportedLocale[0];
    if (defaultLocale === undefined) {
      throw new Error("config.supportedLocale must contain at least one locale");
    }
    let locale = defaultLocale;
    config.supportedLocale.some(function (item: string) {
      if (language.indexOf(item) !== -1) {
        locale = item;
        return true;
      }
      return false;
    });
    return locale;
  }

  function init(routing: Router) {
    router = routing;
    /** global: _ */
    const locale = getLocale(routing.getLang() ?? undefined);
    _ = new Polyglot({ locale, allowMissing: true, pluralRules: locale === "cz" ? czechPlurals : undefined });
    moment.locale([languageTag(locale), "en"]);
    getJSON<object>("locale/" + _.locale() + ".json?" + config.cacheBreaker)
      .then((translation) => _.extend(translation))
      .catch(function (e: unknown) {
        console.warn("Failed to load translations:", e);
      });
    document.querySelector("html")!.setAttribute("lang", languageTag(_.locale()));
  }

  return {
    init,
    getLocale,
    languageSelect,
  };
};
