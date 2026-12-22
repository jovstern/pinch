import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18next from "i18next";
import { afterEach, expect, test, vi } from "vitest";
import { needsReloadFor } from "./i18n.ts";
import { en } from "./locales/en.ts";
import { he } from "./locales/he.ts";
import { inHebrew, renderInHebrew, stubFetch, testUser } from "./test-utils.tsx";

// A new device (design §16.1): the page is in English (jsdom's <html> has no lang). The Hebrew
// tests put English back themselves (inHebrew).
afterEach(() => {
  document.cookie = "pinch_lang=; Max-Age=0; Path=/";
  vi.unstubAllGlobals();
});

test("an account in another language reloads the page once me has set the cookie", () => {
  document.cookie = "pinch_lang=he; Path=/";
  expect(needsReloadFor({ ...testUser, language: "he" })).toBe(true);
});

test("a browser that refused the cookie stays as it is, rather than reload forever", () => {
  expect(needsReloadFor({ ...testUser, language: "he" })).toBe(false);
});

test("an account in the page's language, or nobody signed in, doesn't reload", () => {
  document.cookie = "pinch_lang=en; Path=/";
  expect(needsReloadFor(testUser)).toBe(false);
  expect(needsReloadFor(null)).toBe(false);
});

// A page in Hebrew (design §16.2): index.html has set <html lang dir>, main.tsx loads Hebrew.
test("once Hebrew is loaded, i18next says the page is in Hebrew, right to left", async () => {
  await inHebrew();
  expect(i18next.resolvedLanguage).toBe("he");
  expect(i18next.dir()).toBe("rtl");
});

test("in Hebrew, the header, its menu and not found are in Hebrew, right to left", async () => {
  stubFetch(() => Promise.resolve(new Response(null, { status: 404 })));
  await renderInHebrew("/nope");
  expect(screen.getByRole("link", { name: /^המתכונים שלי/ })).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1, name: "הדף לא נמצא" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "לחזור למתכונים שלי" })).toHaveAttribute(
    "href",
    "/recipes",
  );
  await userEvent.setup().click(screen.getByRole("button", { name: "החשבון שלך" }));
  const menu = await screen.findByRole("menu");
  expect(menu).toHaveAttribute("dir", "rtl");
  expect(within(menu).getByRole("group", { name: "שפה" })).toBeInTheDocument();
  // Log out's arrow points the reading way, so it mirrors (design §16.4).
  const logOut = within(menu).getByRole("menuitem", { name: "להתנתק" });
  expect(logOut.querySelector("svg")).toHaveClass("rtl:-scale-x-100");
});

// Each string's {{variables}}, sorted, by its key. A plural's single and dual forms (_one, _two)
// may say their number in words ("מתכון אחד", "שעתיים"), so {{count}} is left out of theirs; their
// other variables still count. Hebrew's dual has no English twin, so it isn't compared. A list
// (the units, §16.12) has no variables, and each language's is its own length.
function placeholders(strings: object, prefix = ""): Record<string, string> {
  const found: Record<string, string> = {};
  for (const [key, value] of Object.entries(strings)) {
    if (key.endsWith("_two") || Array.isArray(value)) continue;
    if (typeof value === "string") {
      const words = /_(one|two)$/.test(key);
      const marks = (value.match(/{{\w+}}/g) ?? []).filter(
        (mark) => !(words && mark === "{{count}}"),
      );
      found[prefix + key] = marks.sort().join(" ");
    } else {
      Object.assign(found, placeholders(value as object, `${prefix}${key}.`));
    }
  }
  return found;
}

test("each Hebrew string has its English one's variables (design §16.11)", () => {
  expect(placeholders(he)).toEqual(placeholders(en));
});

// The server's messages (design §16.7) say their limits in words the client can't check against
// the schemas: each Hebrew one names the same numbers as its English one ("2000" or "2,000").
function numbers(text: string) {
  return [...new Set((text.match(/\d[\d,]*/g) ?? []).map((n) => n.replaceAll(",", "")))].sort();
}

test("each Hebrew server message has its English one's numbers", () => {
  for (const [key, text] of Object.entries(en.validation)) {
    expect(numbers(he.validation[key as keyof typeof en.validation]), key).toEqual(numbers(text));
  }
});

// The client finds a message's name by its English text (lib/serverMessage), so each is once.
test("each server message's English is its own", () => {
  const texts = Object.values(en.validation);
  expect(new Set(texts).size).toBe(texts.length);
});

// Every string of a locale, by its key ("filters.upTo15").
function strings(locale: object, prefix = ""): [string, string][] {
  return Object.entries(locale).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[prefix + key, value] as [string, string]]
      : strings(value as object, `${prefix}${key}.`),
  );
}

// A number (or a variable holding one) and its unit (or a count and its word: "3 saved"), with a plain space between, which a line
// can end at (design §16.9): "10 MB" or "15 דק׳" should be joined by \u00A0.
const unitAfterSpace =
  /(\d|\}\}) (MB|min|kcal|g|hours?|minutes?|seconds?|saved|דק׳|דקות|שעות|שניות|קק״ל|גרם)(?=[\s.,)]|$)/;

test("a number and its unit are never split across lines (design §16.9)", () => {
  const split = [...strings(en), ...strings(he)].filter(([, text]) => unitAfterSpace.test(text));
  expect(split).toEqual([]);
});

// The maqaf (U+05BE) lets a line break after it: a one-letter prefix takes \u2011 (design §16.9).
test("a Hebrew prefix joined to a number or Latin takes the non-breaking hyphen", () => {
  expect(strings(he).filter(([, text]) => text.includes("\u05BE"))).toEqual([]);
});
