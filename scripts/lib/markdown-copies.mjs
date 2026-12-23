// Astro integration: write a Markdown copy next to each built page, for AI tools that read text.
// /en/civs/franks/ gets /en/civs/franks.md.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pageMarkdown } from "./page-markdown.mjs";

/** @param updated (URL) => YYYY-MM-DD or undefined */
export function markdownCopies(updated) {
  return {
    name: "markdown-copies",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        let count = 0;
        for (const file of readdirSync(root, { recursive: true })) {
          if (path.basename(file) !== "index.html" || file === "index.html") continue;
          const markdown = pageMarkdown(readFileSync(path.join(root, file), "utf8"), updated);
          if (!markdown) continue;
          writeFileSync(path.join(root, `${path.dirname(file)}.md`), markdown);
          count += 1;
        }
        logger.info(`${count} pages`);
      },
    },
  };
}
