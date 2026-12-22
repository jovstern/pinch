import { randomInt, randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// All recipes (design §14.1, D61), and the demo for it (pr-demo skill): a post another cook saved
// is on the grid; its preview credits the post; Save to My recipes makes the shared answer (§4.6)
// the user's recipe at once, marked on the grid. The pauses let a viewer follow the video.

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

test("a post another cook saved: its preview, then Save to My recipes", async ({
  page,
  request,
}) => {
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

  await page.getByRole("button", { name: "Save to My recipes" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Saved to My recipes" })).toBeVisible();
  await page.waitForTimeout(1000);

  // Its copy is the user's at once: opened from the preview, and marked on the shelf.
  await page.getByRole("link", { name: "Open in My recipes" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Tomato pasta (from instagram)" }),
  ).toBeVisible();
  await page.waitForTimeout(1500);
  await page.goto("/explore?sort=newest");
  await expect(card).toContainText("In My recipes");
  await expect(card).toContainText("2 saved");
  await page.waitForTimeout(1500);
});
