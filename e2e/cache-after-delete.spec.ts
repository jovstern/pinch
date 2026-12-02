import { expect, test } from "./fixtures.ts";

// After Delete, the recipe's page isn't kept in the cache (design §14): Back to it asks the API,
// which answers 404, instead of showing the recipe as if it were still there. Undo still brings
// it back. Chrome logs the 404 as an error, as the page shows it as it should.
test.use({ expectedConsoleErrors: [/status of 404/] });

const shots = process.env.SHOTS_DIR;

test("Back after deleting a recipe says it's gone; Undo brings it back", async ({ page }) => {
  const created = await page.request.post("/api/recipes", {
    data: {
      title: "Gone gazpacho",
      ingredients: [{ name: "tomatoes" }],
      steps: ["Blend."],
      tags: [],
    },
  });
  const { id } = (await created.json()) as { id: string };
  await page.goto("/recipes");
  await page.getByRole("link", { name: /Gone gazpacho/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Gone gazpacho" })).toBeVisible();

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My recipes" })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(`/recipes/${id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Gone gazpacho" })).toHaveCount(0);
  if (shots) await page.screenshot({ path: `${shots}/back-after-delete.png` });

  await page
    .getByRole("listitem")
    .filter({ hasText: "Deleted Gone gazpacho" })
    .getByRole("button", { name: "Undo" })
    .click();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Back in My recipes" })
    .getByRole("button", { name: "View" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Gone gazpacho" })).toBeVisible();
});
