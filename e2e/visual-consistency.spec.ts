import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// Visual consistency (the launch audit's visual-4, visual-5, visual-10, visual-13, visual-19): a
// recipe card's title is in the display face under a recipe too, the current header tab is a step
// lighter than its row in dark, a selected chip is the accent's soft tint (not the primary
// button's fill), and cook mode's "All ingredients" has the app's chevron, not the browser's ▶.

const shots = process.env.SHOTS_DIR;

async function recipeId(page: Page, title: string) {
  const list = (await (await page.request.get("/api/recipes")).json()) as {
    items: { id: string; title: string }[];
  };
  return list.items.find((recipe) => recipe.title === title)!.id;
}

test("a similar recipe's title is in the display face, as on My recipes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/recipes/${await recipeId(page, "Red lentil soup")}`);
  const similar = page.getByRole("list", { name: "Similar recipes of yours" });
  const title = similar.getByRole("heading", { level: 3, name: "Mujadara" });
  await title.scrollIntoViewIfNeeded();
  if (shots) await page.screenshot({ path: `${shots}/similar-1440.png` });
  await expect(title).toHaveCSS("font-family", /^Fraunces/);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the current tab stands out of its row, with no shadow (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 768, height: 600 });
    await page.goto("/");
    const tab = page.getByRole("link", { name: "Add recipe", exact: true });
    await expect(tab).toHaveAttribute("aria-current", "page");
    if (shots) await page.screenshot({ path: `${shots}/tab-768-${colorScheme}.png` });
    // On the row's fill: the page's colour in light, the border's (a step lighter) in dark.
    await expect(tab).toHaveCSS(
      "background-color",
      colorScheme === "dark" ? "rgb(58, 48, 41)" : "rgb(251, 248, 242)",
    );
    await expect(tab).toHaveCSS("box-shadow", "none");
  });

  test(`a selected chip is the accent's soft tint, not the button's fill (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/recipes");
    const dinner = page.getByRole("button", { name: "Dinner" });
    await dinner.click();
    await expect(dinner).toHaveAttribute("aria-pressed", "true");
    const soft = colorScheme === "dark" ? "rgb(58, 29, 18)" : "rgb(251, 231, 223)";
    // Out of the pointer's way, so the shot shows the chip at rest.
    await page.mouse.move(0, 0);
    if (shots) await page.screenshot({ path: `${shots}/chips-390-${colorScheme}.png` });
    await expect(dinner).toHaveCSS("background-color", soft);

    await page.getByRole("button", { name: /^Filters/ }).click();
    const newest = page.getByRole("dialog").getByRole("radio", { name: "Newest" });
    await expect(newest).toBeChecked();
    if (shots) await page.screenshot({ path: `${shots}/filters-390-${colorScheme}.png` });
    await expect(newest.locator("xpath=..")).toHaveCSS("background-color", soft);
  });
}

test("cook mode's All ingredients has the app's chevron, turned when open", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(`/recipes/${await recipeId(page, "Red lentil soup")}/cook`);
  const summary = page.getByText(/^All ingredients/);
  await expect(summary).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/cook-768-closed.png` });
  await summary.click();
  if (shots) await page.screenshot({ path: `${shots}/cook-768-open.png` });
  await expect(summary).toHaveCSS("list-style-type", "none");
  const chevron = summary.locator("svg");
  await expect(chevron).toBeVisible();
  // Open, it points up.
  await expect(chevron).toHaveCSS("rotate", "180deg");
});

// One shadow in Pinch, for what floats (plan §6): a chosen photo's ✕ has a ring instead.
test("a chosen photo's ✕ has a ring of the page's colour, not a shadow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Upload photos of a recipe" }).click();
  const dialog = page.getByRole("dialog");
  // A 1×1 PNG, drawn as the thumbnail; nothing is sent.
  await dialog.getByLabel("Drag photos here, or choose them").setInputFiles({
    name: "recipe.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  const remove = dialog.getByRole("button", { name: "Remove photo 1" });
  await expect(remove).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/photos-390.png` });
  await expect(remove).toHaveCSS("box-shadow", /rgb\(251, 248, 242\) 0px 0px 0px 1px/);
  await expect(remove).not.toHaveCSS("box-shadow", /rgba\(0, 0, 0, 0\.1\)/);
});
