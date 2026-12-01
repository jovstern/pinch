import { sampleRecipes } from "../server/src/db/seed.ts";
import { expect, test } from "./fixtures.ts";

// Delete account (design §8.3, D54): in the avatar's menu, above Log out; its question counts the
// recipes that go with it, and once it's done the page is Log in, signed out. The tests run in
// order: the last deletes this file's account.
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 390, height: 844 } });

const shots = process.env.SHOTS_DIR;
const recipes = sampleRecipes.length;

test("the avatar's menu has Delete account above Log out", async ({ page }) => {
  await page.goto("/recipes");
  await page.getByRole("button", { name: "Your account" }).click();
  const items = page.getByRole("menuitem");
  await expect(items.last()).toHaveText("Log out");
  await expect(items.nth(-2)).toHaveText("Delete account…");
  if (shots) await page.screenshot({ path: `${shots}/menu-en.png` });
});

test("in Hebrew, the question counts the recipes in Hebrew", async ({ page }) => {
  expect((await page.request.patch("/api/auth/me", { data: { language: "he" } })).ok()).toBe(true);
  await page.goto("/recipes");
  await page.getByRole("button", { name: "החשבון שלך" }).click();
  await page.getByRole("menuitem", { name: "למחוק את החשבון…" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toHaveAccessibleName(
    `למחוק את החשבון שלך ואת כל ${String(recipes)} המתכונים שבו?`,
  );
  if (shots) await page.screenshot({ path: `${shots}/dialog-he.png` });
  await dialog.getByRole("button", { name: "להשאיר את החשבון" }).click();
  await expect(dialog).toHaveCount(0);
  expect((await page.request.patch("/api/auth/me", { data: { language: "en" } })).ok()).toBe(true);
});

test("Delete account deletes it, and the page is Log in, signed out", async ({ page }) => {
  await page.goto("/recipes");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Delete account…" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toHaveAccessibleName(
    `Delete your account and all ${String(recipes)} recipes?`,
  );
  await expect(dialog).toContainText("This can't be undone.");
  if (shots) await page.screenshot({ path: `${shots}/dialog-en.png` });

  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Log in" })).toBeVisible();
  // Signed out: nobody is signed in, and the recipes' count answers 401.
  expect(await (await page.request.get("/api/auth/me")).json()).toBeNull();
  expect((await page.request.get("/api/recipes/count")).status()).toBe(401);
  if (shots) await page.screenshot({ path: `${shots}/after-delete.png` });
});
