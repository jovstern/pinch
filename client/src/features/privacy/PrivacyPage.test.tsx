import { screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { renderApp, renderInHebrew, stubFetch } from "../../test-utils.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const notFound = () => Promise.resolve(new Response(null, { status: 404 }));

test("signed out, Sign up links to the privacy page", async () => {
  stubFetch(notFound);
  renderApp("/signup", { me: null });
  expect(await screen.findByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
});

test("signed out, Log in links to the privacy page", async () => {
  stubFetch(notFound);
  renderApp("/login", { me: null });
  expect(await screen.findByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
});

test("signed out, the privacy page shows, not Log in, with the way to delete an account", async () => {
  stubFetch(notFound);
  renderApp("/privacy", { me: null });
  expect(await screen.findByRole("heading", { level: 1, name: "Privacy" })).toBeInTheDocument();
  expect(document.title).toBe("Privacy · Pinch");
  expect(screen.getByRole("heading", { level: 2, name: "Deleting your account" })).toBeVisible();
  expect(screen.getByText(/choose Delete account…/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Pinch" })).toHaveAttribute("href", "/");
});

test("signed in, the privacy page shows too, without asking who is signed in", async () => {
  stubFetch(notFound);
  renderApp("/privacy", { me: "ask" });
  expect(await screen.findByRole("heading", { level: 1, name: "Privacy" })).toBeInTheDocument();
});

test("in Hebrew, the privacy page is in Hebrew, and its switch names English", async () => {
  stubFetch(notFound);
  await renderInHebrew("/privacy", { me: null });
  expect(await screen.findByRole("heading", { level: 1, name: "פרטיות" })).toBeInTheDocument();
  expect(document.title).toBe("פרטיות · Pinch");
  expect(screen.getByRole("heading", { level: 2, name: "מחיקת החשבון" })).toBeVisible();
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("lang", "en");
});
