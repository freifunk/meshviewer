import { describe, expect, test } from "vitest";

const files = import.meta.glob<object>("../../public/locale/*.json", { eager: true, import: "default" });
const locales = Object.entries(files).map(
  ([path, tree]) => [path.split("/").pop()!.replace(".json", ""), tree] as const,
);

// Languages with other than two plural forms.
const pluralFormCounts: Record<string, number> = { cz: 3, ru: 3 };

function flatten(tree: object, prefix = ""): Record<string, string> {
  return Object.assign(
    {},
    ...Object.entries(tree).map(([key, value]) =>
      typeof value === "string" ? { [prefix + key]: value } : flatten(value, prefix + key + "."),
    ),
  );
}

const matches = (text: string, pattern: RegExp) => [...new Set(text.match(pattern))].sort();

// What every translation of a string has to keep.
function shape(text: string, pluralForms: number) {
  const forms = text.split("||||");
  return {
    placeholders: forms.map((form) => matches(form, /%\{\w+\}/g)),
    links: matches(text, /href=(['"]).*?\1/g),
    pluralForms: forms.length === pluralForms,
    empty: forms.some((form) => form.trim() === ""),
  };
}

const english = flatten(Object.fromEntries(locales).en ?? {});

test("finds the locale files", () => {
  expect(Object.keys(english)).not.toHaveLength(0);
  expect(locales.length).toBeGreaterThan(1);
});

describe.each(locales)("%s.json matches en.json", (name, locale) => {
  const translated = flatten(locale);

  test("has the same keys", () => {
    expect(Object.keys(translated).sort()).toEqual(Object.keys(english).sort());
  });

  test("keeps text, placeholders, link targets and plural forms", () => {
    for (const [key, source] of Object.entries(english)) {
      const plural = source.includes("||||");
      const expected = shape(source, plural ? 2 : 1);
      const forms = plural ? (pluralFormCounts[name] ?? 2) : 1;
      expect({ key, ...shape(translated[key] ?? "", forms) }).toEqual({
        key,
        ...expected,
        placeholders: Array(forms).fill(expected.placeholders[0]),
      });
    }
  });
});
