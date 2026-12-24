import { fireEvent, screen, within } from "@testing-library/react";
import type { Me } from "@pinch/shared";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { loadPage, reloadPage } from "../../lib/loadPage.ts";
import { renderApp, renderInHebrew, stubFetch, testUser } from "../../test-utils.tsx";

// jsdom can't load a page: the tests see where the app would go.
vi.mock("../../lib/loadPage.ts", () => ({ loadPage: vi.fn(), reloadPage: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(loadPage).mockClear();
  vi.mocked(reloadPage).mockClear();
});

const notFound = () => Promise.resolve(new Response(null, { status: 404 }));

async function fillLogin(password: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Email"), "cook@example.com");
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Log in" }));
}

async function fillSignup() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Name"), "Dana");
  await user.type(screen.getByLabelText("Email"), "cook@example.com");
  await user.type(screen.getByLabelText("Password"), "a long password");
  await user.click(screen.getByRole("button", { name: "Sign up" }));
}

test("signed out, a page sends the user to Log in, which keeps the page to come back to", async () => {
  stubFetch(notFound);
  renderApp("/recipes?tags=meal:dinner", { me: null });
  // The file's first test also waits for Log in's own chunk (App.tsx), over a second on CI.
  expect(
    await screen.findByRole("heading", { level: 1, name: "Log in" }, { timeout: 4000 }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute(
    "href",
    "/signup?next=%2Frecipes%3Ftags%3Dmeal%3Adinner",
  );
});

test("me's null (nobody signed in, not an error) sends / to Log in", async () => {
  stubFetch((path) =>
    path === "/api/auth/me" ? Promise.resolve(Response.json(null)) : notFound(),
  );
  renderApp("/", { me: "ask" });
  expect(await screen.findByRole("heading", { level: 1, name: "Log in" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/signup");
});

test("logging in loads the page the user asked for, a new page for the new user", async () => {
  const fetch = vi.fn((path: string) =>
    path === "/api/auth/login" ? Promise.resolve(Response.json(testUser)) : notFound(),
  );
  stubFetch(fetch);
  renderApp("/login?next=%2Frecipes%3Fq%3Degg", { me: null });
  await fillLogin("a long password");
  await vi.waitFor(() => {
    expect(loadPage).toHaveBeenCalledWith("/recipes?q=egg");
  });
  expect(fetch).toHaveBeenCalledWith("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "cook@example.com", password: "a long password" }),
  });
});

test("a wrong email or password says they don't match", async () => {
  stubFetch(() => Promise.resolve(new Response(null, { status: 401 })));
  renderApp("/login", { me: null });
  await fillLogin("not it");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "That email and password don't match.",
  );
});

test("signed in, Log in sends the user on, but only to a page of the app", async () => {
  stubFetch(notFound);
  renderApp("/login?next=%2F%2Fother.example", { me: testUser });
  expect(await screen.findByRole("heading", { level: 1, name: "Add recipe" })).toBeInTheDocument();
});

test("signing up with an email that has an account says so, with a link to Log in", async () => {
  stubFetch(() =>
    Promise.resolve(
      Response.json(
        { error: { code: "email_taken", message: "This email can't sign up again." } },
        { status: 409 },
      ),
    ),
  );
  renderApp("/signup?next=%2Frecipes", { me: null });
  await fillSignup();
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("An account already uses this email. Log in");
  expect(screen.getAllByRole("link", { name: "Log in" })[0]).toHaveAttribute(
    "href",
    "/login?next=%2Frecipes",
  );
});

test("the 409's Log in link brings the email along, and focus goes to Password", async () => {
  stubFetch(() =>
    Promise.resolve(Response.json({ error: { code: "email_taken" } }, { status: 409 })),
  );
  renderApp("/signup", { me: null });
  await fillSignup();
  await userEvent.setup().click(within(await screen.findByRole("alert")).getByRole("link"));
  expect(await screen.findByRole("heading", { level: 1, name: "Log in" })).toBeInTheDocument();
  expect(screen.getByLabelText("Email")).toHaveValue("cook@example.com");
  expect(screen.getByLabelText("Password")).toHaveFocus();
});

test("the last error goes while Log in tries again", async () => {
  let answer: (response: Response) => void = () => undefined;
  stubFetch(() => Promise.resolve(new Response(null, { status: 401 })));
  renderApp("/login", { me: null });
  await fillLogin("not it");
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  stubFetch(() => new Promise<Response>((resolve) => (answer = resolve)));
  await userEvent.setup().click(screen.getByRole("button", { name: "Log in" }));
  expect(await screen.findByRole("button", { name: "Logging in…" })).toHaveAttribute(
    "aria-busy",
    "true",
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  answer(new Response(null, { status: 401 }));
});

test("the API's field errors show on their fields, and focus goes to the first", async () => {
  stubFetch(() =>
    Promise.resolve(
      Response.json(
        { error: { code: "invalid_input", fields: { email: "Use another email." } } },
        { status: 400 },
      ),
    ),
  );
  renderApp("/signup", { me: null });
  await fillSignup();
  expect(await screen.findByText("Use another email.")).toBeInTheDocument();
  expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByLabelText("Email")).toHaveFocus();
});

test("a 401 from the API signs the user out and sends them to Log in", async () => {
  stubFetch((path) =>
    path.startsWith("/api/recipes")
      ? Promise.resolve(new Response(null, { status: 401 }))
      : notFound(),
  );
  renderApp("/recipes");
  expect(await screen.findByRole("heading", { level: 1, name: "Log in" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute(
    "href",
    "/signup?next=%2Frecipes",
  );
});

test("an empty email asks for one", async () => {
  stubFetch(notFound);
  renderApp("/login", { me: null });
  await userEvent.setup().click(await screen.findByRole("button", { name: "Log in" }));
  expect(await screen.findByText("Enter your email.")).toBeInTheDocument();
});

test("a 500 from Log in says something went wrong, not the connection", async () => {
  stubFetch(() => Promise.resolve(new Response(null, { status: 500 })));
  renderApp("/login", { me: null });
  await fillLogin("a long password");
  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
});

test("when who's signed in can't be asked, the app says so, with Try again", async () => {
  let up = false;
  stubFetch((path) => {
    if (path === "/api/auth/me" && up) return Promise.resolve(Response.json(testUser));
    if (path === "/api/auth/me") return Promise.resolve(new Response(null, { status: 500 }));
    return notFound();
  });
  renderApp("/nope", { me: "ask" });
  expect(
    await screen.findByRole("heading", { level: 1, name: "We couldn't reach Pinch" }),
  ).toBeInTheDocument();
  // Announced, the message alone: <main> keeps its own role (axe).
  expect(screen.getByRole("alert")).toHaveTextContent("Check your connection");
  expect(screen.getByRole("main")).not.toHaveAttribute("role");
  up = true;
  await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
});

test("the avatar's menu names the user, and Log out loads plain Log in", async () => {
  const user = userEvent.setup();
  const fetch = vi.fn((path: string) =>
    path === "/api/auth/logout" ? Promise.resolve(new Response(null, { status: 204 })) : notFound(),
  );
  stubFetch(fetch);
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  expect(await screen.findByRole("menu")).toHaveTextContent("Danacook@example.com");
  await user.click(screen.getByRole("menuitem", { name: "Log out" }));
  // Plain /login, as a new page: no ?next=, so Log in doesn't bring the next person back here.
  await vi.waitFor(() => {
    expect(loadPage).toHaveBeenCalledWith("/login");
  });
  expect(fetch).toHaveBeenCalledWith("/api/auth/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
});

// The recipes' count is the stub's 0 (test-utils); e2e/delete-account.spec.ts has a real one.
test("Delete account asks first, then deletes and loads plain Log in", async () => {
  const user = userEvent.setup();
  const fetch = vi.fn((path: string) =>
    path === "/api/auth/me" ? Promise.resolve(new Response(null, { status: 204 })) : notFound(),
  );
  stubFetch(fetch);
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  await user.click(await screen.findByRole("menuitem", { name: "Delete account…" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete your account?" });
  expect(dialog).toHaveTextContent("This can't be undone.");
  await user.click(within(dialog).getByRole("button", { name: "Delete account" }));
  await vi.waitFor(() => {
    expect(loadPage).toHaveBeenCalledWith("/login");
  });
  // As JSON, as the API's auth routes ask (CSRF, design §8.3).
  expect(fetch).toHaveBeenCalledWith("/api/auth/me", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
});

test("Keep my account closes the question, deletes nothing, and gives focus back to the avatar", async () => {
  const user = userEvent.setup();
  const fetch = vi.fn(notFound);
  stubFetch(fetch);
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  await user.click(await screen.findByRole("menuitem", { name: "Delete account…" }));
  await screen.findByRole("alertdialog", { name: "Delete your account?" });
  await user.click(screen.getByRole("button", { name: "Keep my account" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Your account" })).toHaveFocus();
  expect(fetch).not.toHaveBeenCalledWith("/api/auth/me", expect.anything());
});

test("a failed Delete account says so in the question, which stays open", async () => {
  const user = userEvent.setup();
  stubFetch((path) =>
    path === "/api/auth/me" ? Promise.resolve(new Response(null, { status: 500 })) : notFound(),
  );
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  await user.click(await screen.findByRole("menuitem", { name: "Delete account…" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete your account?" });
  await user.click(within(dialog).getByRole("button", { name: "Delete account" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "It couldn't be deleted. Try again.",
  );
  expect(loadPage).not.toHaveBeenCalled();
});

test("a Delete account that finds the session gone loads plain Log in", async () => {
  const user = userEvent.setup();
  stubFetch((path) =>
    path === "/api/auth/me" ? Promise.resolve(new Response(null, { status: 401 })) : notFound(),
  );
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  await user.click(await screen.findByRole("menuitem", { name: "Delete account…" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete your account?" });
  await user.click(within(dialog).getByRole("button", { name: "Delete account" }));
  await vi.waitFor(() => {
    expect(loadPage).toHaveBeenCalledWith("/login");
  });
});

test("the avatar shows the user's Google picture, at the avatar's size, sent without a referrer", () => {
  stubFetch(notFound);
  renderApp("/nope", {
    me: { ...testUser, picture: "https://lh3.googleusercontent.com/a/photo=s96-c" },
  });
  const avatar = screen.getByRole("button", { name: "Your account" });
  // Decorative: the button's name is the account's.
  const picture = within(avatar).getByRole("presentation");
  expect(picture).toHaveAttribute("src", "https://lh3.googleusercontent.com/a/photo=s132-c");
  expect(picture).toHaveAttribute("referrerpolicy", "no-referrer");
  expect(avatar).not.toHaveTextContent("D");
});

test("a picture whose address ends with a size but no crop is asked at the avatar's size too", () => {
  stubFetch(notFound);
  renderApp("/nope", { me: { ...testUser, picture: "https://lh3.googleusercontent.com/a/p=s96" } });
  const avatar = screen.getByRole("button", { name: "Your account" });
  expect(within(avatar).getByRole("presentation")).toHaveAttribute(
    "src",
    "https://lh3.googleusercontent.com/a/p=s132-c",
  );
});

test("without a Google picture, the avatar is the drawn one, else the name's first letter", () => {
  stubFetch(notFound);
  renderApp("/nope");
  const avatar = screen.getByRole("button", { name: "Your account" });
  const drawn = within(avatar).getByRole("presentation");
  expect(drawn).toHaveAttribute("src", "/avatars/dumpling.svg");
  fireEvent.error(drawn);
  expect(within(avatar).queryByRole("presentation")).toBeNull();
  expect(avatar).toHaveTextContent("D");
});

test("a Google picture that doesn't load gives way to the dumpling, then to the letter", () => {
  stubFetch(notFound);
  renderApp("/nope", {
    me: { ...testUser, picture: "https://lh3.googleusercontent.com/a/gone" },
  });
  const avatar = screen.getByRole("button", { name: "Your account" });
  fireEvent.error(within(avatar).getByRole("presentation"));
  expect(within(avatar).getByRole("presentation")).toHaveAttribute("src", "/avatars/dumpling.svg");
  fireEvent.error(within(avatar).getByRole("presentation"));
  expect(within(avatar).queryByRole("presentation")).toBeNull();
  expect(avatar).toHaveTextContent("D");
});

// The API's answer to /api/auth/providers, with Google on; anything else is a 404.
function googleOn(path: string) {
  return path === "/api/auth/providers"
    ? Promise.resolve(Response.json({ google: true }))
    : notFound();
}

test("with Google on, Continue with Google goes to the API, carrying next", async () => {
  stubFetch(googleOn);
  renderApp("/login?next=%2Frecipes%3Fq%3Degg", { me: null });
  expect(await screen.findByRole("link", { name: "Continue with Google" })).toHaveAttribute(
    "href",
    "/api/auth/google?next=%2Frecipes%3Fq%3Degg&lang=en",
  );
});

test("a failed Google sign-in says so on Log in, and not on Sign up", async () => {
  stubFetch(googleOn);
  renderApp("/login?next=%2Frecipes&error=google&reason=state", { me: null });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't sign in with Google. Try again.",
  );
  expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute(
    "href",
    "/signup?next=%2Frecipes",
  );
});

test("with Google off, Sign up offers no Google button", async () => {
  const fetch = vi.fn((path: string) =>
    path === "/api/auth/providers" ? Promise.resolve(Response.json({ google: false })) : notFound(),
  );
  stubFetch(fetch);
  renderApp("/signup", { me: null });
  expect(await screen.findByRole("button", { name: "Sign up" })).toBeInTheDocument();
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledWith("/api/auth/providers");
  });
  expect(screen.queryByRole("link", { name: "Continue with Google" })).not.toBeInTheDocument();
});

// The language (design §16.1).

test("picking עברית in the avatar's menu saves it on the account, then reloads the page", async () => {
  const user = userEvent.setup();
  const fetch = vi.fn((path: string) =>
    path === "/api/auth/me"
      ? Promise.resolve(Response.json({ ...testUser, language: "he" }))
      : notFound(),
  );
  stubFetch(fetch);
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  const languages = await screen.findByRole("group", { name: "Language" });
  expect(within(languages).getByRole("menuitemradio", { name: "English" })).toBeChecked();
  const hebrew = within(languages).getByRole("menuitemradio", { name: "עברית" });
  expect(hebrew).toHaveAttribute("lang", "he");
  await user.click(hebrew);
  await vi.waitFor(() => {
    expect(reloadPage).toHaveBeenCalled();
  });
  expect(fetch).toHaveBeenCalledWith("/api/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language: "he" }),
  });
});

test("while the language saves, the menu stays open and its choices are unavailable", async () => {
  const user = userEvent.setup();
  stubFetch((path) =>
    path === "/api/auth/me" ? new Promise<Response>(() => undefined) : notFound(),
  );
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  await user.click(await screen.findByRole("menuitemradio", { name: "עברית" }));
  const languages = screen.getByRole("group", { name: "Language" });
  expect(languages).toHaveAttribute("aria-busy", "true");
  for (const name of ["English", "עברית"]) {
    expect(within(languages).getByRole("menuitemradio", { name })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  }
  expect(reloadPage).not.toHaveBeenCalled();
});

test("a language that couldn't be saved says so, with Try again, and doesn't reload", async () => {
  const user = userEvent.setup();
  let up = false;
  stubFetch((path) => {
    if (path !== "/api/auth/me") return notFound();
    if (!up) return Promise.reject(new TypeError("Failed to fetch"));
    return Promise.resolve(Response.json({ ...testUser, language: "he" }));
  });
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  await user.click(await screen.findByRole("menuitemradio", { name: "עברית" }));
  expect(await screen.findByText("Couldn't save")).toBeInTheDocument();
  expect(reloadPage).not.toHaveBeenCalled();
  up = true;
  // fireEvent: userEvent's pointer down makes Sonner capture the pointer, which jsdom can't.
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await vi.waitFor(() => {
    expect(reloadPage).toHaveBeenCalled();
  });
});

// The drawn avatars (design §14, D62).

// The avatar's menu, with its avatars unfolded.
async function openAvatars(user: UserEvent) {
  await user.click(screen.getByRole("button", { name: "Your account" }));
  await user.click(await screen.findByRole("menuitem", { name: "Avatar" }));
}

test("the avatars are folded until Avatar is pressed, and again after another press", async () => {
  const user = userEvent.setup();
  stubFetch(notFound);
  renderApp("/nope");
  await user.click(screen.getByRole("button", { name: "Your account" }));
  const fold = await screen.findByRole("menuitem", { name: "Avatar" });
  expect(fold).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("group", { name: "Avatar" })).not.toBeInTheDocument();
  await user.click(fold);
  expect(fold).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("group", { name: "Avatar" })).toBeInTheDocument();
  await user.click(fold);
  expect(screen.queryByRole("group", { name: "Avatar" })).not.toBeInTheDocument();
});

test("picking an avatar shows it at once, saves it on the account and keeps the menu open", async () => {
  const user = userEvent.setup();
  const fetch = vi.fn((path: string) =>
    path === "/api/auth/me"
      ? Promise.resolve(Response.json({ ...testUser, avatar: "adam" }))
      : notFound(),
  );
  stubFetch(fetch);
  renderApp("/nope");
  await openAvatars(user);
  const avatars = await screen.findByRole("group", { name: "Avatar" });
  expect(within(avatars).getAllByRole("menuitemradio")).toHaveLength(16);
  expect(within(avatars).getByRole("menuitemradio", { name: "Dumpling" })).toBeChecked();

  await user.click(
    within(avatars).getByRole("menuitemradio", { name: "Adam, cook with a red beret" }),
  );
  expect(
    within(screen.getByRole("button", { name: "Your account" })).getByRole("presentation"),
  ).toHaveAttribute("src", "/avatars/adam.svg");
  expect(
    within(avatars).getByRole("menuitemradio", { name: "Adam, cook with a red beret" }),
  ).toBeChecked();
  expect(fetch).toHaveBeenCalledWith("/api/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ avatar: "adam" }),
  });
  expect(reloadPage).not.toHaveBeenCalled();
});

test("an avatar that couldn't be saved gives way to the last one, with Try again", async () => {
  const user = userEvent.setup();
  let up = false;
  stubFetch((path) => {
    if (path !== "/api/auth/me") return notFound();
    if (!up) return Promise.reject(new TypeError("Failed to fetch"));
    return Promise.resolve(Response.json({ ...testUser, avatar: "tomato" }));
  });
  renderApp("/nope");
  await openAvatars(user);
  await user.click(screen.getByRole("menuitemradio", { name: "Tomato" }));
  expect(await screen.findByText("Couldn't save")).toBeInTheDocument();
  expect(screen.getByRole("menuitemradio", { name: "Dumpling" })).toBeChecked();
  up = true;
  // fireEvent: as for the language, above.
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await vi.waitFor(() => {
    expect(screen.getByRole("menuitemradio", { name: "Tomato" })).toBeChecked();
  });
});

test("an avatar saved after one that failed takes the failure's toast away", async () => {
  const user = userEvent.setup();
  stubFetch((path, init) => {
    if (path !== "/api/auth/me") return notFound();
    if (init?.body === JSON.stringify({ avatar: "tomato" })) {
      return Promise.reject(new TypeError("Failed to fetch"));
    }
    return Promise.resolve(Response.json({ ...testUser, avatar: "adam" }));
  });
  renderApp("/nope");
  await openAvatars(user);
  await user.click(screen.getByRole("menuitemradio", { name: "Tomato" }));
  expect(await screen.findByText("Couldn't save")).toBeInTheDocument();
  await user.click(screen.getByRole("menuitemradio", { name: "Adam, cook with a red beret" }));
  await vi.waitFor(() => {
    expect(screen.queryByText("Couldn't save")).not.toBeInTheDocument();
  });
  expect(screen.getByRole("menuitemradio", { name: "Adam, cook with a red beret" })).toBeChecked();
});

test("the avatars are in reach of ← and → too, mirrored in Hebrew", async () => {
  const user = userEvent.setup();
  stubFetch(notFound);
  await renderInHebrew("/nope");
  await user.click(screen.getByRole("button", { name: "החשבון שלך" }));
  await user.click(await screen.findByRole("menuitem", { name: "אווטאר" }));
  const avatars = await screen.findByRole("group", { name: "אווטאר" });
  const [dumpling, leo] = within(avatars).getAllByRole("menuitemradio");
  dumpling?.focus();
  await user.keyboard("{ArrowLeft}");
  expect(leo).toHaveFocus();
  await user.keyboard("{ArrowRight}");
  expect(dumpling).toHaveFocus();
});

test("an account with a Google picture starts on it, can pick a drawn avatar, and go back", async () => {
  const user = userEvent.setup();
  const me = { ...testUser, picture: "https://lh3.googleusercontent.com/a/photo=s96-c" };
  const fetch = vi.fn((path: string, init?: RequestInit) =>
    path === "/api/auth/me"
      ? Promise.resolve(
          Response.json({ ...me, ...(JSON.parse(init?.body as string) as Partial<Me>) }),
        )
      : notFound(),
  );
  stubFetch(fetch);
  renderApp("/nope", { me });
  const picture = () =>
    within(screen.getByRole("button", { name: "Your account" })).getByRole("presentation");
  await openAvatars(user);
  const avatars = screen.getByRole("group", { name: "Avatar" });
  expect(within(avatars).getAllByRole("menuitemradio")).toHaveLength(17);
  const google = screen.getByRole("menuitemradio", { name: "Your Google picture" });
  expect(google).toBeChecked();

  await user.click(screen.getByRole("menuitemradio", { name: "Tomato" }));
  expect(picture()).toHaveAttribute("src", "/avatars/tomato.svg");
  await user.click(google);
  expect(picture()).toHaveAttribute("src", "https://lh3.googleusercontent.com/a/photo=s132-c");
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/auth/me",
      expect.objectContaining({ body: JSON.stringify({ avatar: null }) }),
    );
  });
});

// The theme (design §14): saved on this device, applied at once. Each test ends on System, the
// default, so the next starts there (the choice lives in lib/theme.ts for the whole file).

test("the avatar's menu sets the theme at once and saves it on this device", async () => {
  const user = userEvent.setup();
  stubFetch(notFound);
  renderApp("/nope");
  const html = document.documentElement;
  await user.click(screen.getByRole("button", { name: "Your account" }));
  const themes = await screen.findByRole("group", { name: "Theme" });
  expect(within(themes).getByRole("menuitemradio", { name: "System" })).toBeChecked();

  await user.click(within(themes).getByRole("menuitemradio", { name: "Dark" }));
  expect(html).toHaveAttribute("data-theme", "dark");
  expect(localStorage.getItem("pinch_theme")).toBe("dark");
  // The menu stays open, the new choice checked, and the header's logo is the dark one.
  expect(within(themes).getByRole("menuitemradio", { name: "Dark" })).toBeChecked();
  expect(screen.getByRole("img", { name: "Pinch" })).toHaveAttribute("src", "/logo-dark.svg");

  await user.click(within(themes).getByRole("menuitemradio", { name: "Light" }));
  expect(html).toHaveAttribute("data-theme", "light");
  expect(localStorage.getItem("pinch_theme")).toBe("light");
  expect(screen.getByRole("img", { name: "Pinch" })).toHaveAttribute("src", "/logo.svg");

  // System is the default: nothing stored, and the system's theme (light, renderApp's).
  await user.click(within(themes).getByRole("menuitemradio", { name: "System" }));
  expect(html).toHaveAttribute("data-theme", "light");
  expect(localStorage.getItem("pinch_theme")).toBeNull();
});

test("in Hebrew, the avatar's menu names the themes in Hebrew", async () => {
  const user = userEvent.setup();
  stubFetch(notFound);
  await renderInHebrew("/nope");
  await user.click(screen.getByRole("button", { name: "החשבון שלך" }));
  const themes = await screen.findByRole("group", { name: "מראה" });
  expect(within(themes).getByRole("menuitemradio", { name: "לפי המכשיר" })).toBeChecked();
  expect(within(themes).getByRole("menuitemradio", { name: "בהיר" })).not.toBeChecked();
  await user.click(within(themes).getByRole("menuitemradio", { name: "כהה" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  expect(localStorage.getItem("pinch_theme")).toBe("dark");
  await user.click(within(themes).getByRole("menuitemradio", { name: "לפי המכשיר" }));
  expect(localStorage.getItem("pinch_theme")).toBeNull();
});

test("signed out, the switch under Log in keeps עברית on this device and reloads", async () => {
  stubFetch(notFound);
  renderApp("/login", { me: null });
  const hebrew = await screen.findByRole("button", { name: "עברית" });
  expect(hebrew).toHaveAttribute("lang", "he");
  await userEvent.setup().click(hebrew);
  expect(document.cookie).toContain("pinch_lang=he");
  expect(reloadPage).toHaveBeenCalled();
  document.cookie = "pinch_lang=; Max-Age=0; Path=/";
});

test("Sign up sends the page's language, for the new account", async () => {
  const fetch = vi.fn((path: string) =>
    path === "/api/auth/signup" ? Promise.resolve(Response.json(testUser)) : notFound(),
  );
  stubFetch(fetch);
  renderApp("/signup", { me: null });
  await fillSignup();
  await vi.waitFor(() => {
    expect(loadPage).toHaveBeenCalledWith("/");
  });
  expect(fetch).toHaveBeenCalledWith("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "cook@example.com",
      password: "a long password",
      name: "Dana",
      language: "en",
    }),
  });
});

test("in Hebrew, Log in is in Hebrew, its switch names English, and a wrong password says so", async () => {
  const user = userEvent.setup();
  stubFetch(() => Promise.resolve(new Response(null, { status: 401 })));
  await renderInHebrew("/login", { me: null });
  expect(await screen.findByRole("heading", { level: 1, name: "התחברות" })).toBeInTheDocument();
  // The page is named by a noun; its button says the action.
  expect(document.title).toBe("התחברות · Pinch");
  expect(screen.getByRole("link", { name: "להירשם" })).toHaveAttribute("href", "/signup");
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("lang", "en");
  await user.type(screen.getByLabelText("אימייל"), "cook@example.com");
  await user.type(screen.getByLabelText("סיסמה"), "not it");
  await user.click(screen.getByRole("button", { name: "להתחבר" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("האימייל והסיסמה לא תואמים.");
});

test("in Hebrew, Sign up is in Hebrew, with Log in's link", async () => {
  stubFetch(notFound);
  await renderInHebrew("/signup", { me: null });
  expect(await screen.findByRole("heading", { level: 1, name: "הרשמה" })).toBeInTheDocument();
  expect(document.title).toBe("הרשמה · Pinch");
  expect(screen.getByRole("button", { name: "להירשם" })).toBeInTheDocument();
  expect(screen.getByLabelText("שם")).toBeInTheDocument();
  expect(screen.getByText("8 תווים לפחות.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "להתחבר" })).toHaveAttribute("href", "/login");
});

test("in Hebrew, the API's field errors are in Hebrew, and one it doesn't know in English", async () => {
  const user = userEvent.setup();
  stubFetch(() =>
    Promise.resolve(
      Response.json(
        {
          error: {
            code: "invalid_input",
            fields: { email: "Enter a valid email.", password: "Use another password." },
          },
        },
        { status: 400 },
      ),
    ),
  );
  await renderInHebrew("/signup", { me: null });
  await user.type(await screen.findByLabelText("שם"), "Dana");
  await user.type(screen.getByLabelText("אימייל"), "cook@example.com");
  await user.type(screen.getByLabelText("סיסמה"), "a long password");
  await user.click(screen.getByRole("button", { name: "להירשם" }));

  expect(await screen.findByText("צריך להזין אימייל תקין.")).toHaveAttribute("role", "alert");
  // A message the client doesn't know is shown as it came: in English, marked so (§16.7).
  const unknown = screen.getByText("Use another password.");
  expect(unknown).toHaveAttribute("lang", "en");
  expect(unknown).toHaveAttribute("dir", "ltr");
});

test("in Hebrew, the session's error is in Hebrew", async () => {
  stubFetch(() => Promise.resolve(new Response(null, { status: 500 })));
  await renderInHebrew("/nope", { me: "ask" });
  expect(
    await screen.findByRole("heading", { level: 1, name: "אין חיבור ל\u2011Pinch" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "לנסות שוב" })).toBeInTheDocument();
});

test("in Hebrew, a language that couldn't be saved says so in an English toast, left to right", async () => {
  const user = userEvent.setup();
  stubFetch((path) =>
    path === "/api/auth/me" ? Promise.reject(new TypeError("Failed to fetch")) : notFound(),
  );
  await renderInHebrew("/nope", { me: { ...testUser, language: "he" } });
  await user.click(screen.getByRole("button", { name: "החשבון שלך" }));
  await user.click(await screen.findByRole("menuitemradio", { name: "English" }));
  // The toasts are English in both languages (design §16.8, D46), and read left to right.
  const toast = (await screen.findByText("Couldn't save")).closest("li");
  if (toast === null) throw new Error("Couldn't save isn't in a toast");
  expect(toast).toHaveTextContent("Check your connection");
  expect(within(toast).getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(toast.closest("ol")).toHaveAttribute("dir", "ltr");
  expect(toast.closest("[lang]")).toHaveAttribute("lang", "en");
  expect(reloadPage).not.toHaveBeenCalled();
});
