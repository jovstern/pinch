import { expect, test } from "./fixtures.ts";

// The steam behind Add recipe (docs/ux/plan.md §6, Motion): decoration, a second after the page.

test("steam rises behind Add recipe, through a change of theme, and stops on another page", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("canvas")).toHaveCount(1);
  // Marked, to tell it from the dark theme's, which takes its place.
  await page.locator("canvas").evaluate((canvas) => {
    canvas.id = "light";
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("canvas:not(#light)")).toHaveCount(1);
  await expect(page.locator("canvas#light")).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "My recipes" })
    .click();
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("the steam settles into a still frame within 5 seconds", async ({ page }) => {
  await page.goto("/");
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveCount(1);
  await page.waitForTimeout(5000);
  const settled = await canvas.screenshot();
  await page.waitForTimeout(500);
  expect((await canvas.screenshot()).equals(settled)).toBe(true);
});

test.describe("when the steam doesn't load", () => {
  test.use({ expectedConsoleErrors: [/ERR_FAILED/] });

  // Any other missing chunk loads the page again (main.tsx), which would empty the box.
  test("the page stays as it is, with what's in the paste box", async ({ page }) => {
    await page.route("**/startSteam-*.js", (route) => route.abort());
    const failed = page.waitForEvent("requestfailed", (request) =>
      request.url().includes("startSteam"),
    );
    await page.goto("/");
    let loads = 0;
    page.on("load", () => {
      loads += 1;
    });
    const box = page.getByLabel("Pinch a recipe from a reel");
    await box.fill("2 eggs and a pinch of salt");
    await failed;
    // Time for the reload that shouldn't come.
    await page.waitForTimeout(1000);
    expect(loads).toBe(0);
    await expect(box).toHaveValue("2 eggs and a pinch of salt");
    await expect(page.locator("canvas")).toHaveCount(0);
  });
});
