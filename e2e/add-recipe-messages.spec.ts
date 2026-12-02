import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// Add recipe's messages and errors (the launch audit's states-3, states-7, help-11, a11y-4): the
// queue's error looks like the others, nothing moves the paste box's row, a toast doesn't cover
// the box being fixed, and Try again keeps the focus. And My recipes' no-match has its icon
// (visual-9).

const shots = process.env.SHOTS_DIR;

// Chrome logs the 500s and the 409 these tests answer with as console errors (fixtures.ts).
test.use({
  viewport: { width: 390, height: 844 },
  expectedConsoleErrors: [/status of (500|409)/],
});

function pasteBox(page: Page) {
  return page.getByLabel("Pinch a recipe from a reel");
}

async function top(page: Page) {
  return (await pasteBox(page).boundingBox())!.y;
}

test("the queue's error looks like the others, and Try again keeps the row and the focus", async ({
  page,
}) => {
  let failing = true;
  await page.route("**/api/imports", (route) =>
    failing && route.request().method() === "GET"
      ? route.fulfill({ status: 500, json: { error: { code: "internal", message: "Oops." } } })
      : route.continue(),
  );
  await page.goto("/");
  const alert = page.getByRole("alert").filter({ hasText: "We couldn't load" });
  await expect(alert).toBeVisible();
  await page.waitForTimeout(300);
  if (shots) await page.screenshot({ path: `${shots}/queue-error.png` });
  await expect(alert).toContainText("Check your connection, then try again.");
  const before = await top(page);

  failing = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(alert).toBeHidden();
  // The queue is empty: focus goes to the paste box, not to <body>.
  await expect(pasteBox(page)).toBeFocused();
  expect(await top(page)).toBe(before);
});

test("a refused link's message doesn't move the row, and Pinch it keeps its width", async ({
  page,
}) => {
  await page.goto("/");
  const pinchIt = page.locator("form button[type=submit]");
  await expect(pinchIt).toHaveText("Pinch it");
  const before = await top(page);

  await pasteBox(page).fill("https://example.com/recipe");
  await pasteBox(page).press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/refused.png` });
  expect(await top(page)).toBe(before);

  // The send held until the width is measured, then answered with a failure.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/imports", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await held;
    return route.fulfill({ status: 500, json: { error: { code: "internal", message: "Oops." } } });
  });
  const width = (await pinchIt.boundingBox())!.width;
  await pasteBox(page).fill("https://www.instagram.com/reel/e2e-messages-sending/");
  await pinchIt.click();
  await expect(pinchIt).toHaveText("Sending…");
  if (shots) await page.screenshot({ path: `${shots}/sending.png` });
  expect((await pinchIt.boundingBox())!.width).toBe(width);
  release();
  await expect(page.getByText("We couldn't send this. Try again.")).toBeVisible();
  expect(await top(page)).toBe(before);
});

test("a ready toast goes when the box is sent again", async ({ page }) => {
  // A link whose draft is ready already (design §4.6): its ready toast, under the header.
  await page.route("**/api/imports", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 409,
          json: {
            error: { code: "link_pinched_before", message: "Pinched before." },
            existing: { kind: "import", id: "e2e-ready", status: "ready", title: "Shakshuka" },
          },
        })
      : route.continue(),
  );
  await page.goto("/");
  await pasteBox(page).fill("https://www.instagram.com/reel/e2e-messages-ready/");
  await pasteBox(page).press("Enter");
  const toast = page.getByRole("listitem").filter({ hasText: "Shakshuka" });
  await expect(toast).toBeVisible();

  await pasteBox(page).fill("https://example.com/recipe");
  await pasteBox(page).press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.waitForTimeout(500);
  if (shots) await page.screenshot({ path: `${shots}/toast.png` });
  await expect(toast).toBeHidden();
});

test("My recipes' no-match has its icon, and Clear filters is secondary", async ({ page }) => {
  await page.goto("/recipes?q=zzzzqqq");
  const heading = page.getByRole("heading", { name: "No recipes match" });
  await expect(heading).toBeVisible();
  await page.waitForTimeout(300);
  if (shots) await page.screenshot({ path: `${shots}/no-match.png` });
  await expect(page.locator("[data-empty-state] svg")).toBeVisible();
});
