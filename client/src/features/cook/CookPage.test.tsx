import type { Recipe } from "@pinch/shared";
import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp, renderInHebrew, stubFetch } from "../../test-utils.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.documentElement.removeAttribute("dir");
});

const omelette: Recipe = {
  id: "6650a1b2c3d4e5f600000001",
  title: "Omelette",
  ingredients: [
    { name: "eggs", quantity: "2" },
    { name: "butter", quantity: "1", unit: "tbsp" },
  ],
  steps: ["Beat the eggs.", "Cook them in butter."],
  tags: [],
  source: { type: "manual" },
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

function stubApi(recipe = omelette) {
  stubFetch(() => Promise.resolve(Response.json(recipe)));
}

// A browser with the Wake Lock API, granting the lock: the lock (an event target, as a real one
// is) and how it was asked for.
function stubWakeLock() {
  const lock = Object.assign(new EventTarget(), { release: vi.fn(() => Promise.resolve()) });
  const request = vi.fn(() => Promise.resolve(lock));
  // jsdom has no wakeLock: an object that inherits everything from jsdom's navigator, plus one.
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { wakeLock: { request } }));
  return { request, lock };
}

test("Cook on a recipe opens cook mode at its first step", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}`);

  await userEvent.click(await screen.findByRole("link", { name: "Cook" }));

  expect(await screen.findByText("Step 1 of 2")).toBeInTheDocument();
  expect(screen.getByText("Beat the eggs.")).toBeInTheDocument();
});

test("Next and Back go through the steps; Done on the last goes back to the recipe", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);

  expect(await screen.findByRole("button", { name: "Back" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByRole("status")).toHaveTextContent("Step 2 of 2: Cook them in butter.");

  await userEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("status")).toHaveTextContent("Step 1 of 2: Beat the eggs.");

  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await userEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Omelette" })).toBeInTheDocument();
});

test("shows every step as a card, and a dot per step that jumps to it", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);

  const steps = await screen.findByRole("list", { name: "Steps" });
  expect(within(steps).getByRole("listitem", { name: "Step 2 of 2" })).toHaveTextContent(
    "Cook them in butter.",
  );
  await userEvent.click(screen.getByRole("button", { name: "Step 2" }));

  expect(screen.getByText("Step 2 of 2")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Step 2" })).toHaveAttribute("aria-current", "step");
  expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
});

test("a tap on the next card, peeking at the side, brings it in", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);

  await userEvent.click(await screen.findByRole("listitem", { name: "Step 2 of 2" }));

  expect(screen.getByText("Step 2 of 2")).toBeInTheDocument();
});

test("Tab past a card's last checkbox, into the next card, brings it in", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);
  const first = await screen.findByRole("listitem", { name: "Step 1 of 2" });
  within(first).getByRole("checkbox", { name: "2 eggs" }).focus();

  await userEvent.tab();

  const second = screen.getByRole("listitem", { name: "Step 2 of 2" });
  expect(within(second).getByRole("checkbox", { name: "1 tbsp butter" })).toHaveFocus();
  expect(screen.getByText("Step 2 of 2")).toBeInTheDocument();
});

test("the focus coming back with the window, on an earlier card's checkbox, keeps the step", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);
  const first = await screen.findByRole("listitem", { name: "Step 1 of 2" });
  const eggs = within(first).getByRole("checkbox", { name: "2 eggs" });
  await userEvent.click(eggs);
  await userEvent.click(screen.getByRole("button", { name: "Next" }));

  // The browser gives the focus back to the last focused control, with nothing it came from.
  fireEvent.focus(eggs);

  expect(screen.getByText("Step 2 of 2")).toBeInTheDocument();
});

test("no dots past 7 steps: the counter and the bar say where you are", async () => {
  stubApi({ ...omelette, steps: ["1", "2", "3", "4", "5", "6", "7", "8"] });
  renderApp(`/recipes/${omelette.id}/cook`);

  await screen.findByText("Step 1 of 8");
  expect(screen.queryByRole("button", { name: "Step 1" })).not.toBeInTheDocument();
});

test("the arrow keys go through the steps, but not from a checkbox", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);
  await screen.findByText("Step 1 of 2");

  await userEvent.keyboard("{ArrowRight}");
  expect(screen.getByText("Step 2 of 2")).toBeInTheDocument();
  await userEvent.keyboard("{ArrowLeft}");
  expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();

  screen.getAllByRole("checkbox", { name: "2 eggs" })[0]?.focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
});

// Right to left (Hebrew, design §16.4), the row runs the other way, and so do the keys.
test("right to left, ← goes forward and → goes back", async () => {
  document.documentElement.dir = "rtl";
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);
  await screen.findByText("Step 1 of 2");

  await userEvent.keyboard("{ArrowLeft}");
  expect(screen.getByText("Step 2 of 2")).toBeInTheDocument();
  await userEvent.keyboard("{ArrowRight}");
  expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
});

test("once a swipe comes to rest on a card, that's the step", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);
  await user.click(await screen.findByRole("button", { name: "Next" }));

  // jsdom lays nothing out: every card starts at 0, where the row is, so it rests on the first
  // (nearestStep.test.ts has the measuring).
  fireEvent.scroll(screen.getByRole("list", { name: "Steps" }));
  expect(screen.getByText("Step 2 of 2")).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(100);
  });

  expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
});

test("the breadcrumbs lead back to the recipe; there's no Exit", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);

  const breadcrumb = await screen.findByRole("navigation", { name: "Breadcrumb" });
  expect(within(breadcrumb).getByRole("link", { name: "Omelette" })).toHaveAttribute(
    "href",
    `/recipes/${omelette.id}`,
  );
  expect(screen.queryByRole("link", { name: "Exit" })).not.toBeInTheDocument();
  expect(screen.getByText("Written by you", { exact: false })).toBeInTheDocument();
});

test("keeps the screen on and says so; lets go when the cook leaves", async () => {
  stubApi();
  const { request, lock } = stubWakeLock();
  renderApp(`/recipes/${omelette.id}/cook`);

  expect(await screen.findByText("The screen stays on.", { exact: false })).toBeInTheDocument();
  expect(request).toHaveBeenCalledWith("screen");

  await userEvent.click(screen.getByRole("link", { name: "Omelette" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Omelette" })).toBeInTheDocument();
  expect(lock.release).toHaveBeenCalled();
});

test("says so when the browser lets go of the lock", async () => {
  stubApi();
  const { lock } = stubWakeLock();
  renderApp(`/recipes/${omelette.id}/cook`);
  await screen.findByText("The screen stays on.", { exact: false });

  lock.dispatchEvent(new Event("release"));

  expect(
    await screen.findByText("This browser may let the screen lock.", { exact: false }),
  ).toBeInTheDocument();
});

test("says the screen may lock where the browser can't keep it on", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);

  expect(
    await screen.findByText("This browser may let the screen lock.", { exact: false }),
  ).toBeInTheDocument();
});

test("shows the step's ingredients, ticked off in both lists at once", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);

  const first = await screen.findByRole("listitem", { name: "Step 1 of 2" });
  const forStep = within(first).getByRole("list", { name: "For this step" });
  expect(
    within(forStep)
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(["2 eggs"]);
  await userEvent.click(within(forStep).getByRole("checkbox", { name: "2 eggs" }));

  const all = screen.getByRole("list", { name: "All ingredients (2)" });
  expect(within(all).getByRole("checkbox", { name: "2 eggs" })).toBeChecked();
  expect(within(all).getByRole("checkbox", { name: "1 tbsp butter" })).not.toBeChecked();
  await userEvent.click(within(all).getByRole("checkbox", { name: "2 eggs" }));
  expect(within(forStep).getByRole("checkbox", { name: "2 eggs" })).not.toBeChecked();

  const second = screen.getByRole("listitem", { name: "Step 2 of 2" });
  expect(
    within(within(second).getByRole("list", { name: "For this step" })).getByRole("checkbox", {
      name: "1 tbsp butter",
    }),
  ).toBeInTheDocument();
});

test("a time in the step starts a timer, which counts down and says when it's done", async () => {
  // Fake clocks, moved by hand, and with real time too, so findBy and user-event keep working.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  stubApi({ ...omelette, steps: ["Cook the eggs for 2 min."] });
  renderApp(`/recipes/${omelette.id}/cook`);

  await user.click(await screen.findByRole("button", { name: "Timer: 2\u00A0minutes" }));
  const timers = screen.getByRole("list", { name: "Timers" });
  expect(timers).toHaveTextContent("2:00 left of 2 minutes");

  act(() => {
    vi.advanceTimersByTime(60_000);
  });
  expect(timers).toHaveTextContent("1:00 left of 2 minutes");

  act(() => {
    vi.advanceTimersByTime(60_000);
  });
  expect(within(timers).getByRole("alert")).toHaveTextContent("Time's up: 2 minutes");

  await user.click(screen.getByRole("button", { name: "Dismiss the timer for 2\u00A0minutes" }));
  expect(screen.queryByRole("list", { name: "Timers" })).not.toBeInTheDocument();
});

test("each timer rings once as it ends, and not again when one is dismissed", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  const vibrate = vi.fn(() => true);
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { vibrate }));
  stubApi({ ...omelette, steps: ["Cook 1 min, then 2 min."] });
  renderApp(`/recipes/${omelette.id}/cook`);

  await user.click(await screen.findByRole("button", { name: "Timer: 1\u00A0minute" }));
  await user.click(screen.getByRole("button", { name: "Timer: 2\u00A0minutes" }));
  act(() => {
    vi.advanceTimersByTime(60_000);
  });
  expect(vibrate).toHaveBeenCalledTimes(1);
  // A second more: the 2 min timer was started a moment after the first.
  act(() => {
    vi.advanceTimersByTime(61_000);
  });
  expect(vibrate).toHaveBeenCalledTimes(2);

  await user.click(screen.getByRole("button", { name: "Dismiss the timer for 1\u00A0minute" }));
  expect(vibrate).toHaveBeenCalledTimes(2);
});

test("a timer pressed again while it runs isn't started twice, and shows it's running", async () => {
  stubApi({ ...omelette, steps: ["Cook the eggs for 2 min."] });
  renderApp(`/recipes/${omelette.id}/cook`);

  const timer = await screen.findByRole("button", { name: "Timer: 2\u00A0minutes" });
  await userEvent.dblClick(timer);

  expect(
    within(screen.getByRole("list", { name: "Timers" })).getAllByRole("listitem"),
  ).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Running: 2\u00A0minutes" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("from 1024 px the whole checklist is a panel beside the steps, not folded", async () => {
  stubApi();
  renderApp(`/recipes/${omelette.id}/cook`);
  // A wide screen from here on: cook mode reads it once the recipe has come.
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));

  expect(
    await screen.findByRole("heading", { level: 2, name: "All ingredients (2)" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("list", { name: "All ingredients (2)" })).toBeVisible();
});

test("below 1024 px the timers share one footer with Back and Next, pinned to the bottom", async () => {
  stubApi({ ...omelette, steps: ["Cook the eggs for 2 min."] });
  renderApp(`/recipes/${omelette.id}/cook`);

  await userEvent.click(await screen.findByRole("button", { name: "Timer: 2\u00A0minutes" }));

  // One footer, so a short phone can't hide the buttons under the timers (design §14).
  const footer = screen.getByRole("button", { name: "Done" }).closest("[data-cook-footer]");
  expect(footer).toContainElement(screen.getByRole("list", { name: "Timers" }));
});

// In Hebrew (design §16.11): cook mode's own words are Hebrew; the recipe's title and its steps'
// times are the user's, in isolates or their own <bdi> (§16.5).
test("in Hebrew, cook mode says its page, steps and buttons in Hebrew", async () => {
  stubApi();
  await renderInHebrew(`/recipes/${omelette.id}/cook`);

  expect(await screen.findByRole("heading", { level: 1, name: "Omelette" })).toBeInTheDocument();
  expect(document.title).toBe("בישול: \u2068Omelette\u2069 · Pinch");
  const breadcrumb = screen.getByRole("navigation", { name: "נתיב ניווט" });
  expect(within(breadcrumb).getByRole("link", { name: "המתכונים שלי" })).toBeInTheDocument();
  expect(within(breadcrumb).getByText("בישול")).toHaveAttribute("aria-current", "page");
  expect(screen.getByText("נכתב ידנית", { exact: false })).toBeInTheDocument();

  // The counter, read whole with the step's words.
  expect(screen.getByRole("status")).toHaveTextContent("שלב 1 מתוך 2: Beat the eggs.");
  const steps = screen.getByRole("list", { name: "אופן ההכנה" });
  expect(within(steps).getByRole("listitem", { name: "שלב 2 מתוך 2" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "שלב 2" })).toBeInTheDocument();
  expect(screen.getByText("או במקשי החיצים")).toBeInTheDocument();
  expect(screen.getByText("כל המצרכים (2)")).toBeInTheDocument();
  expect(within(steps).getAllByText("לשלב הזה")).toHaveLength(2);

  // ‹ and › point the reading way, so they mirror (design §16.4).
  const back = screen.getByRole("button", { name: "הקודם" });
  expect(back).toHaveAttribute("aria-disabled", "true");
  expect(back.querySelector("svg")).toHaveClass("rtl:-scale-x-100");
  const next = screen.getByRole("button", { name: "הבא" });
  expect(next.querySelector("svg")).toHaveClass("rtl:-scale-x-100");
  await userEvent.click(next);
  expect(screen.getByRole("status")).toHaveTextContent("שלב 2 מתוך 2: Cook them in butter.");
  expect(screen.getByRole("button", { name: "סיום" })).toBeInTheDocument();
});

test("in Hebrew, the counter says the same words for one step, two or many", async () => {
  stubApi({ ...omelette, steps: ["Beat the eggs."] });
  await renderInHebrew(`/recipes/${omelette.id}/cook`);

  expect(await screen.findByRole("status")).toHaveTextContent("שלב 1 מתוך 1: Beat the eggs.");
});

test("in Hebrew, a timer counts down and says when it's done, its time in Hebrew words", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  stubApi({ ...omelette, steps: ["לבשל את הביצים 2 דקות."] });
  await renderInHebrew(`/recipes/${omelette.id}/cook`);

  const timer = await screen.findByRole("button", { name: "טיימר: 2\u00A0דקות" });
  await user.click(timer);
  expect(screen.getByRole("button", { name: "טיימר פועל: 2\u00A0דקות" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  const timers = screen.getByRole("list", { name: "טיימרים" });
  expect(timers).toHaveTextContent("נותרו 2:00 · טיימר של 2 דקות");
  expect(
    within(timers).getByRole("button", { name: "לעצור את הטיימר של 2\u00A0דקות" }),
  ).toHaveTextContent("לעצור");

  act(() => {
    vi.advanceTimersByTime(120_000);
  });
  expect(within(timers).getByRole("alert")).toHaveTextContent("הטיימר של 2 דקות הסתיים");

  await user.click(screen.getByRole("button", { name: "לסגור את הטיימר של 2\u00A0דקות" }));
  expect(screen.queryByRole("list", { name: "טיימרים" })).not.toBeInTheDocument();
});

test("in Hebrew, cook mode says whether the screen stays on", async () => {
  stubWakeLock();
  stubApi();
  await renderInHebrew(`/recipes/${omelette.id}/cook`);

  expect(await screen.findByText("המסך יישאר דלוק.", { exact: false })).toBeInTheDocument();
});

test("in Hebrew, an English step's timer says its time in Hebrew; the step stays as written", async () => {
  stubApi({ ...omelette, steps: ["Rest the dough for 1 hour 30 minutes."] });
  await renderInHebrew(`/recipes/${omelette.id}/cook`);

  expect(await screen.findByRole("button", { name: "טיימר: שעה ו‑30 דקות" })).toBeInTheDocument();
  expect(screen.getByText("Rest the dough for 1 hour 30 minutes.")).toBeInTheDocument();
});

test("cooks with the amounts chosen on the recipe's page, and says they aren't the recipe's", async () => {
  stubApi({ ...omelette, servings: 2 });
  renderApp(`/recipes/${omelette.id}/cook?serves=4`, { wide: true });

  expect(
    await screen.findByText("Amounts for 4 people · the original recipe is for 2"),
  ).toBeInTheDocument();
  const all = screen.getByRole("list", { name: "All ingredients (2)" });
  expect(within(all).getByRole("checkbox", { name: "4 eggs" })).toBeInTheDocument();
  expect(within(all).getByRole("checkbox", { name: "2 tbsp butter" })).toBeInTheDocument();
  // The way back keeps them.
  expect(screen.getByRole("link", { name: "Omelette" })).toHaveAttribute(
    "href",
    `/recipes/${omelette.id}?serves=4`,
  );
});
