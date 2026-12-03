import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// Photos waiting on Add recipe (the launch audit's help-1, flows-3): the paste box's Pinch it
// sends them when the box is empty, and they, and what's typed, wait while the user is elsewhere
// in the app.

const shots = process.env.SHOTS_DIR;

test.use({ viewport: { width: 390, height: 844 } });

// A 1×1 PNG: the fake extractor doesn't read it; the API checks it's an image.
const photo = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
  "base64",
);

// One photo chosen in the dialog, which is then closed: the photo waits.
async function choosePhoto(page: Page) {
  await page.getByRole("button", { name: "Upload photos of a recipe" }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Drag photos here, or choose them")
    .setInputFiles({ name: "recipe.png", mimeType: "image/png", buffer: photo });
  await expect(dialog.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

test("with the box empty, its Pinch it sends the photos waiting", async ({ page }) => {
  await page.goto("/");
  await choosePhoto(page);

  await page.getByRole("button", { name: "Pinch it" }).click();
  const card = page.getByRole("main").getByRole("listitem").filter({ hasText: "1 photo" });
  if (shots) {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${shots}/main-pinch.png` });
  }
  await expect(card).toBeVisible();
  await expect(page.getByText("Paste a link or the recipe's text.")).toBeHidden();
  // Sent: none wait any more.
  await expect(page.getByRole("button", { name: "Upload photos of a recipe" })).toBeVisible();

  // The queue is left empty for the next test.
  await expect(card.getByText("Ready to review")).toBeVisible({ timeout: 15_000 });
  await card.getByRole("link", { name: "Ready to review" }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard draft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add recipe" })).toBeVisible();
});

test("the photos and the box's text wait while the user is on another page", async ({ page }) => {
  await page.goto("/");
  const box = page.getByLabel("Pinch a recipe from a reel");
  await box.fill("2 eggs, a pinch of salt");
  await choosePhoto(page);

  await page.getByRole("link", { name: /^My recipes/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My recipes" })).toBeAttached();
  await page.getByRole("link", { name: /^Add recipe/ }).click();

  const waiting = page.getByRole("button", {
    name: "Upload photos of a recipe: 1 photo waiting",
  });
  if (shots) {
    await expect(box).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shots}/back.png` });
  }
  await expect(box).toHaveValue("2 eggs, a pinch of salt");
  await expect(waiting).toBeVisible();
  await waiting.click();
  await expect(page.getByRole("dialog").getByRole("img", { name: "Photo 1" })).toBeVisible();
});
