// The HTML parser (parse5 behind a hast tree) is a dependency of Astro's Markdown package, not of
// this repo, so resolve it along that chain.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

let resolver = createRequire(import.meta.url);
for (const name of ["astro/package.json", "@astrojs/markdown-remark"]) {
  resolver = createRequire(resolver.resolve(name));
}
export const { fromHtml } = await import(pathToFileURL(resolver.resolve("hast-util-from-html")));
