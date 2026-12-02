import { expect, test } from "vitest";
import { contentLang } from "./contentLang.ts";

test("Hebrew letters are Hebrew, and anything else English", () => {
  expect(contentLang("מרק עדשים")).toBe("he");
  expect(contentLang("Red lentil soup")).toBe("en");
  expect(contentLang("")).toBe("en");
});

test("the first letter decides, as it does the direction, past numbers and signs", () => {
  expect(contentLang("500 גרם קמח")).toBe("he");
  expect(contentLang("Instant Pot בלחץ גבוה")).toBe("en");
  expect(contentLang("לבשל ב-Instant Pot")).toBe("he");
});
