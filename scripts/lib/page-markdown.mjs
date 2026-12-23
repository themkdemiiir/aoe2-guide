// The Markdown copy of a built page. It comes from the HTML of the page, so both always say the same.
import { fromHtml } from "./html-parser.mjs";

const SKIPPED = new Set(
  "button dialog form iframe input label nav noscript script select style summary svg template textarea".split(
    " ",
  ),
);
const BLOCKS = new Set(
  "article aside blockquote details div dl figure footer h1 h2 h3 h4 h5 h6 header main ol p pre section table ul".split(
    " ",
  ),
);

const isElement = (node) => node.type === "element";
const isHidden = ({ tagName, properties }) =>
  SKIPPED.has(tagName) ||
  tagName.startsWith("pagefind-") ||
  properties.ariaHidden === "true" ||
  properties.hidden === true;
const hasClass = (node, name) => node.properties?.className?.includes(name) ?? false;

/** Every element below `node` that `test` accepts, in document order. */
function find(node, test) {
  return (node.children ?? []).flatMap((child) => [
    ...(isElement(child) && test(child) ? [child] : []),
    ...find(child, test),
  ]);
}
const byTag = (node, ...tags) => find(node, ({ tagName }) => tags.includes(tagName));

const tidy = (text) =>
  text
    .replace(/\s+/g, " ")
    .replace(/ ([.,;:])(?=\s|$)/g, "$1")
    .trim();

function inline(node, origin) {
  if (node.type === "text") return node.value;
  if (isElement(node) && isHidden(node)) return "";
  if (node.tagName === "img") return node.properties.alt ? `${node.properties.alt} ` : "";
  let text = "";
  let afterElement = false;
  for (const child of node.children ?? []) {
    // Two boxes side by side have a gap on the page and no space in the HTML.
    if (afterElement && isElement(child)) text += " ";
    text += inline(child, origin);
    afterElement = isElement(child);
  }
  const words = tidy(text);
  if (hasClass(node, "tier")) return `(tier ${words})`;
  if (!words) return text ? " " : "";
  if (node.tagName === "a" && node.properties.href) {
    return `[${words}](${new URL(node.properties.href, origin).href})`;
  }
  if (node.tagName === "b" || node.tagName === "strong") return `**${words}**`;
  if (node.tagName === "em" || node.tagName === "i") return `*${words}*`;
  if (node.tagName === "code") return `\`${words}\``;
  return text;
}

/**
 * "Arabia: 51.2%, 8,194 games". In a comparison of two civs both rates stand in the row. The page
 * draws an outlined bar when the 95% range holds 50%, and the text says "≈ 50%" for that.
 */
function rateRow(row, origin) {
  const part = (name) => find(row, (n) => hasClass(n, name)).map((n) => tidy(inline(n, origin)));
  const even = find(row, (n) => n.properties.dataEven !== undefined).length > 0;
  const facts = [
    part("rate-value").join(" to "),
    ...part("rate-games"),
    ...(even ? ["≈ 50%"] : []),
  ];
  return `${part("rate-name")}: ${facts.join(", ")}`;
}

function table(node, origin) {
  const [head, ...body] = byTag(node, "tr").map((row) =>
    row.children
      .filter((cell) => isElement(cell))
      .map((cell) => tidy(inline(cell, origin)).replaceAll("|", "\\|")),
  );
  const line = (cells) => `| ${cells.join(" | ")} |`;
  return [line(head), line(head.map(() => "---")), ...body.map(line)].join("\n");
}

const rawText = (node) =>
  node.type === "text" ? node.value : (node.children ?? []).map(rawText).join("");

function blocks(node, origin) {
  const out = [];
  let words = "";
  const flush = () => {
    if (tidy(words)) out.push(tidy(words));
    words = "";
  };
  for (const child of node.children ?? []) {
    if (!isElement(child)) {
      words += child.type === "text" ? child.value : "";
      continue;
    }
    if (isHidden(child)) continue;
    const { tagName } = child;
    if (!BLOCKS.has(tagName)) {
      words += ` ${inline(child, origin)}`;
      continue;
    }
    flush();
    if (/^h[1-6]$/.test(tagName)) {
      out.push(`${"#".repeat(Number(tagName[1]))} ${tidy(inline(child, origin))}`);
    } else if (tagName === "p") {
      out.push(tidy(inline(child, origin)));
    } else if (tagName === "ul" || tagName === "ol") {
      const items = child.children.filter((li) => isElement(li) && !isHidden(li));
      out.push(
        items
          .map((li, i) => {
            const text = hasClass(li, "rate-row") ? rateRow(li, origin) : tidy(inline(li, origin));
            return `${tagName === "ol" ? `${i + 1}.` : "-"} ${text}`;
          })
          .join("\n"),
      );
    } else if (tagName === "dl") {
      const lines = [];
      for (const part of byTag(child, "dt", "dd")) {
        const text = tidy(inline(part, origin));
        if (part.tagName === "dt") lines.push(`- **${text}**:`);
        else lines[lines.length - 1] = `${lines[lines.length - 1]} ${text}`;
      }
      out.push(lines.join("\n"));
    } else if (tagName === "table") {
      out.push(table(child, origin));
    } else if (tagName === "pre") {
      out.push(`\`\`\`\n${rawText(child).trimEnd()}\n\`\`\``);
    } else if (tagName === "blockquote") {
      out.push(`> ${tidy(inline(child, origin))}`);
    } else {
      out.push(...blocks(child, origin));
    }
  }
  flush();
  return out.filter(Boolean);
}

/**
 * @param html a whole built page
 * @param updated (canonical URL) => YYYY-MM-DD or undefined, the day of the last content change
 * @returns the Markdown text, or null for a page that search engines must not index
 */
export function pageMarkdown(html, updated) {
  const tree = fromHtml(html);
  const meta = (name) =>
    byTag(tree, "meta").find((n) => n.properties.name === name)?.properties.content;
  const canonical = byTag(tree, "link").find((n) => n.properties.rel?.includes("canonical"))
    ?.properties.href;
  const [main] = byTag(tree, "main");
  if (!main || !canonical || meta("robots")?.includes("noindex")) return null;

  const [page] = byTag(tree, "html");
  const date = updated(canonical);
  const facts = {
    title: tidy(rawText(byTag(tree, "title")[0])),
    description: meta("description"),
    url: canonical,
    language: page.properties.lang,
    ...(date ? { updated: date } : {}),
  };
  const credits = byTag(tree, "footer").flatMap((footer) => byTag(footer, "p"));
  return [
    ["---", ...Object.entries(facts).map(([k, v]) => `${k}: ${JSON.stringify(v)}`), "---"].join(
      "\n",
    ),
    ...blocks(main, canonical),
    "---",
    ...credits.map((p) => tidy(inline(p, canonical))),
  ]
    .join("\n\n")
    .concat("\n");
}
