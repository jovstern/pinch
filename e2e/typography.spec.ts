import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// The typography of the words (design §16.7, §16.9; the launch audit's copy-7, copy-8, copy-10):
// tags in sentence case beside the other labels, and a number kept on the line of its unit.

const shots = process.env.SHOTS_DIR;

async function setLanguage(page: Page, language: "en" | "he") {
  const saved = await page.request.patch("/api/auth/me", { data: { language } });
  expect(saved.ok()).toBe(true);
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the Filters sheet's tags are in sentence case, as Newest and By me are", async ({
    page,
  }) => {
    await setLanguage(page, "en");
    await page.goto("/recipes");
    await page.getByRole("button", { name: /^Filters/ }).click();
    const sheet = page.getByRole("dialog");
    const italian = sheet.getByText(/^italian$/i);
    await italian.scrollIntoViewIfNeeded();
    if (shots) await page.screenshot({ path: `${shots}/filters-en.png` });
    await expect(italian).toHaveText("Italian");
    await expect(sheet.getByText("Middle eastern", { exact: true })).toBeVisible();
    await expect(sheet.getByText("Gluten free", { exact: true })).toBeVisible();
  });
});

test.describe("at 360 px", () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test("in Hebrew, the photos' limits keep 10 and MB together", async ({ page }) => {
    await setLanguage(page, "he");
    await page.goto("/");
    await page.getByRole("button", { name: "להעלות תמונות של מתכון" }).click();
    const limits = page.getByRole("dialog").getByText(/^עד 4 למתכון אחד/);
    await expect(limits).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/photos-he.png` });
    // toContainText would read a no-break space as a space.
    expect(await limits.textContent()).toContain("10\u00A0MB");
  });
});
