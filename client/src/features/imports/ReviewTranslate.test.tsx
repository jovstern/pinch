import type { Import, RecipeDraft } from "@pinch/shared";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp, renderInHebrew } from "../../test-utils.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const hebrew: RecipeDraft = {
  title: "פסטה ברוטב עגבניות",
  ingredients: [{ name: "ספגטי", quantity: "200", unit: "גרם" }],
  steps: ["מבשלים."],
  tags: [],
  language: "he",
};
const english: RecipeDraft = {
  title: "Tomato pasta",
  ingredients: [{ name: "spaghetti", quantity: "7", unit: "oz" }],
  steps: ["Boil it."],
  tags: [],
  language: "en",
};

function importOf(draft: RecipeDraft, translatedFrom?: string): Import {
  return {
    id: "6650a1b2c3d4e5f600000001",
    status: "ready",
    input: { type: "link", url: "https://www.youtube.com/shorts/abc", platform: "youtube" },
    attempts: 1,
    stalled: false,
    draft,
    ...(translatedFrom && { translatedFrom }),
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
  };
}

// A fake API: the import, and what POST translate answers for each language asked.
function stubApi(job: Import, answers: Record<string, () => Response> = {}) {
  const fetch = vi.fn((path: string, init?: RequestInit) => {
    if (path.endsWith("/translate")) {
      const { to } = JSON.parse(init?.body as string) as { to: string };
      return Promise.resolve(answers[to]?.() ?? new Response(null, { status: 500 }));
    }
    if (path === `/api/imports/${job.id}`) return Promise.resolve(Response.json(job));
    return Promise.resolve(Response.json({ items: [], nextCursor: null }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("a draft in another language is offered in the page's, and the original is a click away", async () => {
  const fetch = stubApi(importOf(hebrew), {
    en: () => Response.json(importOf(english, "he")),
    he: () => Response.json(importOf(hebrew)),
  });
  renderApp(`/imports/${importOf(hebrew).id}`);

  expect(await screen.findByText(/This recipe is in Hebrew\./)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Translate to English" }));

  // The form is filled again, from the translation.
  expect(await screen.findByDisplayValue("Tomato pasta")).toBeInTheDocument();
  expect(screen.getByDisplayValue("oz")).toBeInTheDocument();
  expect(screen.getByText(/Translated from Hebrew, its units converted\./)).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith(
    "/api/imports/6650a1b2c3d4e5f600000001/translate",
    expect.objectContaining({ method: "POST", body: JSON.stringify({ to: "en" }) }),
  );

  await userEvent.click(screen.getByRole("button", { name: "Show the original" }));

  expect(await screen.findByDisplayValue("פסטה ברוטב עגבניות")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Translate to English" })).toBeInTheDocument();
});

test("a draft in the page's language isn't offered one", async () => {
  stubApi(importOf(english));
  renderApp(`/imports/${importOf(english).id}`);
  await screen.findByDisplayValue("Tomato pasta");
  expect(screen.queryByRole("button", { name: /Translate/ })).not.toBeInTheDocument();
});

test("a draft whose language isn't known isn't offered one", async () => {
  stubApi(importOf({ ...hebrew, language: undefined }));
  renderApp(`/imports/${importOf(hebrew).id}`);
  await screen.findByDisplayValue("פסטה ברוטב עגבניות");
  expect(screen.queryByRole("button", { name: /Translate/ })).not.toBeInTheDocument();
});

test("after a translation the focus is on the way back, which says what happened", async () => {
  stubApi(importOf(hebrew), { en: () => Response.json(importOf(english, "he")) });
  renderApp(`/imports/${importOf(hebrew).id}`);
  await userEvent.click(await screen.findByRole("button", { name: "Translate to English" }));

  const back = await screen.findByRole("button", { name: "Show the original" });
  expect(back).toHaveFocus();
  expect(back).toHaveAccessibleDescription("Translated from Hebrew, its units converted.");
});

test("with changes in the form, Translate asks first, and the second press replaces them", async () => {
  const fetch = stubApi(importOf(hebrew), { en: () => Response.json(importOf(english, "he")) });
  renderApp(`/imports/${importOf(hebrew).id}`);
  await userEvent.type(await screen.findByDisplayValue("פסטה ברוטב עגבניות"), "!");

  await userEvent.click(screen.getByRole("button", { name: "Translate to English" }));
  const replace = screen.getByRole("button", { name: "Replace them" });
  expect(replace).toHaveAccessibleDescription("This replaces the changes you made.");
  expect(fetch).not.toHaveBeenCalledWith(expect.stringMatching(/translate$/), expect.anything());

  await userEvent.click(replace);
  expect(await screen.findByDisplayValue("Tomato pasta")).toBeInTheDocument();
});

test("a failed translation says so, and past the limit, that it can't be translated again", async () => {
  let status = 500;
  stubApi(importOf(hebrew), {
    en: () => Response.json({ error: { code: "x", message: "x" } }, { status }),
  });
  renderApp(`/imports/${importOf(hebrew).id}`);
  const button = await screen.findByRole("button", { name: "Translate to English" });

  await userEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't translate it. Try again.");
  // The form keeps what was there.
  expect(screen.getByDisplayValue("פסטה ברוטב עגבניות")).toBeInTheDocument();

  status = 429;
  await userEvent.click(button);
  expect(await screen.findByText("This recipe can't be translated again.")).toBeInTheDocument();
});

test("in Hebrew, an English draft is offered in Hebrew", async () => {
  stubApi(importOf(english), { he: () => Response.json(importOf(hebrew, "en")) });
  await renderInHebrew(`/imports/${importOf(english).id}`);

  expect(await screen.findByText(/המתכון כתוב באנגלית\./)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "לתרגם לעברית" }));

  expect(await screen.findByDisplayValue("פסטה ברוטב עגבניות")).toBeInTheDocument();
  expect(screen.getByText(/תורגם מאנגלית, והמידות הומרו\./)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "להציג את המקור" })).toBeInTheDocument();
});
