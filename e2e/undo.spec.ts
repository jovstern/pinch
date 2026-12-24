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

// By keyboard, ✕ keeps the focus on the page, with another toast still open and without.
test("a toast with Undo is closed with its ✕, and the focus isn't lost with it", async ({
  page,
}) => {
  for (const title of ["Patient pie", "Patient plum cake"]) {
    const created = await page.request.post("/api/recipes", {
      data: { title, ingredients: [{ name: "flour" }], steps: ["Bake."], tags: [] },
    });
    const { id } = (await created.json()) as { id: string };
    // The second from inside the app, so the first one's toast is still there.
    if (title === "Patient pie") await page.goto("/recipes");
    else await page.getByRole("link", { name: "All recipes" }).click();
    await page.evaluate((path) => {
      window.history.pushState(null, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, `/recipes/${id}`);
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Delete…" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText(`Deleted ${title}`)).toBeVisible();
  }

  const heading = page.getByRole("heading", { level: 1, name: /^My recipes/ });
  for (const title of ["Patient plum cake", "Patient pie"]) {
    const toast = page.getByRole("listitem").filter({ hasText: `Deleted ${title}` });
    await toast.getByRole("button", { name: "Close toast" }).focus();
    await page.keyboard.press("Enter");
    await expect(toast).toHaveCount(0);
    await expect(heading).toBeFocused();
  }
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
