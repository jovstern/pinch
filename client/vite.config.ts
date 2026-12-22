import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { LanguageSchema } from "@pinch/shared";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

// index.html's script preloads the page's language's strings by their source path (design
// §16.3), which the dev server serves as is; the build gives each its own hashed chunk, so this
// puts the chunks' names in its place. A path not found fails the build rather than preload
// nothing.
function stringsChunks(): Plugin {
  let base = "/";
  return {
    name: "strings-chunks",
    apply: "build",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle = {} }) {
        let out = html;
        for (const language of LanguageSchema.options) {
          const source = `/src/locales/${language}.ts`;
          const chunk = Object.values(bundle).find(
            (file) => file.type === "chunk" && file.facadeModuleId?.endsWith(source),
          );
          if (!chunk || !out.includes(`"${source}"`)) throw new Error(`No chunk for ${source}`);
          out = out.replace(`"${source}"`, `"${base}${chunk.fileName}"`);
        }
        return out;
      },
    },
  };
}

// Each JS and CSS file also kept compressed beside itself (name.br, brotli at its default and
// best level, 11): the API sends that one to a browser that takes brotli (server/src/app.ts).
// Fly's proxy compresses on the fly at a quick level, which sent the entry as 228 kB, against
// 160 kB this way (docs/metrics/m11.md). Made from the files once written: Vite's own plugins
// still change the code after every other plugin's generateBundle (its preloads' list), and a
// copy made before them broke every lazy chunk.
function brotliFiles(): Plugin {
  return {
    name: "brotli-files",
    apply: "build",
    writeBundle({ dir = "dist" }, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (!/\.(js|css)$/.test(fileName)) continue;
        const file = join(dir, fileName);
        writeFileSync(`${file}.br`, brotliCompressSync(readFileSync(file)));
      }
    },
  };
}

export default defineConfig({
  // The React Compiler memoizes components, so the code never uses useMemo/useCallback/memo.
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    stringsChunks(),
    brotliFiles(),
  ],
  // The browser calls the API on the same origin, so no CORS in development (design §8.3).
  // `vite preview` uses the same proxy; the e2e run points it at its own API (API_URL).
  server: { proxy: { "/api": process.env.API_URL ?? "http://localhost:3000" } },
  // Everything the entry needs in one file. Left alone, Rolldown cuts it into a chunk per set of
  // lazy chunks that share it (react-router's in two since Log in and Sign up, zod, TanStack
  // Query…): 17 files, all asked for at once, which on HTTP/1.1's 6 connections queue behind each
  // other and cost every page its LCP (docs/metrics/m09.md, Miss 3). The lazy chunks still load
  // only what they add.
  build: {
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: "index", tags: ["$initial"] }] } },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
