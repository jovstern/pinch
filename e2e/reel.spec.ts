import { expect, test } from "./fixtures.ts";

// M6's demo (pr-demo skill): an Instagram reel becomes a draft with its picture, saved as a
// recipe that shows it, then cooked a step at a time. The fake extractor stands in for yt-dlp and
// Gemini (design §9): its picture is a plain tile. The pauses let a viewer follow the video.
// A picture that didn't load would fail the test: Chrome logs it as a console error (fixtures.ts).
test("paste a reel, review the draft with its picture, save it, cook it", async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("Pinch a recipe from a reel")
    .fill("https://www.instagram.com/reel/e2e-pasta/");
  await page.getByRole("button", { name: "Pinch it" }).click();

  const reel = page.getByRole("listitem").filter({ hasText: "instagram.com/reel/e2e-pasta" });
  await expect(reel.getByText("Ready to review")).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1000);
  await reel.getByRole("link", { name: "Ready to review" }).click();

  await expect(page.getByText("Pinch read this from Instagram")).toBeVisible();
  // The cover, first: the other pictures to choose from are under it (D58).
  await expect(page.getByRole("main").getByRole("presentation").first()).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Save to My recipes" }).click();

  const title = page.getByRole("heading", { level: 1, name: "Tomato pasta (from instagram)" });
  await expect(title).toBeVisible();
  await expect(page.getByRole("main").getByRole("presentation").first()).toBeVisible();
  await page.waitForTimeout(1500);

  await page.getByRole("link", { name: "Cook", exact: true }).click();
  await expect(page.getByText("Step 1 of 2")).toBeVisible();
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Step 2 of 2")).toBeVisible();
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(title).toBeVisible();
});

// The fallback: photos or screenshots become a draft, the first one its picture, uploaded from
// the paste box's picture button, and the draft is reviewed on the page.
test("upload a screenshot, review the draft made from it", async ({ page }) => {
  // A 1×1 PNG: the fake extractor doesn't read it; the API checks it's an image.
  const screenshot = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.goto("/");
  // The paste box's picture button opens the photos' dialog; chosen, they wait in it until its
  // Pinch it (not the paste box's).
  await page.getByRole("button", { name: "Upload photos of a recipe" }).click();
  const dialog = page.getByRole("dialog", { name: "Upload photos of a recipe" });
  await dialog
    .getByLabel("Drag photos here, or choose them")
    .setInputFiles({ name: "recipe.png", mimeType: "image/png", buffer: screenshot });
  await expect(dialog.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await dialog.getByRole("button", { name: "Pinch it" }).click();
  await expect(dialog).toBeHidden();

  // By its count: once ready, the card is named by the draft's title.
  const shots = page.getByRole("listitem").filter({ hasText: "1 photo" });
  await expect(shots.getByText("Ready to review")).toBeVisible({ timeout: 15_000 });
  await shots.getByRole("link", { name: "Ready to review" }).click();

  await expect(page.getByText("Pinch read this from your photos")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Tomato pasta (from images)");
  await expect(page.getByRole("main").getByRole("presentation").first()).toBeVisible();
  await page.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard draft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add recipe" })).toBeVisible();
});
