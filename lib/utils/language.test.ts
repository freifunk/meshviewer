import moment from "moment";
import { afterAll, describe, expect, it } from "vitest";
import { relativeTimeSpec } from "./language.js";

describe("relativeTimeSpec", () => {
  afterAll(() => {
    moment.locale("en");
  });

  it("uses the forms without suffix only where there is no suffix", () => {
    const de = {
      relativeTime: { future: "in %s", past: "vor %s", h: "einer Stunde", d: "einem Tag", dd: "%d Tagen" },
      relativeTimeWithoutSuffix: { h: "1 Stunde", d: "1 Tag", dd: "%d Tage" },
    };
    moment.defineLocale("x-test-de", { relativeTime: relativeTimeSpec(de) });

    expect(moment().subtract(3, "days").fromNow()).toBe("vor 3 Tagen");
    expect(moment().subtract(3, "days").fromNow(true)).toBe("3 Tage");
    expect(moment().subtract(1, "day").fromNow()).toBe("vor einem Tag");
    expect(moment().subtract(1, "day").fromNow(true)).toBe("1 Tag");
    expect(moment().subtract(1, "hour").fromNow(true)).toBe("1 Stunde");
  });

  it("leaves locales without these forms unchanged", () => {
    const en = { relativeTime: { future: "in %s", past: "%s ago", dd: "%d days" } };
    expect(relativeTimeSpec(en)).toBe(en.relativeTime);
    expect(relativeTimeSpec({})).toBeUndefined();
  });
});
