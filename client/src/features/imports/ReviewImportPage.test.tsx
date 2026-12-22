import type { Import, Recipe, RecipeInput } from "@pinch/shared";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp, renderInHebrew } from "../../test-utils.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const reel = "https://www.instagram.com/p/DOxAbc123/";

const draft: RecipeInput = {
  title: "Tomato pasta",
  ingredients: [{ name: "spaghetti" }],
  steps: ["Boil it."],
  tags: [],
};

const ready: Import = {
  id: "6650a1b2c3d4e5f600000001",
  status: "ready",
  input: { type: "link", url: reel, platform: "instagram" },
  attempts: 1,
  stalled: false,
  draft,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

const saved: Recipe = {
  ...draft,
  id: "6650a1b2c3d4e5f600000002",
  title: "Nonna's tomato pasta",
  source: { type: "instagram", url: reel },
  createdAt: "2026-11-01T10:01:00.000Z",
  updatedAt: "2026-11-01T10:01:00.000Z",
};

// A fake API: this import, the recipe approve makes, DELETE answering 204 (or the status
// given), and an empty /.
function stubApi(job: Import = ready, deleteStatus = 204) {
  const fetch = vi.fn((path: string, init?: RequestInit) => {
    if (init?.method === "DELETE") {
      return Promise.resolve(new Response(null, { status: deleteStatus }));
    }
    if (path.endsWith("/approve")) return Promise.resolve(Response.json(saved, { status: 201 }));
    if (path === `/api/imports/${job.id}`) return Promise.resolve(Response.json(job));
    if (path === `/api/recipes/${saved.id}`) return Promise.resolve(Response.json(saved));
    if (path === "/api/imports") return Promise.resolve(Response.json({ items: [] }));
    return Promise.resolve(Response.json({ items: [], nextCursor: null }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("the draft opens in the form; Save approves it as edited and shows the recipe", async () => {
  const fetch = stubApi();
  renderApp(`/imports/${ready.id}`);

  const title = await screen.findByLabelText("Title");
  expect(title).toHaveValue("Tomato pasta");
  await userEvent.clear(title);
  await userEvent.type(title, "Nonna's tomato pasta");
  await userEvent.click(screen.getByRole("button", { name: "Save to My recipes" }));

  expect(
    await screen.findByRole("heading", { level: 1, name: "Nonna's tomato pasta" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith(`/api/imports/${ready.id}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...draft, title: "Nonna's tomato pasta" }),
  });
});

test("a draft gone while it was open says so on Save, not Try again", async () => {
  const fetch = stubApi();
  // Undone or discarded elsewhere: approve answers 404.
  fetch.mockImplementation((path: string) =>
    Promise.resolve(
      path.endsWith("/approve")
        ? Response.json({ error: { code: "not_found", message: "Not found" } }, { status: 404 })
        : path === "/api/imports"
          ? Response.json({ items: [] })
          : Response.json(ready),
    ),
  );
  renderApp(`/imports/${ready.id}`);

  await screen.findByLabelText("Title");
  await userEvent.click(screen.getByRole("button", { name: "Save to My recipes" }));

  expect(
    await screen.findByRole("heading", { level: 1, name: "No draft to review" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to Add recipe" })).toHaveAttribute("href", "/");
});

// The Layout gives each address a page of its own (its ErrorBoundary's key), so the last Save's
// 404 isn't carried to the next draft.
test("after a gone draft, the next draft's Review opens it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const next: Import = {
    ...ready,
    id: "6650a1b2c3d4e5f600000003",
    draft: { ...draft, title: "Shakshuka" },
  };
  let lists = 0;
  const fetch = stubApi();
  fetch.mockImplementation((path: string) => {
    if (path.endsWith("/approve")) {
      return Promise.resolve(
        Response.json({ error: { code: "not_found", message: "Not found" } }, { status: 404 }),
      );
    }
    if (path === "/api/imports") {
      lists += 1;
      // Cooking, then ready: the queue's toast says so on any page.
      const items = [lists === 1 ? { ...next, status: "processing", draft: undefined } : next];
      return Promise.resolve(Response.json({ items }));
    }
    return Promise.resolve(Response.json(path.endsWith(next.id) ? next : ready));
  });
  renderApp(`/imports/${ready.id}`);

  await screen.findByLabelText("Title");
  await userEvent.click(screen.getByRole("button", { name: "Save to My recipes" }));
  await screen.findByRole("heading", { level: 1, name: "No draft to review" });
  await vi.advanceTimersByTimeAsync(2000);
  const toast = (await screen.findByText("is ready to review", { exact: false })).closest("li");
  if (toast === null) throw new Error("no toast");
  fireEvent.click(within(toast).getByRole("button", { name: "Review" }));

  expect(await screen.findByLabelText("Title")).toHaveValue("Shakshuka");
});

test("the draft sits under Add recipe, says where Pinch read it and links to the post", async () => {
  stubApi();
  renderApp(`/imports/${ready.id}`);

  const breadcrumb = await screen.findByRole("navigation", { name: "Breadcrumb" });
  expect(within(breadcrumb).getByRole("link", { name: "Add recipe" })).toHaveAttribute("href", "/");
  // The title in its own <bdi> (design §16.5).
  const page = within(breadcrumb).getByText("Tomato pasta");
  expect(page.tagName).toBe("BDI");
  expect(page.closest("[aria-current=page]")).toHaveTextContent("Review: Tomato pasta");
  expect(screen.getByText("Pinch read this from Instagram")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Watch the video/ })).toHaveAttribute("href", reel);
});

test("Discard asks first; keeping the draft keeps it", async () => {
  const fetch = stubApi();
  renderApp(`/imports/${ready.id}`);

  await userEvent.click(await screen.findByRole("button", { name: "Discard" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Discard this draft?" });
  await userEvent.click(within(dialog).getByRole("button", { name: "Keep reviewing" }));

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Title")).toHaveValue("Tomato pasta");
  expect(fetch.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
});

test("the question names the draft by its title as it is now", async () => {
  stubApi();
  renderApp(`/imports/${ready.id}`);

  const title = await screen.findByLabelText("Title");
  await userEvent.clear(title);
  await userEvent.type(title, "Nonna's pasta");
  await userEvent.click(screen.getByRole("button", { name: "Discard" }));

  expect(await screen.findByRole("alertdialog")).toHaveTextContent(
    "“Nonna's pasta” won't be saved.",
  );
});

test("Discard doesn't open while the draft is being saved", async () => {
  const fetch = stubApi();
  // Approve never answers: the draft stays "Saving…".
  fetch.mockImplementation((path: string) =>
    path.endsWith("/approve")
      ? new Promise<Response>(() => undefined)
      : Promise.resolve(
          path === "/api/imports" ? Response.json({ items: [] }) : Response.json(ready),
        ),
  );
  renderApp(`/imports/${ready.id}`);

  await screen.findByLabelText("Title");
  await userEvent.click(screen.getByRole("button", { name: "Save to My recipes" }));
  expect(await screen.findByRole("button", { name: "Saving…" })).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Discard" }));

  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(fetch.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
});

test("Discard draft deletes the import and goes back to Add recipe", async () => {
  const fetch = stubApi();
  renderApp(`/imports/${ready.id}`);

  await userEvent.click(await screen.findByRole("button", { name: "Discard" }));
  await userEvent.click(screen.getByRole("button", { name: "Discard draft" }));

  const heading = await screen.findByRole("heading", { level: 1, name: "Add recipe" });
  // Still there once the dialog's own focus handling (a tick later) is done.
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(heading).toHaveFocus();
  expect(fetch).toHaveBeenCalledWith(`/api/imports/${ready.id}`, { method: "DELETE" });
});

test("when Discard fails, a toast says so and the draft stays", async () => {
  stubApi(ready, 500);
  renderApp(`/imports/${ready.id}`);

  await userEvent.click(await screen.findByRole("button", { name: "Discard" }));
  await userEvent.click(screen.getByRole("button", { name: "Discard draft" }));

  expect(await screen.findByText("Couldn't save")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(screen.getByLabelText("Title")).toHaveValue("Tomato pasta");
});

test("a draft from pasted text says so, with no link to a post", async () => {
  stubApi({ ...ready, input: { type: "text", text: "Tomato pasta: spaghetti, tomatoes." } });
  renderApp(`/imports/${ready.id}`);

  expect(await screen.findByText("Pinch read this from the text you pasted")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /opens in a new tab/ })).not.toBeInTheDocument();
});

test("the draft's picture shows, from the import", async () => {
  stubApi({ ...ready, thumbnail: { width: 400, height: 225 } });
  renderApp(`/imports/${ready.id}`);

  // Twice: first on a phone, in the right column from 1024 px (CSS shows one; jsdom has no CSS).
  for (const picture of await within(screen.getByRole("main")).findAllByRole("presentation")) {
    expect(picture).toHaveAttribute("src", `/api/imports/${ready.id}/thumbnail`);
  }
});

test("an import with no draft yet says so", async () => {
  stubApi({ ...ready, status: "processing", draft: undefined });
  renderApp(`/imports/${ready.id}`);

  expect(
    await screen.findByRole("heading", { level: 1, name: "No draft to review" }),
  ).toBeInTheDocument();
});

test("a Review opened while the draft cooks opens it once it's ready, with no toast to say so", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const cooking = { ...ready, status: "processing" as const, draft: undefined };
  // The page's import and the queue's list, cooking until the worker is done.
  let done = false;
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string) => {
      const job = done ? ready : cooking;
      if (path === `/api/imports/${ready.id}`) return Promise.resolve(Response.json(job));
      if (path === "/api/imports") return Promise.resolve(Response.json({ items: [job] }));
      return Promise.resolve(Response.json({ items: [], nextCursor: null }));
    }),
  );
  renderApp(`/imports/${ready.id}`);
  expect(
    await screen.findByRole("heading", { level: 1, name: "No draft to review" }),
  ).toBeInTheDocument();

  done = true;
  await vi.advanceTimersByTimeAsync(2000);

  expect(await screen.findByLabelText("Title")).toHaveValue("Tomato pasta");
  // The queue's poll sees it ready too: its toast would point at this very page (launch audit
  // edges-10).
  await vi.advanceTimersByTimeAsync(2000);
  expect(screen.queryByText(/is ready to review/)).not.toBeInTheDocument();
});

test("an import that doesn't exist has no draft either, and leads back to Add recipe", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
  renderApp(`/imports/${ready.id}`);

  expect(
    await screen.findByRole("heading", { level: 1, name: "No draft to review" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to Add recipe" })).toHaveAttribute("href", "/");
});

test("a draft's things to look at are marked on their fields, and editing a field clears its mark", async () => {
  const marked: Import = {
    ...ready,
    draft: {
      ...draft,
      ingredients: [{ name: "spaghetti" }, { name: "tomatoes" }],
      steps: ["Boil it.", "Toss it."],
      uncertain: [
        { path: "ingredients.1.quantity", reason: "The video says “a can”." },
        { path: "steps.1", reason: "Too fast to follow." },
      ],
    },
  };
  stubApi(marked);
  renderApp(`/imports/${ready.id}`);

  // Each marked box is read with its reason; the count sits under the banner.
  const amounts = await screen.findAllByLabelText("Amount");
  expect(amounts[1]).toHaveAccessibleDescription("To look at: The video says “a can”.");
  expect(amounts[0]).not.toHaveAccessibleDescription();
  expect(screen.getByText(/2 things to look at/)).toBeInTheDocument();

  // Go to the first: focus on the first marked box.
  await userEvent.click(screen.getByRole("button", { name: "Go to the first" }));
  expect(amounts[1]).toHaveFocus();

  // Typing in it clears its mark, and the count.
  await userEvent.type(amounts[1] as HTMLElement, "400");
  expect(amounts[1]).not.toHaveAccessibleDescription();
  expect(screen.getByText(/1 thing to look at/)).toBeInTheDocument();

  // Removing the first step moves the second's mark up with it.
  await userEvent.click(screen.getByRole("button", { name: "Remove step 1" }));
  expect(screen.getByLabelText("Step 1")).toHaveAccessibleDescription(
    "To look at: Too fast to follow.",
  );
});

test("removing a row above a marked one moves its mark up; removing the marked row takes it away", async () => {
  stubApi({
    ...ready,
    draft: {
      ...draft,
      ingredients: [{ name: "spaghetti" }, { name: "tomatoes" }, { name: "garlic" }],
      uncertain: [{ path: "ingredients.2.name", reason: "Hard to hear." }],
    },
  });
  renderApp(`/imports/${ready.id}`);

  await screen.findAllByLabelText("Ingredient");
  await userEvent.click(screen.getByRole("button", { name: "Remove ingredient 1" }));
  const names = screen.getAllByLabelText("Ingredient");
  expect(names[1]).toHaveValue("garlic");
  expect(names[1]).toHaveAccessibleDescription("To look at: Hard to hear.");
  expect(names[0]).not.toHaveAccessibleDescription();

  await userEvent.click(screen.getByRole("button", { name: "Remove ingredient 2" }));
  expect(screen.queryByText("Hard to hear.")).not.toBeInTheDocument();
  expect(screen.queryByText(/to look at/)).not.toBeInTheDocument();
});

test("changing a marked number clears its mark", async () => {
  stubApi({
    ...ready,
    draft: { ...draft, servings: 2, uncertain: [{ path: "servings", reason: "Not said." }] },
  });
  renderApp(`/imports/${ready.id}`);

  const serves = await screen.findByLabelText("Serves");
  expect(serves).toHaveAccessibleDescription("To look at: Not said.");
  await userEvent.type(serves, "4");
  expect(serves).not.toHaveAccessibleDescription();
  expect(screen.queryByText("Not said.")).not.toBeInTheDocument();
});

// In Hebrew (design §16.11): the page's own words are Hebrew; the draft and the model's reasons
// stay in the recipe's language (§16.7), the title in its own <bdi> or isolates (§16.5).
test("in Hebrew, a draft's page, banner and things to look at are in Hebrew", async () => {
  const marked: Import = {
    ...ready,
    draft: {
      ...draft,
      ingredients: [{ name: "spaghetti" }, { name: "tomatoes" }],
      uncertain: [
        { path: "ingredients.1.quantity", reason: "The video says “a can”." },
        { path: "steps.0", reason: "Too fast to follow." },
      ],
    },
  };
  stubApi(marked);
  await renderInHebrew(`/imports/${ready.id}`);

  expect(await screen.findByLabelText("שם המתכון")).toHaveValue("Tomato pasta");
  expect(document.title).toBe("בדיקה: \u2068Tomato pasta\u2069 · Pinch");
  const heading = screen.getByRole("heading", { level: 1, name: "בדיקה: Tomato pasta" });
  expect(within(heading).getByText("Tomato pasta").tagName).toBe("BDI");
  const breadcrumb = screen.getByRole("navigation", { name: "נתיב ניווט" });
  expect(within(breadcrumb).getByRole("link", { name: "להוסיף מתכון" })).toHaveAttribute(
    "href",
    "/",
  );
  const page = within(breadcrumb).getByText("Tomato pasta");
  expect(page.tagName).toBe("BDI");
  expect(page.closest("[aria-current=page]")).toHaveTextContent("בדיקה: Tomato pasta");

  // The banner: the platform's name stays as it is (D46); the link's arrow mirrors (§16.4).
  expect(screen.getByText("Pinch קרא את זה מ\u2011Instagram")).toBeInTheDocument();
  expect(screen.getByText("כדאי לבדוק ואז לשמור.")).toBeInTheDocument();
  const watch = screen.getByRole("link", { name: /^לצפות בסרטון.*נפתח בכרטיסייה חדשה/ });
  expect(watch).toHaveAttribute("href", reel);
  expect(watch.querySelector("svg")).toHaveClass("rtl:-scale-x-100");

  expect(screen.getByText(/2 דברים לבדוק, מסומנים למטה/)).toBeInTheDocument();
  const amounts = screen.getAllByLabelText("כמות");
  expect(amounts[1]).toHaveAccessibleDescription("לבדוק: The video says “a can”.");
  await userEvent.click(screen.getByRole("button", { name: "לעבור לראשון" }));
  expect(amounts[1]).toHaveFocus();
  await userEvent.type(amounts[1] as HTMLElement, "400");
  expect(screen.getByText(/דבר אחד לבדוק, מסומן למטה/)).toBeInTheDocument();

  expect(screen.getByRole("button", { name: "לשמור במתכונים שלי" })).toBeInTheDocument();
});

test("in Hebrew, a draft from photos says so", async () => {
  stubApi({ ...ready, input: { type: "images", count: 2 } });
  await renderInHebrew(`/imports/${ready.id}`);

  expect(await screen.findByText("Pinch קרא את זה מהתמונות")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /לצפות בסרטון/ })).not.toBeInTheDocument();
});

test("in Hebrew, Discard asks first, the draft's title in its <bdi>", async () => {
  stubApi();
  await renderInHebrew(`/imports/${ready.id}`);

  await userEvent.click(await screen.findByRole("button", { name: "למחוק" }));

  const dialog = await screen.findByRole("alertdialog", { name: "למחוק את הטיוטה?" });
  // An English title in a Hebrew sentence keeps its own direction (design §16.5).
  expect(dialog).toHaveAccessibleDescription('המתכון "Tomato pasta" לא יישמר.');
  expect(within(dialog).getByText("Tomato pasta").tagName).toBe("BDI");
  expect(within(dialog).getByRole("button", { name: "למחוק את הטיוטה" })).toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole("button", { name: "להמשיך לבדוק" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("in Hebrew, Discard with no title asks without one", async () => {
  stubApi();
  await renderInHebrew(`/imports/${ready.id}`);

  await userEvent.clear(await screen.findByLabelText("שם המתכון"));
  await userEvent.click(screen.getByRole("button", { name: "למחוק" }));

  expect(await screen.findByRole("alertdialog")).toHaveAccessibleDescription("הטיוטה לא תישמר.");
});

test("in Hebrew, an import with no draft yet says so", async () => {
  stubApi({ ...ready, status: "processing", draft: undefined });
  await renderInHebrew(`/imports/${ready.id}`);

  expect(
    await screen.findByRole("heading", { level: 1, name: "אין טיוטה לבדיקה" }),
  ).toBeInTheDocument();
  expect(document.title).toBe("אין טיוטה לבדיקה · Pinch");
  expect(screen.getByRole("link", { name: "לחזור להוספת מתכון" })).toHaveAttribute("href", "/");
});
