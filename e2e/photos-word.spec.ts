import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// One word for an upload, and none for an import (the launch audit's copy-1, copy-5): what the
// user picks are photos, on every screen that names them, and what the user pinches are recipes.

const shots = process.env.SHOTS_DIR;

test.use({ viewport: { width: 390, height: 844 } });

// A 1×1 PNG: the fake extractor doesn't read it; the API checks it's an image.
const photo = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
  "base64",
);

async function setLanguage(page: Page, language: "en" | "he") {
  const saved = await page.request.patch("/api/auth/me", { data: { language } });
  expect(saved.ok()).toBe(true);
}

// Sends one photo from the paste box's picture button, by its name and its drop zone's in the
// page's language.
async function sendPhoto(page: Page, buttonName: string, dropName: string) {
  await page.getByRole("button", { name: buttonName }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel(dropName)
    .setInputFiles({ name: "recipe.png", mimeType: "image/png", buffer: photo });
  await dialog.getByRole("button", { name: "Pinch it" }).click();
  await expect(dialog).toBeHidden();
}

test("photos are photos on the queue card, the review, the recipe, its card and Filters", async ({
  page,
}) => {
  await setLanguage(page, "en");
  await page.goto("/");
  await sendPhoto(page, "Upload photos of a recipe", "Drag photos here, or choose them");

  // In the queue: the ready toast is a list item too.
  const card = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: "Tomato pasta (from images)" });
  await expect(card.getByText("Ready to review")).toBeVisible({ timeout: 15_000 });
  if (shots) await page.screenshot({ path: `${shots}/queue-en.png` });
  await expect(card.getByText("1 photo", { exact: true })).toBeVisible();

  await card.getByRole("link", { name: "Ready to review" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Tomato pasta (from images)");
  if (shots) await page.screenshot({ path: `${shots}/review-en.png` });
  await expect(page.getByText("Pinch read this from your photos")).toBeVisible();

  await page.getByRole("button", { name: "Save to My recipes" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Tomato pasta (from images)", exact: true }),
  ).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/recipe-en.png` });
  await expect(page.getByText(/^From photos ·/)).toBeVisible();

  await page.goto("/recipes");
  const recipeCard = page.getByRole("link", { name: /Tomato pasta \(from images\)/ });
  await expect(recipeCard).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/grid-en.png` });
  await expect(recipeCard.getByText("Photos", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: /^Filters/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("By me", { exact: true })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/filters-en.png` });
  await expect(sheet.getByText("Photos", { exact: true })).toBeVisible();
});

test("in Hebrew, a draft from photos says it was read from the photos", async ({ page }) => {
  await setLanguage(page, "he");
  await page.goto("/");
  await sendPhoto(page, "להעלות תמונות של מתכון", "אפשר לגרור לכאן תמונות, או לבחור אותן");

  // In the queue: the ready toast is a list item too.
  const card = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: "Tomato pasta (from images)" });
  await expect(card.getByText("מוכן לבדיקה")).toBeVisible({ timeout: 15_000 });
  await card.getByRole("link", { name: "מוכן לבדיקה" }).click();
  await expect(page.getByLabel("שם המתכון")).toHaveValue("Tomato pasta (from images)");
  if (shots) await page.screenshot({ path: `${shots}/review-he.png` });
  await expect(page.getByText("Pinch קרא את זה מהתמונות")).toBeVisible();

  // The queue is left empty for the tests after this one.
  await page.getByRole("button", { name: "למחוק" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "למחוק את הטיוטה" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "להוסיף מתכון" })).toBeVisible();
});

// Past the cap with a day's worth already kept for tomorrow (D57), Pinch it is refused.
test.describe("the day's limit", () => {
  // The API's 429, which Chrome logs as an error.
  test.use({ expectedConsoleErrors: [/429/] });

  test("says how many recipes were pinched today, not imports", async ({ page }) => {
    await setLanguage(page, "en");
    await page.route("**/api/imports", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 429,
            json: { error: { code: "daily_limit", message: "The day's limit." } },
          })
        : route.fallback(),
    );
    await page.goto("/");
    await page
      .getByLabel("Pinch a recipe from a reel")
      .fill("https://www.instagram.com/reel/e2e-photos-word-limit/");
    await page.getByRole("button", { name: "Pinch it" }).click();
    const note = page.getByText(/today\. Try again tomorrow\.$/).first();
    await expect(note).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/limit-en.png` });
    await expect(note).toHaveText("You've pinched 100 recipes today. Try again tomorrow.");
  });
});

test.describe("an address with no draft", () => {
  // The API's 404, which Chrome logs as an error.
  test.use({ expectedConsoleErrors: [/404/] });

  test("says there's no draft to review, not that the import has none", async ({ page }) => {
    await setLanguage(page, "en");
    await page.goto("/imports/000000000000000000000000");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/nodraft-en.png` });
    await expect(heading).toHaveText("No draft to review");
    await expect(page).toHaveTitle("No draft to review · Pinch");
    await expect(
      page.getByText(
        "There's no recipe to review here: it's still cooking, it failed, or it's gone.",
      ),
    ).toBeVisible();
  });
});
