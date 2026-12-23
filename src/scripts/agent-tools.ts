// Offers the tools of src/lib/agent-tools.ts to the AI agent of the browser. BaseLayout loads this
// file only in a browser with WebMCP.
import { agentTools } from "@/lib/agent-tools";
import { loadJson } from "./load-json";

const SEARCH = "/pagefind/pagefind.js";
const RESULTS = 8;
type Pagefind = {
  search: (query: string) => Promise<{
    results: { data: () => Promise<{ url: string; excerpt: string; meta: { title: string } }> }[];
  }>;
};

export async function registerAgentTools(context: {
  registerTool: (tool: object) => Promise<unknown>;
}) {
  const tools = agentTools({
    load: loadJson,
    search: async (query) => {
      const pagefind: Pagefind = await import(/* @vite-ignore */ SEARCH);
      const { results } = await pagefind.search(query);
      const pages = await Promise.all(results.slice(0, RESULTS).map((result) => result.data()));
      return pages.map(({ url, excerpt, meta }) => ({
        title: meta.title,
        url: new URL(url, location.origin).href,
        excerpt: excerpt.replace(/<\/?mark>/g, ""),
      }));
    },
  });
  await Promise.all(tools.map((tool) => context.registerTool(tool)));
}
