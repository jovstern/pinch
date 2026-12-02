import { tagFacets } from "@pinch/shared";
import { expect, test } from "vitest";
import { inHebrew } from "../../test-utils.tsx";
import { facetName, facets, tagLabel } from "./tagLabels.ts";

const tags = facets.flatMap((facet) => tagFacets[facet].map((value) => `${facet}:${value}`));

// In sentence case, as every label (design §16.7): "Middle eastern" for cuisine:middle-eastern.
test("in English, a tag is its value in words, in sentence case", () => {
  for (const tag of tags) {
    const words = tag.slice(tag.indexOf(":") + 1).replaceAll("-", " ");
    expect(tagLabel(tag)).toBe(words.charAt(0).toUpperCase() + words.slice(1));
  }
  expect(facets.map(facetName)).toEqual(["Cuisine", "Meal", "Diet", "Flavor", "Good for"]);
});

// The codes stay (D46); every tag and facet has its own Hebrew name (design §16.7).
test("in Hebrew, every tag and facet has a Hebrew name, each tag's its own", async () => {
  await inHebrew();
  const labels = tags.map(tagLabel);
  for (const label of [...labels, ...facets.map(facetName)]) {
    expect(label).toMatch(/^[֐-׿ ]+(…)?$/);
  }
  expect(new Set(labels).size).toBe(tags.length);
  expect(tagLabel("cuisine:middle-eastern")).toBe("מזרח תיכוני");
});
