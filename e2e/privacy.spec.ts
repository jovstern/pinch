import { expect, newVisitor, scan, test } from "./fixtures.ts";

// Privacy (design §14, D55): a page for anyone, signed in or out, linked under Sign up and Log in,
// in English and Hebrew.
test.use({ viewport: { width: 390, height: 844 } });

const shots = process.env.SHOTS_DIR;

test("a new visitor goes from Sign up to the privacy page, which has no accessibility violations", async ({
  page,
}) => {
  await newVisitor(page);
  await page.goto("/signup");
  await expect(page.getByRole("heading", { level: 1, name: "Sign up" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/signup-after.png`, fullPage: true });
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  expect((await scan(page)).violations).toEqual([]);
  if (shots) await page.screenshot({ path: `${shots}/privacy-en.png`, fullPage: true });
});

test("signed in, the privacy page shows, and its wordmark leads back to Add recipe", async ({
  page,
}) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  await page.getByRole("link", { name: "Pinch" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("in Hebrew, the privacy page is in Hebrew, right to left, with no accessibility violations", async ({
  page,
}) => {
  await page.context().clearCookies();
  await page
    .context()
    .addCookies([{ name: "pinch_lang", value: "he", domain: "localhost", path: "/" }]);
  await page.goto("/privacy");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1, name: "פרטיות" })).toBeVisible();
  expect((await scan(page)).violations).toEqual([]);
  if (shots) await page.screenshot({ path: `${shots}/privacy-he.png`, fullPage: true });
});
