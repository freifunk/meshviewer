import moment from "moment";
import { expect, test, vi } from "vitest";
import * as language from "./language.js";

vi.mock("./http.js", () => ({
  getJSON: async () => (await import("../../public/locale/cz.json")).default,
}));

const localeAfterImport = moment.locale();

const setAttribute = vi.fn();

function stubBrowser(browserLanguage: string, supportedLocale: string[]) {
  vi.stubGlobal("window", { config: { supportedLocale, cacheBreaker: "" } });
  vi.stubGlobal("navigator", { languages: [browserLanguage] });
  vi.stubGlobal("document", { querySelector: () => ({ setAttribute }) });
}

function init(lang: string) {
  stubBrowser(lang, [lang]);
  language.Language().init({ getLang: () => lang } as never);
}

const now = () => moment.utc("2026-06-15T12:00:00Z");

test("the locale imports leave English selected", () => {
  expect(localeAfterImport).toBe("en");
});

test("Czech has three plural forms", async () => {
  init("cz");
  await vi.waitFor(() => expect(language._.has("sidebar.clients")).toBe(true));

  const clients = [0, 1, 2, 4, 5, 22].map((n) => language._.t("sidebar.clients", { smart_count: n }));

  expect(clients).toEqual(["0 klientů", "1 klient", "2 klienti", "4 klienti", "5 klientů", "22 klientů"]);
});

test("Czech relative times are declined", () => {
  init("cz");

  const times = [1, 2, 5].map((n) => [now().subtract(n, "minutes").from(now()), now().add(n, "minutes").from(now())]);

  expect(times).toEqual([
    ["před minutou", "za minutu"],
    ["před 2 minutami", "za 2 minuty"],
    ["před 5 minutami", "za 5 minut"],
  ]);
});

test.each([
  ["de", "vor 2 Tagen", "2 Tage"],
  ["fr", "il y a 2 jours", "2 jours"],
  ["ru", "2 дня назад", "2 дня"],
  ["tr", "2 gün önce", "2 gün"],
  // moment has no locale loaded for this one.
  ["nl", "2 days ago", "2 days"],
])("relative times for %s", (lang, past, duration) => {
  init(lang);

  const then = now().subtract(2, "days");

  expect([then.from(now()), then.from(now(), true)]).toEqual([past, duration]);
});

// Without a suffix German needs another case than with one.
test.each([
  [1, "hours", "vor einer Stunde", "eine Stunde"],
  [1, "days", "vor einem Tag", "ein Tag"],
  [3, "days", "vor 3 Tagen", "3 Tage"],
] as const)("German relative time for %i %s", (n, unit, past, duration) => {
  init("de");

  const then = now().subtract(n, unit);

  expect([then.from(now()), then.from(now(), true)]).toEqual([past, duration]);
});

test.each([
  ["cs", ["en", "cz"], "cz"],
  ["cs-CZ", ["en", "cz"], "cz"],
  ["cs-CZ", ["de", "en"], "de"],
  ["csb", ["en", "cz"], "en"],
])("browser language %s with %j selects %s", (browserLanguage, supported, expected) => {
  stubBrowser(browserLanguage, supported);
  const { getLocale } = language.Language();

  expect(getLocale()).toBe(expected);
  expect(getLocale(browserLanguage)).toBe(expected);
});

test.each([
  ["cz", "cs"],
  ["de", "de"],
])("locale %s is announced as %s", (lang, tag) => {
  init(lang);

  expect(setAttribute).toHaveBeenLastCalledWith("lang", tag);
});
