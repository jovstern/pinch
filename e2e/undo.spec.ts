import { expect, test } from "./fixtures.ts";

// Undo in the toasts (design D27): a delete is kept a while, so Undo brings it back, and Pinch
// it's Undo cancels the import. Each test writes its own recipe or link.
test("delete a recipe, then Undo: it's back in My recipes", async ({ page }) => {
  const created = await page.request.post("/api/recipes", {
    data: { title: "Undo dumplings", ingredients: [{ name: "flour" }], steps: ["Fold."], tags: [] },
  });
  const { id } = (await created.json()) as { id: string };
  await page.goto(`/recipes/${id}`);

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My recipes" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Undo dumplings/ })).toHaveCount(0);
  await page.waitForTimeout(500);
  await page
    .getByRole("listitem")
    .filter({ hasText: "Deleted Undo dumplings" })
    .getByRole("button", { name: "Undo" })
    .click();

  await expect(page.getByRole("link", { name: /Undo dumplings/ })).toBeVisible();
  await expect(page.getByText("Back in My recipes")).toBeVisible();
  await page.waitForTimeout(1000);
  await page
    .getByRole("listitem")
    .filter({ hasText: "Back in My recipes" })
    .getByRole("button", { name: "View" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Undo dumplings" })).toBeVisible();
});

// Nobody has to be quick (WCAG 2.2.1): it used to go after 8 s.
test("a toast with Undo stays until it's closed", async ({ page }) => {
  const created = await page.request.post("/api/recipes", {
    data: { title: "Patient pie", ingredients: [{ name: "flour" }], steps: ["Bake."], tags: [] },
  });
  const { id } = (await created.json()) as { id: string };
  await page.goto(`/recipes/${id}`);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();

  const toast = page.getByRole("listitem").filter({ hasText: "Deleted Patient pie" });
  await expect(toast).toBeVisible();
  await page.waitForTimeout(9000);
  await expect(toast.getByRole("button", { name: "Undo" })).toBeVisible();
  // By keyboard, the focus isn't lost with it.
  await toast.getByRole("button", { name: "Close toast" }).focus();
  await page.keyboard.press("Enter");
  await expect(toast).toHaveCount(0);
  await expect(page.locator("body")).not.toBeFocused();
});

test("Pinch it, then Undo: the link leaves the queue", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Pinch a recipe from a reel").fill("https://youtu.be/e2e-undo");
  await page.getByRole("button", { name: "Pinch it" }).click();

  const link = page.getByRole("listitem").filter({ hasText: "youtu.be/e2e-undo" });
  await expect(link).toBeVisible();
  await page.waitForTimeout(500);
  await page
    .getByRole("listitem")
    .filter({ hasText: "Pinching it" })
    .getByRole("button", { name: "Undo" })
    .click();

  // The worker never saves a cancelled import's draft: workLoop.test.ts.
  await expect(page.getByText("Cancelled")).toBeVisible();
  await expect(link).toHaveCount(0);
});
