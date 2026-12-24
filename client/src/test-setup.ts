import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";
import { startI18n } from "./i18n.ts";

// Testing Library only cleans up by itself when Vitest globals are on; they are off here.
afterEach(cleanup);

// A file's first test also waits for its page's own chunk (lazy), which can take more than Testing
// Library's 1 s on CI. A find that succeeds is as quick as before.
configure({ asyncUtilTimeout: 4000 });

// The tests are in English, the default (design §16.11), as main.tsx starts a page in English.
await startI18n("en");
