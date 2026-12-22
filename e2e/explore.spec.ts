import { randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

// All recipes (design §14.1, D61), and the demo for it (pr-demo skill): a post another cook saved
// is on the grid; its preview credits the post; Pinch it copies it from the shared answer
// (§4.6), so it is ready to review at once, with no second read of the video. The pauses let a
// viewer follow the video.

// Another cook, through the API as the app does: pinches the post and saves its draft. Signs up
// from an address of its own, as fixtures.ts does (the sign-up limit).
async function savedByAnotherCook(request: APIRequestContext, url: string) {
  const signup = await request.post("/api/auth/signup", {
    data: { email: `e2e-${randomUUID()}@example.com`, password: "an e2e password", name: "Dana" },
    headers: { "X-Forwarded-For": "10.250.0.1" },
  });
  expect(signup.status()).toBe(201);
  const created = await request.post("/api/imports", { data: { type: "link", url } });
  expect(created.status()).toBe(202);
  const { id } = (await created.json()) as { id: string };
  // The fake extractor takes about 4 s with the worker's claim.
  let job: { status: string; draft?: object } | undefined;
  await expect
    .poll(
      async () => {
        job = (await (await request.get(`/api/imports/${id}`)).json()) as typeof job;
        return job?.status;
      },
      { timeout: 15_000 },
    )
    .toBe("ready");
  const approved = await request.post(`/api/imports/${id}/approve`, { data: job?.draft });
  expect(approved.status()).toBe(201);
}

test("a post another cook saved: its preview, then Pinch it", async ({
  page,
  playwright,
  baseURL,
}) => {
  // A post of this run's own: the other files' saved posts share the fake extractor's title, so
  // the card is found by its link (its key).
  const id = `e2e-explore-${randomUUID().slice(0, 8)}`;
  const anotherCook = await playwright.request.newContext({ baseURL });
  await savedByAnotherCook(anotherCook, `https://www.instagram.com/reel/${id}/`);
  await anotherCook.dispose();

  await page.goto("/explore?sort=newest");
  const card = page.locator(`a[href="/explore/instagram%3A${id}"]`);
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

  // From the shared answer, so no second read of the post (the worker logs a cache hit).
  await page.getByRole("link", { name: /^Add recipe/ }).click();
  const job = page.getByRole("listitem").filter({ hasText: `instagram.com/p/${id}` });
  await expect(job.getByRole("link", { name: /Ready to review/ })).toBeVisible();
  await page.waitForTimeout(1500);
});
