import { z } from "zod";

// Zod parses without compiling code: its fast path tries Function(""), which the CSP refuses
// online (no 'unsafe-eval', design §15.4), an error in the console on every page. Zod reads this
// as each schema is made, so main.tsx imports this module first, before any schema's module.
z.config({ jitless: true });
