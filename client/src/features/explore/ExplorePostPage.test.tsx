import type { ExplorePost, Recipe } from "@pinch/shared";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp, toastTitled } from "../../test-utils.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const shakshuka: ExplorePost = {
  key: "instagram:ABC",
  platform: "instagram",
  title: "Shakshuka",
  ingredients: [{ name: "eggs", quantity: "4" }, { name: "tomatoes" }],
  steps: ["Cook the tomatoes.", "Crack in the eggs."],
  tags: [],
  servings: 2,
  language: "en",
  saves: 3,
};

// The user's copy, as Save answers it.
const saved: Recipe = {
  ...shakshuka,
  id: "6650a1b2c3d4e5f600000009",
  source: { type: "instagram", url: "https://www.instagram.com/p/ABC/" },
  createdAt: "2026-12-21T10:00:00.000Z",
  updatedAt: "2026-12-21T10:00:00.000Z",
};

// The preview's GET, what Save's POST answers, and the header's queue and count.
function stubApi(
  post: () => Response = () => Response.json(saved, { status: 201 }),
  preview: ExplorePost = shakshuka,
) {
  // Once saved, the preview names the copy, as the API's does.
  let mine = preview.myRecipeId;
  const fetch = vi.fn((path: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const answer = post();
      if (answer.ok) mine = saved.id;
      return Promise.resolve(answer);
    }
    if (path === "/api/explore/instagram%3AABC") {
      return Promise.resolve(Response.json({ ...preview, myRecipeId: mine }));
    }
    if (path === "/api/imports") return Promise.resolve(Response.json({ items: [] }));
    if (path === "/api/recipes/count") return Promise.resolve(Response.json({ count: 0 }));
    return Promise.resolve(Response.json({ error: { code: "x", message: "x" } }, { status: 404 }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("a post's preview shows what Pinch read from it, read only", async () => {
  stubApi();
  renderApp("/explore/instagram%3AABC");

  expect(await screen.findByRole("heading", { level: 1, name: "Shakshuka" })).toBeInTheDocument();
  expect(screen.getByRole("list", { name: "Ingredients" })).toHaveTextContent("4 eggs");
  expect(screen.getByRole("list", { name: "Steps" })).toHaveTextContent("Crack in the eggs.");
  expect(screen.getByText(/Serves 2 · 3 saved/)).toBeInTheDocument();
});

test("a post's preview is titled by the post", async () => {
  stubApi();
  renderApp("/explore/instagram%3AABC");

  await screen.findByRole("heading", { level: 1, name: "Shakshuka" });
  expect(document.title).toBe("\u2068Shakshuka\u2069 · Pinch");
});

test("a post's preview credits the post, a click away", async () => {
  stubApi();
  renderApp("/explore/instagram%3AABC");

  expect(await screen.findByRole("link", { name: /Instagram/ })).toHaveAttribute(
    "href",
    "https://www.instagram.com/p/ABC/",
  );
});

test("a post's preview's crumb leads back to All recipes", async () => {
  stubApi();
  renderApp("/explore/instagram%3AABC");

  const crumbs = await screen.findByRole("navigation", { name: "Breadcrumb" });
  expect(within(crumbs).getByRole("link", { name: "All recipes" })).toHaveAttribute(
    "href",
    "/explore",
  );
});

test("on a post's preview, All recipes' tab stays selected", async () => {
  stubApi();
  renderApp("/explore/instagram%3AABC");

  await screen.findByRole("heading", { level: 1, name: "Shakshuka" });
  const tab = screen
    .getAllByRole("link", { name: "All recipes" })
    .find((link) => link.closest("header"));
  expect(tab).toHaveAttribute("aria-current", "page");
});

test("Save to My recipes makes it the user's at once, and says so", async () => {
  const fetch = stubApi();
  renderApp("/explore/instagram%3AABC");

  await userEvent.click(await screen.findByRole("button", { name: "Save to My recipes" }));

  expect(fetch).toHaveBeenCalledWith("/api/explore/instagram%3AABC/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: undefined,
  });
  expect(await screen.findByText(toastTitled("Saved to My recipes"))).toBeInTheDocument();
});

test("once saved, the link to the user's recipe takes the button's place, and the focus", async () => {
  stubApi();
  renderApp("/explore/instagram%3AABC");

  await userEvent.click(await screen.findByRole("button", { name: "Save to My recipes" }));

  const open = await screen.findByRole("link", { name: "Open in My recipes" });
  expect(open).toHaveAttribute("href", `/recipes/${saved.id}`);
  expect(open).toHaveFocus();
});

test("a post the user has already opens their recipe, with no Save", async () => {
  stubApi(undefined, { ...shakshuka, myRecipeId: saved.id });
  renderApp("/explore/instagram%3AABC");

  expect(await screen.findByRole("link", { name: "Open in My recipes" })).toHaveAttribute(
    "href",
    `/recipes/${saved.id}`,
  );
  expect(screen.queryByRole("button", { name: "Save to My recipes" })).not.toBeInTheDocument();
});

test("Save of a post already in My recipes points to it, not an error", async () => {
  stubApi(() =>
    Response.json(
      {
        error: { code: "link_pinched_before", message: "You've pinched this link before." },
        existing: { kind: "recipe", id: saved.id, title: "Shakshuka" },
      },
      { status: 409 },
    ),
  );
  renderApp("/explore/instagram%3AABC");

  await userEvent.click(await screen.findByRole("button", { name: "Save to My recipes" }));

  expect(await screen.findByText(toastTitled("Already in My recipes"))).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("Save of a post still in the user's queue says it's being pinched, not an error", async () => {
  stubApi(() =>
    Response.json(
      {
        error: { code: "link_pinched_before", message: "You've pinched this link before." },
        existing: { kind: "import", id: "6650a1b2c3d4e5f600000001", status: "pending" },
      },
      { status: 409 },
    ),
  );
  renderApp("/explore/instagram%3AABC");

  await userEvent.click(await screen.findByRole("button", { name: "Save to My recipes" }));

  expect(await screen.findByText(toastTitled("Already pinching it"))).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("Save that doesn't go says so under the button", async () => {
  stubApi(() => new Response(null, { status: 500 }));
  renderApp("/explore/instagram%3AABC");

  await userEvent.click(await screen.findByRole("button", { name: "Save to My recipes" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("It couldn't be saved. Try again.");
});

test("a post nobody has any more says so", async () => {
  stubApi();
  renderApp("/explore/instagram%3AGONE");

  expect(
    await screen.findByRole("heading", { level: 1, name: "This recipe isn't shared any more" }),
  ).toBeInTheDocument();
});

test("a post nobody has any more leads back to All recipes", async () => {
  stubApi();
  renderApp("/explore/instagram%3AGONE");

  expect(await screen.findByRole("link", { name: "Back to All recipes" })).toHaveAttribute(
    "href",
    "/explore",
  );
});

test("a preview that fails to load for another reason offers Try again", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string) =>
      Promise.resolve(
        path.startsWith("/api/explore/")
          ? Response.json({ error: { code: "x", message: "x" } }, { status: 500 })
          : Response.json({ items: [] }),
      ),
    ),
  );
  renderApp("/explore/instagram%3AABC");

  expect(
    await screen.findByRole("heading", { level: 1, name: "We couldn't load this recipe" }),
  ).toBeInTheDocument();
});
