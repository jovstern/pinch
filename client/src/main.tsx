import "./lib/zodJitless.ts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Direction } from "radix-ui";
import { BrowserRouter } from "react-router";
import { App } from "./App.tsx";
import { AppDidntLoad } from "./components/AppDidntLoad.tsx";
import { queueKnown } from "./features/imports/importQueries.ts";
import { pageIsRtl, pageLanguage, startI18n } from "./i18n.ts";
import { ApiError } from "./lib/api.ts";
import { loadDisplayFont } from "./lib/displayFont.ts";
import { optionalChunkLoading } from "./lib/optionalChunk.ts";
import { watchTheme } from "./lib/theme.ts";
import "./globals.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

// One retry, not TanStack's default three (about 7 s), so an error shows up quickly; and none
// for a 404 or a 401, which will not change on a second try. networkMode "always": offline, a
// fetch fails at once into the page's error ("Check your connection"), where TanStack's default
// pauses it, and the page stayed a skeleton (launch audit states-1). Back online, it refetches:
// said outright, as "always" turns refetchOnReconnect off unless it's set.
const queryClient = new QueryClient({
  defaultOptions: {
    mutations: { networkMode: "always" },
    queries: {
      networkMode: "always",
      refetchOnReconnect: true,
      retry: (failureCount, error) =>
        failureCount < 1 &&
        !(error instanceof ApiError && (error.status === 404 || error.status === 401)),
    },
  },
});

// After a deploy, an open tab's lazy chunks (⋯'s menu, Cook) are gone (design §15.1), and the
// page broke on the first one asked for (launch audit edges-8). Vite says so with this event: the
// page loads again, as the new version. Once in 10 s, so a chunk that's missing on the new
// version too shows the page's error (Layout's ErrorBoundary), not a loop of reloads. Not offline,
// where the chunk is only out of reach: a reload would swap the page for the browser's own error.
// Nor for a chunk the page is fine without (optionalChunk.ts).
const reloadedAt = "pinch_reloaded_for_chunk";
window.addEventListener("vite:preloadError", () => {
  if (!navigator.onLine || optionalChunkLoading()) return;
  try {
    const last = Number(sessionStorage.getItem(reloadedAt));
    if (Date.now() - last < 10_000) return;
    sessionStorage.setItem(reloadedAt, String(Date.now()));
  } catch {
    // No storage (a private window that blocks it): no reload, so no loop; the error shows.
    return;
  }
  location.reload();
});

loadDisplayFont();
// The theme, as index.html's script set it; from here it follows the system (on System) and
// other tabs.
watchTheme();

// Radix's menus and radio groups follow the page's direction (§16.4): a menu aligned to the end
// opens toward the left in Hebrew, and the arrow keys follow.
function renderApp(root: HTMLElement) {
  createRoot(root).render(
    <StrictMode>
      <Direction.Provider dir={pageIsRtl() ? "rtl" : "ltr"}>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </QueryClientProvider>
      </Direction.Provider>
    </StrictMode>,
  );
}

// What the first render waits for, so nothing is drawn twice: the strings of the language
// index.html's script chose (design §16.2), and on / the queue (below). Fetched side by side.
// Without its strings the app can't say anything, so a page whose strings didn't come says so in
// both languages, with a Reload button (AppDidntLoad, §16.3).
const waits: Promise<unknown>[] = [startI18n(pageLanguage())];

// Add recipe centres its block by the queue's height, so it waits for the queue (ImportPage).
// Opened there, the app renders once the queue is in, asked for by index.html's preload with the
// page: the block paints with the header (LCP 0.75 s in Lighthouse, not 2.6). queueKnown gives up
// after 1 s or on any failure, and the page then shows its error or its queue when it comes. Not
// a top-level await, which splits the entry into many chunks. Only signed in, as index.html's
// preload (the pinch_signed_in hint, design §8.3): signed out, the queue is a 401 in the console,
// and the page is Log in.
if (location.pathname === "/" && /(^|; )pinch_signed_in=1/.test(document.cookie)) {
  waits.push(queueKnown(queryClient));
}
void Promise.all(waits).then(
  () => {
    renderApp(root);
  },
  () => {
    createRoot(root).render(<AppDidntLoad />);
  },
);
