import type { Page } from "@playwright/test";
import { expect, newVisitor, test } from "./fixtures.ts";

// A page opened from inside the app takes the focus on its title (PageHeading, design §14), so the
// keyboard and a screen reader carry on from there, not from the top of the document.

async function openWithEnter(page: Page, role: "link" | "button" | "menuitem", name: string) {
  await page.getByRole(role, { name, exact: true }).first().focus();
  await page.keyboard.press("Enter");
}

const title = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });

test("a tab, a card, Cook, Done, Edit, Cancel and a tag each open a page focused on its title", async ({
  page,
}) => {
  await page.goto("/");
  await openWithEnter(page, "link", "My recipes");
  await expect(title(page, /^My recipes/)).toBeFocused();

  await page.getByRole("link", { name: /Red lentil soup/ }).focus();
  await page.keyboard.press("Enter");
  await expect(title(page, "Red lentil soup")).toBeFocused();

  await openWithEnter(page, "link", "Cook");
  await expect(page).toHaveURL(/\/cook$/);
  await expect(title(page, "Red lentil soup")).toBeFocused();
  await openWithEnter(page, "button", "Next");
  await openWithEnter(page, "button", "Done");
  await expect(page).not.toHaveURL(/\/cook$/);
  await expect(title(page, "Red lentil soup")).toBeFocused();

  await openWithEnter(page, "button", "More actions");
  await openWithEnter(page, "menuitem", "Edit");
  await expect(title(page, "Edit Red lentil soup")).toBeFocused();
  await openWithEnter(page, "link", "Cancel");
  await expect(title(page, "Red lentil soup")).toBeFocused();

  await page.locator('main a[href^="/recipes?"]').first().focus();
  await page.keyboard.press("Enter");
  await expect(title(page, /^My recipes/)).toBeFocused();
});

test("a draft opened from the queue is focused on its title", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Pinch a recipe from a reel").fill("https://youtu.be/e2e-focus-review");
  await page.getByRole("button", { name: "Pinch it" }).click();
  await page.getByRole("link", { name: "Ready to review" }).focus({ timeout: 15_000 });
  await page.keyboard.press("Enter");
  await expect(title(page, /^Review /)).toBeFocused();
});

// The page the browser loaded leaves the focus alone only the first time.
test("Back to the page the browser loaded is focused on its title", async ({ page }) => {
  await page.goto("/recipes");
  await page.getByRole("link", { name: /Red lentil soup/ }).focus();
  await page.keyboard.press("Enter");
  await expect(title(page, "Red lentil soup")).toBeFocused();
  await page.goBack();
  await expect(title(page, /^My recipes/)).toBeFocused();
});

// Its toast is left out on this page (useImportToasts), so the focus is what says it.
test("a draft that gets ready on its own page is focused on its title", async ({ page }) => {
  const created = await page.request.post("/api/imports", {
    data: { type: "link", url: "https://youtu.be/e2e-focus-own-page" },
  });
  const { id } = (await created.json()) as { id: string };
  await page.goto(`/imports/${id}`);
  await expect(title(page, "No draft to review")).toBeVisible();
  await expect(title(page, /^Review /)).toBeFocused({ timeout: 15_000 });
});

test("Log in to Sign up is focused on its title", async ({ page }) => {
  await newVisitor(page);
  await page.goto("/login");
  await openWithEnter(page, "link", "Sign up");
  await expect(title(page, "Sign up")).toBeFocused();
});

test("a page the browser loads, or a filter on it, leaves the focus alone", async ({ page }) => {
  await page.goto("/recipes");
  await expect(title(page, /^My recipes/)).toBeVisible();
  await expect(page.locator("body")).toBeFocused();
  const quick = page.getByRole("checkbox", { name: "Breakfast" });
  await quick.focus();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/breakfast/);
  await expect(quick).toBeFocused();
});

// Empty, before the first toast: a screen reader may miss words that come with their region.
test("the region that reads the toasts is on the page before the first one", async ({ page }) => {
  await page.goto("/recipes");
  await expect(page.getByRole("region", { name: /Notifications/ })).toBeAttached();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
});
