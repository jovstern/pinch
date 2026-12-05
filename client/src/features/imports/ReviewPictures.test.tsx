import type { Import, Recipe } from "@pinch/shared";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp, renderInHebrew } from "../../test-utils.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const draft = {
  title: "Tomato pasta",
  ingredients: [{ name: "spaghetti" }],
  steps: ["Boil it."],
  tags: [],
};
const cover = { width: 400, height: 500 };
const frames = [
  { width: 400, height: 300 },
  { width: 400, height: 225 },
];

function importOf(fields: Partial<Import>): Import {
  return {
    id: "6650a1b2c3d4e5f600000001",
    status: "ready",
    input: { type: "link", url: "https://www.youtube.com/shorts/abc", platform: "youtube" },
    attempts: 1,
    stalled: false,
    draft,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
    ...fields,
  };
}

const saved: Recipe = {
  ...draft,
  id: "6650a1b2c3d4e5f600000002",
  source: { type: "youtube", url: "https://www.youtube.com/shorts/abc" },
  createdAt: "2026-11-01T10:01:00.000Z",
  updatedAt: "2026-11-01T10:01:00.000Z",
};

function stubApi(job: Import) {
  const fetch = vi.fn((path: string) => {
    if (path.endsWith("/approve")) return Promise.resolve(Response.json(saved, { status: 201 }));
    if (path === `/api/imports/${job.id}`) return Promise.resolve(Response.json(job));
    if (path === `/api/recipes/${saved.id}`) return Promise.resolve(Response.json(saved));
    if (path === "/api/imports") return Promise.resolve(Response.json({ items: [] }));
    return Promise.resolve(Response.json({ items: [], nextCursor: null }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// The picture shown above the row: the draft's images that aren't the row's buttons (the first
// of the two the form draws, phone and desktop).
function shownPicture() {
  return document.querySelector("img[src^='/api/imports/']:not(button img)")?.getAttribute("src");
}

test("the cover is the picture until another is pressed; Save sends the one chosen", async () => {
  const fetch = stubApi(importOf({ thumbnail: cover, pictures: frames }));
  renderApp(`/imports/${importOf({}).id}`);

  const [group] = await screen.findAllByRole("group", { name: "Other pictures" });
  const row = within(group as HTMLElement);
  expect(row.getByRole("button", { name: "The post's picture" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(shownPicture()).toBe(`/api/imports/${importOf({}).id}/thumbnail`);

  // The third in the row: the second frame.
  await userEvent.click(row.getByRole("button", { name: "Picture 3" }));

  expect(row.getByRole("button", { name: "Picture 3" })).toHaveAttribute("aria-pressed", "true");
  expect(row.getByRole("button", { name: "The post's picture" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(shownPicture()).toBe(`/api/imports/${importOf({}).id}/pictures/1`);
  await userEvent.click(screen.getByRole("button", { name: "Save to My recipes" }));
  expect(fetch).toHaveBeenCalledWith(
    `/api/imports/${importOf({}).id}/approve`,
    expect.objectContaining({ body: JSON.stringify({ ...draft, picture: 1 }) }),
  );
});

test("a draft with no other pictures has no row", async () => {
  stubApi(importOf({ thumbnail: cover }));
  renderApp(`/imports/${importOf({}).id}`);

  await screen.findByDisplayValue("Tomato pasta");
  expect(screen.queryByRole("group", { name: "Other pictures" })).not.toBeInTheDocument();
});

test("without a cover, none is chosen, and pressing the chosen one again takes it off", async () => {
  stubApi(importOf({ pictures: frames }));
  renderApp(`/imports/${importOf({}).id}`);

  const [group] = await screen.findAllByRole("group", { name: "Other pictures" });
  const row = within(group as HTMLElement);
  expect(row.getAllByRole("button")).toHaveLength(2);
  expect(shownPicture()).toBeUndefined();
  await userEvent.click(row.getByRole("button", { name: "Picture 1" }));
  expect(shownPicture()).toBe(`/api/imports/${importOf({}).id}/pictures/0`);
  await userEvent.click(row.getByRole("button", { name: "Picture 1" }));
  expect(row.getByRole("button", { name: "Picture 1" })).toHaveAttribute("aria-pressed", "false");
  expect(shownPicture()).toBeUndefined();
});

test("in Hebrew, the row and its pictures are named in Hebrew", async () => {
  stubApi(importOf({ thumbnail: cover, pictures: frames }));
  await renderInHebrew(`/imports/${importOf({}).id}`);

  const [group] = await screen.findAllByRole("group", { name: "תמונות נוספות" });
  const row = within(group as HTMLElement);
  expect(row.getByRole("button", { name: "התמונה של הפוסט" })).toBeInTheDocument();
  expect(row.getByRole("button", { name: "תמונה 3" })).toBeInTheDocument();
});

test("a translation keeps the picture chosen", async () => {
  const english = importOf({
    thumbnail: cover,
    pictures: frames,
    draft: { ...draft, language: "en" },
  });
  const hebrew = importOf({
    thumbnail: cover,
    pictures: frames,
    draft: { ...draft, title: "פסטה", language: "he" },
    translatedFrom: "en",
  });
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string) => {
      if (path.endsWith("/translate")) return Promise.resolve(Response.json(hebrew));
      if (path === `/api/imports/${english.id}`) return Promise.resolve(Response.json(english));
      return Promise.resolve(Response.json({ items: [], nextCursor: null }));
    }),
  );
  await renderInHebrew(`/imports/${english.id}`);
  const [group] = await screen.findAllByRole("group", { name: "תמונות נוספות" });
  await userEvent.click(within(group as HTMLElement).getByRole("button", { name: "תמונה 2" }));

  await userEvent.click(screen.getByRole("button", { name: "לתרגם לעברית" }));

  expect(await screen.findByDisplayValue("פסטה")).toBeInTheDocument();
  expect(shownPicture()).toBe(`/api/imports/${english.id}/pictures/0`);
});
