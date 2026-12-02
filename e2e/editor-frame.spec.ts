import type { Page, Route } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// The editor's frame (the launch audit's states-5, visual-8, edges-10): Edit and Review load in
// the form's shape, not a line of text; the editor sits in a recipe's width, so the breadcrumbs
// don't jump between a recipe and its Edit; and a Review opened while the draft cooks opens it
// once it's ready.

const shots = process.env.SHOTS_DIR;

// An import the API never sees: its answers are the test's (route), so it can be held, or cook.
const id = "6650a1b2c3d4e5f600000001";
const cooking = {
  id,
  status: "processing",
  input: { type: "text", text: "Tomato pasta: boil spaghetti, add tomatoes." },
  attempts: 1,
  stalled: false,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};
const ready = {
  ...cooking,
  status: "ready",
  draft: {
    title: "Tomato pasta",
    ingredients: [{ name: "spaghetti" }, { name: "tomatoes" }],
    steps: ["Boil the spaghetti.", "Add the tomatoes."],
    tags: [],
  },
};

async function firstRecipe(page: Page) {
  const list = (await (await page.request.get("/api/recipes")).json()) as {
    items: { id: string }[];
  };
  return list.items[0]!.id;
}

// Answers `pattern` (from the API, or with `json`) only once `release` is called, so the page
// shows how it loads.
async function hold(page: Page, pattern: string, json?: object) {
  let release = () => undefined as void;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(pattern, async (route: Route) => {
    await released;
    await (json ? route.fulfill({ json }) : route.continue());
  });
  return () => {
    release();
  };
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Edit loads in the form's shape, then the form takes its place", async ({ page }) => {
    const recipe = await firstRecipe(page);
    const release = await hold(page, `**/api/recipes/${recipe}`);
    await page.goto(`/recipes/${recipe}/edit`);

    await expect(page.getByText("Loading the recipe…")).toBeAttached();
    if (shots) await page.screenshot({ path: `${shots}/edit-loading-390.png` });
    await expect(page.locator("main [aria-hidden=true]").first()).toBeVisible();

    release();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
    await expect(page.getByText("Loading the recipe…")).toHaveCount(0);
  });

  test("Review loads in the form's shape too", async ({ page }) => {
    const release = await hold(page, `**/api/imports/${id}`, ready);
    await page.goto(`/imports/${id}`);

    await expect(page.getByText("Loading the recipe…")).toBeAttached();
    if (shots) await page.screenshot({ path: `${shots}/review-loading-390.png` });
    await expect(page.locator("main [aria-hidden=true]").first()).toBeVisible();

    release();
    await expect(page.getByRole("button", { name: "Save to My recipes" })).toBeVisible();
  });
});

test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the editor's breadcrumbs start where the recipe's do", async ({ page }) => {
    const recipe = await firstRecipe(page);
    const breadcrumbs = page.getByRole("navigation", { name: "Breadcrumb" });

    await page.goto(`/recipes/${recipe}`);
    const onRecipe = (await breadcrumbs.boundingBox())!;
    if (shots) await page.screenshot({ path: `${shots}/recipe-1440.png` });

    await page.goto(`/recipes/${recipe}/edit`);
    await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/edit-1440.png` });
    expect((await breadcrumbs.boundingBox())!.x).toBe(onRecipe.x);

    await page.goto("/recipes/new");
    await expect(page.getByRole("button", { name: "Save recipe" })).toBeVisible();
    expect((await breadcrumbs.boundingBox())!.x).toBe(onRecipe.x);
  });

  test("Edit loads in the form's shape, its two columns too", async ({ page }) => {
    const recipe = await firstRecipe(page);
    const release = await hold(page, `**/api/recipes/${recipe}`);
    await page.goto(`/recipes/${recipe}/edit`);
    await expect(page.getByText("Loading the recipe…")).toBeAttached();

    if (shots) await page.screenshot({ path: `${shots}/edit-loading-1440.png` });
    await expect(page.locator("main [aria-hidden=true]").first()).toBeVisible();

    release();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
  });

  test("a Review opened while the draft cooks opens it once it's ready", async ({ page }) => {
    let asked = 0;
    await page.route(`**/api/imports/${id}`, (route) => {
      asked += 1;
      return route.fulfill({ json: asked === 1 ? cooking : ready });
    });
    await page.goto(`/imports/${id}`);
    await expect(page.getByRole("heading", { name: "No draft to review" })).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/review-cooking-1440.png` });

    await expect(page.getByLabel("Title")).toHaveValue("Tomato pasta", { timeout: 5000 });
    if (shots) await page.screenshot({ path: `${shots}/review-ready-1440.png` });
  });
});
