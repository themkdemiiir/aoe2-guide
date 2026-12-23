// Pagefind writes its search box next to the index at the end of each build. The page loads the
// script and its styles only when a visitor opens the search, because they are the largest files of a page.
const SCRIPT = "/pagefind/pagefind-component-ui.js";
const STYLES = "/pagefind/pagefind-component-ui.css";

// The page of all technologies is long. With the full weight of the page length, a short page that only
// names a technology comes before it.
const RANKING = { pageLength: 0.35 };

interface SearchWindow {
  PagefindComponents: {
    getInstanceManager(): { getInstance(name: string): { pagefindOptions: { ranking?: object } } };
  };
}

/** Loads the search box for the `pagefind-*` elements in `root`. */
export async function loadSearchBox(root: Element): Promise<void> {
  if (!root.querySelector(`link[href="${STYLES}"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = STYLES;
    root.prepend(link);
  }
  await import(/* @vite-ignore */ SCRIPT);
  // `configureInstance` comes too late here: the elements in the page make the instance while the script
  // runs. The instance reads its options when the visitor searches.
  const { PagefindComponents } = window as unknown as SearchWindow;
  PagefindComponents.getInstanceManager().getInstance("default").pagefindOptions.ranking = RANKING;
}
