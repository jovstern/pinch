import { expect, test } from "./fixtures.ts";

// The drawn avatars (design §14, D62): picked in the avatar's menu, kept on the account.
test("a cook picks an avatar by keyboard, and has it after a reload", async ({ page }) => {
  await page.goto("/recipes");
  const account = page.getByRole("button", { name: "Your account" });
  const picture = account.getByRole("presentation");
  await expect(picture).toHaveAttribute("src", "/avatars/dumpling.svg");

  await account.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Avatar" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Dumpling" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  const saved = page.waitForResponse("/api/auth/me");
  await page.keyboard.press("Enter");
  await expect(picture).toHaveAttribute("src", "/avatars/leo.svg");
  await expect(
    page.getByRole("menuitemradio", { name: "Leo, cook with a moustache and a chef's hat" }),
  ).toBeChecked();
  expect((await saved).status()).toBe(200);

  await page.reload();
  await expect(picture).toHaveAttribute("src", "/avatars/leo.svg");
});

test("on a screen shorter than the menu, the menu scrolls to its last choice", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 480 });
  await page.goto("/recipes");
  await page.getByRole("button", { name: "Your account" }).click();
  const logOut = page.getByRole("menuitem", { name: "Log out" });
  await expect(logOut).not.toBeInViewport();
  await logOut.scrollIntoViewIfNeeded();
  await expect(logOut).toBeInViewport({ ratio: 1 });
});
