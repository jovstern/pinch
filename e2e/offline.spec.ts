import { expect, test } from "./fixtures.ts";

// Offline, and after a deploy (launch audit states-1, edges-8): a page says what's wrong, or
// loads again, rather than staying a skeleton or failing whole.

test.describe("offline", () => {
  // Chrome logs each fetch it can't make.
  test.use({ expectedConsoleErrors: [/ERR_INTERNET_DISCONNECTED/] });

  test("a page opened offline says to check the connection, then fills in once back", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.context().setOffline(true);
    await page.getByRole("link", { name: "My recipes" }).first().click();
    await expect(page.getByText("Check your connection, then try again.")).toBeVisible();
    await page.screenshot({ path: "test-results/shots/la3-offline.png" });

    await page.context().setOffline(false);
    await expect(page.getByRole("link", { name: /Pancakes/ }).first()).toBeVisible();
  });
});

test.describe("after a deploy", () => {
  // The old version's menu chunk is gone: a 404, and the import that fails on it.
  test.use({
    expectedConsoleErrors: [/404|dynamically imported module|RecipeMenu/],
  });

  test("a chunk gone since the page was opened loads the page again, and ⋯ then works", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/recipes");
    await page
      .getByRole("link", { name: /Pancakes/ })
      .first()
      .click();
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();

    // A deploy: the chunk the open page knows of is gone; the page loaded again finds the new one.
    let gone = true;
    await page.route("**/assets/RecipeMenu-*.js", (route) =>
      gone ? route.fulfill({ status: 404 }) : route.continue(),
    );
    const reloaded = page.waitForEvent("load");
    await page.getByRole("button", { name: "More actions" }).click();
    gone = false;
    await reloaded;
    await expect(heading).toBeVisible();
    await expect(page.getByText("This page didn't load")).toBeHidden();
    await page.screenshot({ path: "test-results/shots/la3-deploy.png" });

    await page.getByRole("button", { name: "More actions" }).click();
    await expect(page.getByRole("menuitem", { name: "Edit" })).toBeVisible();
  });
});
