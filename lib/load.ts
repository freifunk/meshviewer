import { config as defaultConfig } from "./config_default.js";
import { main } from "./main.js";
import { showLoaderError } from "./utils/loader.js";

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function warnInvalidNodeWarningText(rules: unknown) {
  if (!Array.isArray(rules)) return;
  rules.forEach((rule: unknown, index) => {
    if (!isPlainObject(rule)) return;
    for (const field of ["text", "unknownText"]) {
      const text = rule[field];
      if (typeof text !== "string" || !text.trim()) {
        console.warn(`config.nodeWarningRules[${index}].${field} must be a non-empty string`);
      }
    }
  });
}

// Recursively overlay the user-supplied config.json onto the built-in defaults.
// config.json is entirely user-controlled, so we cannot rely on it to be
// complete: any key it omits must keep its default. Nested objects merge key by
// key; arrays and primitives replace outright.
const deepMerge = <T>(defaults: T, overrides: unknown): T => {
  if (!isPlainObject(defaults) || !isPlainObject(overrides)) {
    return overrides === undefined ? defaults : (overrides as T);
  }
  const result: Record<string, unknown> = { ...defaults };
  for (const key of Object.keys(overrides)) {
    result[key] = deepMerge(defaults[key], overrides[key]);
  }
  return result as T;
};

export const load = async () => {
  let configResponse: Response;
  try {
    configResponse = await fetch("config.json");
  } catch {
    // When offline, the service worker still loads the app shell, but this fetch()
    // throws a network error instead of returning a non-ok response.
    showLoaderError("No connection available.");
    return;
  }
  if (!configResponse.ok) {
    showLoaderError(
      "config.json can not be loaded:",
      `${configResponse.status} ${configResponse.statusText}`.trim(),
      "or report to your community",
    );
    return;
  }
  let config: unknown;
  try {
    config = await configResponse.json();
  } catch (e) {
    showLoaderError(
      "config.json is not valid JSON:",
      e instanceof Error ? e.message : String(e),
      "or report to your community",
    );
    return;
  }
  window.config = deepMerge(defaultConfig, config);
  warnInvalidNodeWarningText(window.config.nodeWarningRules);
  main();
};
