import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// What the keyboard focuses is in view, not under something pinned over the page nor off to the
// side (WCAG 2.4.11, design §14).

const shots = process.env.SHOTS_DIR;

// Tab until the focus is on the element, as a keyboard user would get there.
async function tabTo(page: Page, element: Locator, most = 40) {
  for (let presses = 0; presses < most; presses++) {
    await page.keyboard.press("Tab");
    if (await element.evaluate((node) => node === document.activeElement)) return;
  }
  throw new Error("Tab never reached the element");
}

test.describe("on a short screen", () => {
  // 640×400: a 1280×800 laptop at 200 % zoom, the floating Write a recipe at its bottom.
  test.use({ viewport: { width: 640, height: 400 } });

  test("a queue card's Review, tabbed to, isn't under the floating Write a recipe", async ({
    page,
  }) => {
    const saved = await page.request.patch("/api/auth/me", { data: { language: "en" } });
    expect(saved.ok()).toBe(true);
    await page.goto("/");
    for (const name of ["e2e-focus-one", "e2e-focus-two", "e2e-focus-three"]) {
      await page
        .getByLabel("Pinch a recipe from a reel")
        .fill(`https://www.instagram.com/reel/${name}/`);
      await page.getByRole("button", { name: "Pinch it" }).click();
      const card = page.getByRole("listitem").filter({ hasText: name });
      await expect(card.getByText("Ready to review")).toBeVisible({ timeout: 15_000 });
    }
    // Afresh, without the ready toasts, scrolled to the top.
    await page.reload();
    await page.getByLabel("Pinch a recipe from a reel").focus();

    // The middle card's Review (newest first), its top just on screen, as scrolling by hand leaves
    // it: Tab scrolls it only as far as the screen's bottom edge, where the pill is. Reached by
    // Tab, then Shift+Tab to the control before it, then Tab again from there.
    const review = page
      .getByRole("listitem")
      .filter({ hasText: "e2e-focus-two" })
      .getByRole("link", { name: "Ready to review" });
    await tabTo(page, review);
    await page.keyboard.press("Shift+Tab");
    await review.evaluate((link) => {
      window.scrollBy(0, link.getBoundingClientRect().top - (window.innerHeight - 16));
    });
    await page.keyboard.press("Tab");
    await expect(review).toBeFocused();
    const write = page.getByRole("link", { name: "Write a recipe" });
    const [reviewBox, writeBox] = [await review.boundingBox(), await write.boundingBox()];
    if (shots) await page.screenshot({ path: `${shots}/review-640x400.png` });
    expect(reviewBox!.y + reviewBox!.height).toBeLessThanOrEqual(writeBox!.y);
  });
});

test.describe("on a narrow phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  for (const language of ["en", "he"] as const) {
    test(`each quick filter tabbed to is whole on the screen (${language})`, async ({ page }) => {
      const saved = await page.request.patch("/api/auth/me", { data: { language } });
      expect(saved.ok()).toBe(true);
      await page.goto("/recipes");
      const chips = page
        .getByRole("group", { name: language === "en" ? "Common tags" : "תגיות נפוצות" })
        .getByRole("button");
      await expect(chips).toHaveCount(5);
      await tabTo(page, chips.first());
      for (const chip of await chips.all()) {
        await expect(chip).toBeFocused();
        await expect(chip).toBeInViewport({ ratio: 1 });
        await page.keyboard.press("Tab");
      }
    });
  }

  // At its visible edge, by hand: Playwright's click would scroll it into view first.
  test("a quick filter cut off by the screen's edge can be pressed", async ({ page }) => {
    const saved = await page.request.patch("/api/auth/me", { data: { language: "en" } });
    expect(saved.ok()).toBe(true);
    await page.goto("/recipes");
    const chip = page.getByRole("button", { name: "Breakfast" });
    await expect(chip).toBeVisible();
    const box = (await chip.boundingBox())!;
    expect(box.x + box.width).toBeGreaterThan(320);
    await page.mouse.move(box.x + 10, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 360, height: 780 } });

  for (const language of ["en", "he"] as const) {
    test(`in cook mode (${language}), Tab from step 1's last checkbox brings step 2 in, and the status follows`, async ({
      page,
    }) => {
      const saved = await page.request.patch("/api/auth/me", { data: { language } });
      expect(saved.ok()).toBe(true);
      await page.goto("/recipes");
      await page.getByRole("link", { name: /Red lentil soup/ }).click();
      await page
        .getByRole("link", { name: language === "en" ? "Cook" : "לבשל", exact: true })
        .click();
      const stepOf = (position: number) =>
        language === "en" ? `Step ${String(position)} of 2` : `שלב ${String(position)} מתוך 2`;
      const first = page.getByRole("listitem", { name: stepOf(1) });
      const second = page.getByRole("listitem", { name: stepOf(2) });
      await expect(first).toBeInViewport({ ratio: 0.9 });

      // Step 1, "Soften the onion and carrot.": its last checkbox, then Tab to step 2's timer.
      await first.getByRole("checkbox").last().focus();
      await page.keyboard.press("Tab");
      const timer = second.getByRole("button");
      await expect(timer).toBeFocused();
      if (shots) {
        // Once a smooth scroll would be over: the shot shows where the focus ends up.
        await page.waitForTimeout(1000);
        await page.screenshot({ path: `${shots}/cook-tab-${language}-360.png` });
      }
      await expect(timer).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("status").filter({ hasText: stepOf(2) })).toBeVisible();
    });
  }
});
