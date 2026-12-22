import type { ExploreItem } from "@pinch/shared";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp, renderInHebrew, stubFetch } from "../../test-utils.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const shakshuka: ExploreItem = {
  key: "instagram:ABC",
  platform: "instagram",
  title: "Shakshuka",
  emoji: "🍳",
  thumbnail: { width: 400, height: 500 },
  prepMinutes: 5,
  cookMinutes: 15,
  ingredientCount: 6,
  language: "en",
  saves: 3,
};

function page(items: ExploreItem[], nextCursor: string | null = null) {
  return Promise.resolve(Response.json({ items, nextCursor }));
}

test("a card shows its picture, time, ingredients and how many saved it", async () => {
  stubFetch(vi.fn(() => page([shakshuka])));
  renderApp("/explore");

  const card = await screen.findByRole("link", { name: /Shakshuka/ });

  expect(card).toHaveTextContent("20 min · 6 ingredients · 3 saved");
  expect(within(card).getByRole("presentation")).toHaveAttribute(
    "src",
    "/api/explore/instagram%3AABC/thumbnail",
  );
});

test("a card of a post the user has a copy of says so", async () => {
  stubFetch(vi.fn(() => page([{ ...shakshuka, myRecipeId: "6650a1b2c3d4e5f600000009" }])));
  renderApp("/explore");

  expect(await screen.findByRole("link", { name: /Shakshuka/ })).toHaveTextContent("In My recipes");
});

test("the mark on a post the user has says what it means when pointed at", async () => {
  stubFetch(vi.fn(() => page([{ ...shakshuka, myRecipeId: "6650a1b2c3d4e5f600000009" }])));
  renderApp("/explore");

  expect(await screen.findByTitle("In My recipes")).toBeInTheDocument();
});

test("a card opens its post's preview", async () => {
  stubFetch(vi.fn(() => page([shakshuka])));
  renderApp("/explore");

  expect(await screen.findByRole("link", { name: /Shakshuka/ })).toHaveAttribute(
    "href",
    "/explore/instagram%3AABC",
  );
});

// The preview is drawn once it has loaded: its title takes the focus then.
test("a post opened from its card takes the focus on its title", async () => {
  const preview = {
    key: shakshuka.key,
    platform: "instagram",
    title: "Shakshuka",
    ingredients: [{ name: "eggs" }],
    steps: ["Crack in the eggs."],
    tags: [],
    language: "en",
    saves: 3,
  };
  stubFetch(
    vi.fn((path: string) =>
      path === "/api/explore/instagram%3AABC"
        ? Promise.resolve(Response.json(preview))
        : page([shakshuka]),
    ),
  );
  renderApp("/explore");

  await userEvent.click(await screen.findByRole("link", { name: /Shakshuka/ }));

  expect(await screen.findByRole("heading", { level: 1, name: "Shakshuka" })).toHaveFocus();
});

test("the page asks for Popular in its own language first", async () => {
  const fetch = vi.fn(() => page([shakshuka]));
  stubFetch(fetch);
  renderApp("/explore");

  expect(await screen.findByRole("radio", { name: "Popular" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
  expect(fetch).toHaveBeenCalledWith("/api/explore?sort=popular&lang=en");
});

test("Newest and All languages ask for them", async () => {
  const fetch = vi.fn(() => page([shakshuka]));
  stubFetch(fetch);
  renderApp("/explore");
  await screen.findByText("Shakshuka");

  await userEvent.click(screen.getByRole("radio", { name: "Newest" }));
  await userEvent.click(screen.getByRole("radio", { name: "All languages" }));

  expect(fetch).toHaveBeenLastCalledWith("/api/explore?sort=newest&lang=all");
});

test("the address keeps the choices, so a reload or a shared link has them", async () => {
  const fetch = vi.fn(() => page([shakshuka]));
  stubFetch(fetch);
  renderApp("/explore?sort=newest&lang=all");

  expect(await screen.findByRole("radio", { name: "Newest" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "All languages" })).toBeChecked();
  expect(fetch).toHaveBeenCalledWith("/api/explore?sort=newest&lang=all");
});

test("a post a later page brings again is shown once", async () => {
  const falafel = { ...shakshuka, key: "youtube:F", title: "Falafel" };
  const fetch = vi.fn((path: string) =>
    path.includes("cursor=60") ? page([shakshuka, falafel]) : page([shakshuka], "60"),
  );
  stubFetch(fetch);
  renderApp("/explore");

  await userEvent.click(await screen.findByRole("button", { name: "Show more" }));

  expect(await screen.findByText("Falafel")).toBeInTheDocument();
  expect(screen.getAllByRole("heading", { level: 2, name: "Shakshuka" })).toHaveLength(1);
});

test("Show more focuses the first new card, so the keyboard carries on from there", async () => {
  const falafel = { ...shakshuka, key: "youtube:F", title: "Falafel" };
  const fetch = vi.fn((path: string) =>
    path.includes("cursor=60") ? page([falafel]) : page([shakshuka], "60"),
  );
  stubFetch(fetch);
  renderApp("/explore");

  await userEvent.click(await screen.findByRole("button", { name: "Show more" }));

  expect(await screen.findByRole("link", { name: /Falafel/ })).toHaveFocus();
});

test("none in the page's language offers all of them", async () => {
  const fetch = vi.fn((path: string) => page(path.includes("lang=all") ? [shakshuka] : []));
  stubFetch(fetch);
  renderApp("/explore");

  await userEvent.click(await screen.findByRole("button", { name: "Show all languages" }));

  expect(await screen.findByText("Shakshuka")).toBeInTheDocument();
});

test("Show all languages leaves focus on the page's heading, not lost", async () => {
  const fetch = vi.fn((path: string) => page(path.includes("lang=all") ? [shakshuka] : []));
  stubFetch(fetch);
  renderApp("/explore");

  await userEvent.click(await screen.findByRole("button", { name: "Show all languages" }));

  expect(screen.getByRole("heading", { level: 1, name: "All recipes" })).toHaveFocus();
});

test("none at all offers to pinch one", async () => {
  stubFetch(vi.fn(() => page([])));
  renderApp("/explore?lang=all");

  expect(
    await screen.findByRole("heading", { level: 2, name: "No recipes here yet" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Pinch a recipe" })).toHaveAttribute("href", "/");
});

test("a list that didn't load says so, with Try again", async () => {
  stubFetch(vi.fn(() => Promise.resolve(new Response(null, { status: 500 }))));
  renderApp("/explore");

  expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load All recipes");
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
});

test("in Hebrew, the page asks for Hebrew recipes first", async () => {
  const fetch = vi.fn(() => page([{ ...shakshuka, title: "שקשוקה", language: "he" }]));
  stubFetch(fetch);
  await renderInHebrew("/explore");

  expect(await screen.findByRole("radio", { name: "עברית" })).toBeChecked();
  expect(fetch).toHaveBeenCalledWith("/api/explore?sort=popular&lang=he");
});

test("in Hebrew, a card says how many saved it", async () => {
  stubFetch(vi.fn(() => page([{ ...shakshuka, title: "שקשוקה", language: "he", saves: 2 }])));
  await renderInHebrew("/explore");

  expect(await screen.findByText(/שמרו: 2/)).toBeInTheDocument();
});
