import { expect, test } from "./fixtures.ts";

// Focus after a toast's Undo (the launch audit's a11y-3, design §14): the toast closes as Undo is
// pressed, and the focus goes back where it was before the toast, or when that's gone (a deleted
// recipe's page) to the page's h1, so the next Tab carries on from the page, not from the logo.

const shots = process.env.SHOTS_DIR;

test("Undo a delete from the keyboard: the focus is on My recipes' heading", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const created = await page.request.post("/api/recipes", {
    data: {
      title: "Focus dumplings",
      ingredients: [{ name: "flour" }],
      steps: ["Fold."],
      tags: [],
    },
  });
  const { id } = (await created.json()) as { id: string };
  await page.goto(`/recipes/${id}`);

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  const undo = page
    .getByRole("listitem")
    .filter({ hasText: "Deleted Focus dumplings" })
    .getByRole("button", { name: "Undo" });
  await undo.focus();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("link", { name: /Focus dumplings/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "My recipes" })).toBeFocused();
  // The next Tab is the page's first control, not the logo.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Skip the filters" })).toBeFocused();
  if (shots) await page.screenshot({ path: `${shots}/undo-delete-tab-1440.png` });
});

test("Undo Pinch it from the keyboard: the focus goes back to Pinch it", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Pinch a recipe from a reel").fill("https://youtu.be/e2e-focus-undo");
  const pinchIt = page.getByRole("button", { name: "Pinch it" });
  await pinchIt.focus();
  await page.keyboard.press("Enter");
  const undo = page
    .getByRole("listitem")
    .filter({ hasText: "Pinching it" })
    .getByRole("button", { name: "Undo" });
  await undo.focus();
  await page.keyboard.press("Enter");

  await expect(page.getByText("Cancelled")).toBeVisible();
  // Where it was before the toast (Sonner's own), as that is still on the page.
  await expect(pinchIt).toBeFocused();
});
