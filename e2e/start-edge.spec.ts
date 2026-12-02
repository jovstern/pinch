import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// A user's text in the other language sits at the interface's start edge, as the headings
// around it do, and reads in its own direction inside its box (design §16.5, D43): an English
// recipe in Hebrew starts on the right, under "אופן ההכנה", not across the page.
test.use({ viewport: { width: 1440, height: 900 } });

// Where the text is drawn (a Range over it, not the element's box: a block's box spans its whole
// column whichever side its text is on), against its parent's start edge.
async function expectAtStart(text: Locator, rtl: boolean) {
  const [drawn, parent] = await text.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { left, right } = range.getBoundingClientRect();
    const box = element.parentElement!.getBoundingClientRect();
    return [
      { left, right },
      { left: box.left, right: box.right },
    ];
  });
  if (rtl) expect(Math.abs(parent.right - drawn.right)).toBeLessThan(2);
  else expect(Math.abs(drawn.left - parent.left)).toBeLessThan(2);
}

async function setLanguage(page: Page, language: "en" | "he") {
  const saved = await page.request.patch("/api/auth/me", { data: { language } });
  expect(saved.ok()).toBe(true);
}

async function addRecipe(
  page: Page,
  recipe: { title: string; description: string; steps: string[] },
) {
  const created = await page.request.post("/api/recipes", {
    data: { ...recipe, ingredients: [{ name: "salt" }], tags: [] },
  });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

test("in Hebrew, an English recipe's title, description and steps start on the right, as cook mode's title", async ({
  page,
}) => {
  await setLanguage(page, "he");
  const id = await addRecipe(page, {
    title: "Start edge soup",
    description: "A quick soup.",
    steps: ["Boil the water.", "Add the salt."],
  });
  await page.goto(`/recipes/${id}`);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await expectAtStart(page.getByRole("heading", { level: 1, name: "Start edge soup" }), true);
  await expectAtStart(page.getByText("A quick soup."), true);
  await expectAtStart(page.getByRole("list", { name: "אופן ההכנה" }), true);

  await page.getByRole("link", { name: "לבשל", exact: true }).click();
  await expect(page.getByText(/^שלב 1 מתוך/)).toBeVisible();
  await expectAtStart(page.getByRole("heading", { level: 1, name: "Start edge soup" }), true);
});

test("in English, a Hebrew recipe's title, description and steps start on the left", async ({
  page,
}) => {
  await setLanguage(page, "en");
  const id = await addRecipe(page, {
    title: "מרק קצה",
    description: "מרק מהיר.",
    steps: ["להרתיח מים.", "להוסיף מלח."],
  });
  await page.goto(`/recipes/${id}`);

  await expectAtStart(page.getByRole("heading", { level: 1, name: "מרק קצה" }), false);
  await expectAtStart(page.getByText("מרק מהיר."), false);
  await expectAtStart(page.getByRole("list", { name: "Steps" }), false);
});

test("in Hebrew, a queue card's link sits on the right, under its title", async ({ page }) => {
  await setLanguage(page, "he");
  await page.goto("/");
  await page
    .getByLabel("לשמור מתכון מסרטון")
    .fill("https://www.instagram.com/reel/e2e-start-edge/");
  await page.getByRole("button", { name: "Pinch it" }).click();
  const card = page.getByRole("listitem").filter({ hasText: "e2e-start-edge" });

  const link = card.getByText("https://www.instagram.com/reel/e2e-start-edge/");
  await expectAtStart(link, true);
  // Ready, the card is named by the draft's English title: it starts on the right too.
  await expect(card.getByText("מוכן לבדיקה")).toBeVisible({ timeout: 15_000 });
  await expectAtStart(card.locator('[id^="import-"]'), true);
  await expectAtStart(link, true);
});
