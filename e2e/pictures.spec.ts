import { expect, scan, test } from "./fixtures.ts";

// Other pictures (design D58): the fake extractor makes a cover and five frames; one is chosen
// on the review, and the saved recipe's picture is that one.
test("a draft's other pictures: one is chosen on the review, and the recipe keeps it", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Pinch a recipe from a reel").fill("https://youtu.be/e2e-pictures");
  await page.getByRole("button", { name: "Pinch it" }).click();
  const item = page.getByRole("listitem").filter({ hasText: "youtu.be/e2e-pictures" });
  await item.getByRole("link", { name: "Ready to review" }).click({ timeout: 15_000 });

  const row = page.getByRole("group", { name: "Other pictures" }).locator("visible=true");
  // The cover and the fake's five frames: six to choose from.
  await expect(row.getByRole("button")).toHaveCount(6);
  await expect(row.getByRole("button", { name: "The post's picture" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect((await scan(page)).violations).toEqual([]);

  // The third in the row: the second frame.
  await row.getByRole("button", { name: "Picture 3" }).click();
  await expect(row.getByRole("button", { name: "Picture 3" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const approved = page.waitForRequest((request) => request.url().endsWith("/approve"));
  await page.getByRole("button", { name: "Save to My recipes" }).click();
  expect((await approved).postDataJSON()).toMatchObject({ picture: 1 });

  // The recipe's picture is the frame chosen: the fake's second, its blue.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const picture = page.locator("img[src$='/thumbnail']").locator("visible=true").first();
  await expect(picture).toBeVisible();
  const colour = await picture.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    context?.drawImage(image, 0, 0, 1, 1);
    return Array.from(context?.getImageData(0, 0, 1, 1).data ?? []).slice(0, 3);
  });
  // #1f5fbf, give or take the WebP's rounding.
  expect(colour[2]).toBeGreaterThan(150);
  expect(colour[0]).toBeLessThan(80);
});
