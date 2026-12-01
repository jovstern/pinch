import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// The editor's Save bar and errors (the launch audit's states-11, a11y-6): on a laptop's short
// screen Save is whole in view from the first paint, even with a column of tags; and a failed
// Save announces its count once, not an alert for every field.

const shots = process.env.SHOTS_DIR;

test.use({ viewport: { width: 1440, height: 780 } });

const tags = [
  "cuisine:middle-eastern",
  "cuisine:mediterranean",
  "meal:breakfast",
  "meal:lunch",
  "meal:dinner",
  "diet:vegetarian",
  "diet:kosher-dairy",
  "flavor:spicy",
  "flavor:savory",
  "flavor:smoky",
  "fit:weeknight",
  "fit:comfort",
  "fit:party",
  "fit:meal-prep",
  "fit:healthy",
];

async function addLongRecipe(page: Page) {
  const created = await page.request.post("/api/recipes", {
    data: {
      title: "Slow-roasted shakshuka",
      description: "A long description. ".repeat(40),
      ingredients: Array.from({ length: 12 }, (_, index) => ({ name: `ingredient ${index + 1}` })),
      steps: ["Roast the peppers.", "Add the eggs."],
      tags,
    },
  });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

// Whole in the window: its top and its bottom.
async function expectInView(page: Page, name: string) {
  const box = (await page.getByRole("button", { name }).boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(780);
}

test("Save is whole in view on a short laptop screen, before and after the page scrolls", async ({
  page,
}) => {
  const id = await addLongRecipe(page);
  await page.goto(`/recipes/${id}/edit`);
  await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/edit-1440x780.png` });
  await expectInView(page, "Save changes");

  // Down to the steps: the column stays, and Save in it.
  await page.getByRole("button", { name: "Add step" }).scrollIntoViewIfNeeded();
  if (shots) await page.screenshot({ path: `${shots}/edit-1440x780-scrolled.png` });
  await expectInView(page, "Save changes");
});

test("a tag tabbed to in the column isn't hidden under the Save bar", async ({ page }) => {
  const id = await addLongRecipe(page);
  await page.goto(`/recipes/${id}/edit`);
  await page.getByLabel("Cook (min)").focus();
  const bar = (await page.locator("[data-save-bar]").boundingBox())!;
  for (let i = 0; i <= tags.length; i++) {
    await page.keyboard.press("Tab");
    const focused = (await page.locator(":focus").boundingBox())!;
    expect(focused.y + focused.height).toBeLessThanOrEqual(bar.y);
  }
  await expect(page.getByRole("button", { name: "Add tag" })).toBeFocused();
});

test("a failed Save says its count in one status line, and the fields' errors aren't alerts", async ({
  page,
}) => {
  await page.goto("/recipes/new");
  // Always there, empty, so a screen reader hears it when its text comes.
  const count = page.locator("[data-save-bar] [role=status]");
  await expect(count).toHaveText("");

  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByLabel("Title")).toBeFocused();
  await expect(count).toHaveText("3 things to fix before saving");
  if (shots) await page.screenshot({ path: `${shots}/new-errors-1440x780.png` });
  // Each error is read with its box (aria-describedby), not shouted on its own.
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByLabel("Title")).toHaveAccessibleDescription("Give the recipe a title.");
});
