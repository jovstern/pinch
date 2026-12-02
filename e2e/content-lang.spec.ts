import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// A user's text says its language (design §16.5, WCAG 3.1.2), so a screen reader reads a Hebrew
// recipe in the English interface with its Hebrew voice, and the reverse: wherever it has
// dir="auto", it has the lang its letters say. The words around it keep the page's.
const shots = process.env.SHOTS_DIR;

async function setLanguage(page: Page, language: "en" | "he") {
  const saved = await page.request.patch("/api/auth/me", { data: { language } });
  expect(saved.ok()).toBe(true);
}

async function addRecipe(page: Page, recipe: { title: string; steps: string[]; name: string }) {
  const created = await page.request.post("/api/recipes", {
    data: {
      title: recipe.title,
      description: "",
      steps: recipe.steps,
      ingredients: [{ name: recipe.name }],
      tags: [],
    },
  });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

test("in English, a Hebrew recipe is marked Hebrew on its card, its page, cook mode and the editor", async ({
  page,
}) => {
  await setLanguage(page, "en");
  const id = await addRecipe(page, {
    title: "מרק שפה",
    steps: ["להרתיח מים.", "להוסיף מלח."],
    name: "מלח",
  });

  await page.goto("/recipes");
  const card = page.getByRole("link", { name: /מרק שפה/ });
  await expect(card.getByRole("heading", { name: "מרק שפה" })).toHaveAttribute("lang", "he");

  await page.goto(`/recipes/${id}`);
  await expect(page.getByRole("heading", { level: 1, name: "מרק שפה" })).toHaveAttribute(
    "lang",
    "he",
  );
  await expect(page.getByRole("list", { name: "Ingredients" })).toHaveAttribute("lang", "he");
  await expect(page.getByRole("list", { name: "Steps" })).toHaveAttribute("lang", "he");
  // The interface's own words around it keep the page's language.
  await expect(page.getByRole("heading", { level: 2, name: "Steps" })).not.toHaveAttribute(
    "lang",
    /./,
  );

  await page.getByRole("link", { name: "Cook", exact: true }).click();
  // The step card, and the step as the status reads it.
  await expect(page.locator('p[dir="auto"]', { hasText: "להרתיח מים." })).toHaveAttribute(
    "lang",
    "he",
  );
  await expect(page.getByRole("status").locator("span[lang]")).toHaveAttribute("lang", "he");

  await page.goto(`/recipes/${id}/edit`);
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveAttribute("lang", "he");
});

test("in Hebrew, an English recipe's step card is marked English and starts on the right", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setLanguage(page, "he");
  const id = await addRecipe(page, {
    title: "Language soup",
    steps: ["Boil the water.", "Add the salt."],
    name: "salt",
  });
  await page.goto(`/recipes/${id}/cook`);
  await expect(page.getByText(/^שלב 1 מתוך/)).toBeVisible();
  const step = page.locator('p[dir="auto"]', { hasText: "Boil the water." });
  if (shots) await page.screenshot({ path: `${shots}/step-card-he.png` });

  await expect(step).toHaveAttribute("lang", "en");
  // Where its words are drawn, against the card's inner start edge (its right, past the
  // padding): a short English step sits on the right, as LA4's recipe page (design §16.5).
  const [drawnRight, cardRight] = await step.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const card = element.parentElement!;
    const padding = parseFloat(getComputedStyle(card).paddingRight);
    return [range.getBoundingClientRect().right, card.getBoundingClientRect().right - padding];
  });
  expect(Math.abs(cardRight - drawnRight)).toBeLessThan(2);
});
