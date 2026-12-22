import { randomInt, randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// All recipes (design §14.1, D61), and the demo for it (pr-demo skill): a post another cook saved
// is on the grid; its preview credits the post; Pinch it copies the shared answer (§4.6) rather
// than reading the post again. The pauses let a viewer follow the video.

// Another cook, through the API as the app does: pinches the post and saves its draft. request
// has cookies of its own, so this is not the page's user; it signs up from an address of its own
// (the sign-up limit, e2e/fixtures.ts).
async function savedByAnotherCook(request: APIRequestContext, url: string) {
  const signup = await request.post("/api/auth/signup", {
    data: { email: `e2e-${randomUUID()}@example.com`, password: "an e2e password", name: "Dana" },
    headers: { "X-Forwarded-For": `10.${String(randomInt(256))}.${String(randomInt(256))}.4` },
  });
  expect(signup.status()).toBe(201);
  const created = await request.post("/api/imports", { data: { type: "link", url } });
  expect(created.status()).toBe(202);
  const { id } = (await created.json()) as { id: string };
  const job = () => request.get(`/api/imports/${id}`).then((response) => response.json());
  // The fake extractor takes about 4 s with the worker's claim.
  await expect
    .poll(async () => ((await job()) as { status: string }).status, { timeout: 15_000 })
    .toBe("ready");
  const { draft } = (await job()) as { draft: object };
  expect((await request.post(`/api/imports/${id}/approve`, { data: draft })).status()).toBe(201);
}

test("a post another cook saved: its preview, then Pinch it", async ({ page, request }) => {
  // A post of this run's own: the other files' saved posts share the fake extractor's title, so
  // the card is found by its link, which ends with the post's id.
  const id = `e2e-explore-${randomUUID().slice(0, 8)}`;
  await savedByAnotherCook(request, `https://www.instagram.com/reel/${id}/`);

  await page.goto("/explore?sort=newest");
  const card = page.locator(`a[href$="${id}"]`);
  await expect(card).toContainText("Tomato pasta (from instagram)");
  await expect(card).toContainText("1 saved");
  await page.waitForTimeout(1500);

  await card.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Tomato pasta (from instagram)" }),
  ).toBeVisible();
  // The post credited by its link, rebuilt from the key (urlOfKey).
  await expect(page.getByRole("link", { name: /Instagram/ })).toHaveAttribute(
    "href",
    `https://www.instagram.com/p/${id}/`,
  );
  await expect(page.getByRole("list", { name: "Ingredients" })).toContainText("200 g spaghetti");
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "Pinch it" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Pinching it" })).toBeVisible();
  await page.waitForTimeout(1000);

  await page.getByRole("link", { name: /^Add recipe/ }).click();
  const job = page.getByRole("listitem").filter({ hasText: `instagram.com/p/${id}` });
  await job.getByRole("link", { name: /Ready to review/ }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Tomato pasta (from instagram)");
  // The shared answer, not a second read: it keeps the cover only, so there are no frames to
  // choose from, which a read of the post makes (the fake extractor's five, D58).
  await expect(page.getByRole("group", { name: "Other pictures" })).toHaveCount(0);
  await page.waitForTimeout(1500);
});
