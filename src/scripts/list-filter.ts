// Generic client-side list filter — static-safe (operates on pre-rendered DOM,
// no SSR, no data fetching). Re-initializes on Astro view-transition navigation.
//
// Markup contract:
//   [data-filter-root]                  wraps the filterable area
//     [data-filter-search]              <input> — each typed word must be in the item's data-search
//     [data-filter-facet="<name>"]      <select> — value filters items' data-<name> ("" = all)
//     [data-filter-reset]               optional button — clears search + facets, hidden without a filter
//     [data-filter-name]                a name inside an item, marked with data-hit when a typed word fits it
//     [data-filter-count]               element whose textContent becomes the visible count
//     [data-filter-empty]               element shown (unhidden) only when 0 items match
//     [data-filter-item]                each filterable item; carries data-search and data-<facet>
//                                       data-<facet> may be a space-separated list (e.g. data-civs="franks huns")

import { matchRank } from "@/lib/find-name";

function initFilter(root: HTMLElement) {
  if (root.dataset.filterInit === "1") return; // guard against double-binding
  root.dataset.filterInit = "1";

  const search = root.querySelector<HTMLInputElement>("[data-filter-search]");
  const facets = Array.from(root.querySelectorAll<HTMLSelectElement>("[data-filter-facet]"));
  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-filter-item]"));
  const countEl = root.querySelector<HTMLElement>("[data-filter-count]");
  const reset = root.querySelector<HTMLElement>("[data-filter-reset]");
  const emptyEl = root.querySelector<HTMLElement>("[data-filter-empty]");

  function apply() {
    const typed = (search?.value ?? "").trim();
    const words = typed.split(/\s+/).filter(Boolean);
    const active = facets
      .map((f) => ({ name: f.dataset.filterFacet ?? "", val: f.value }))
      .filter((f) => f.name && f.val);

    let visible = 0;
    for (const item of items) {
      let show = matchRank(item.dataset.search ?? "", typed) !== null;
      if (show) {
        for (const { name, val } of active) {
          const attr = item.getAttribute(`data-${name}`) ?? "";
          if (!attr.split(/\s+/).includes(val)) {
            show = false;
            break;
          }
        }
      }
      item.hidden = !show;
      if (show) visible++;
      for (const name of item.querySelectorAll("[data-filter-name]")) {
        const hit = words.some((word) => matchRank(name.textContent ?? "", word) !== null);
        name.toggleAttribute("data-hit", hit);
      }
    }
    if (reset) reset.hidden = typed === "" && active.length === 0;
    if (countEl) countEl.textContent = String(visible);
    if (emptyEl) emptyEl.hidden = visible !== 0;
  }

  search?.addEventListener("input", apply);
  for (const f of facets) f.addEventListener("change", apply);
  reset?.addEventListener("click", (event) => {
    if (search) search.value = "";
    for (const f of facets) f.value = "";
    apply();
    // The button is gone now. A click with a pointer needs no focus, and on a phone it opens the keyboard.
    if (event.isTrusted && event.detail === 0) search?.focus();
  });

  apply();
}

function initAll() {
  for (const root of document.querySelectorAll<HTMLElement>("[data-filter-root]")) {
    initFilter(root);
  }
}

// A link to one item of the open page must find it, also when the filter hides it.
document.addEventListener(
  "click",
  (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
    if (!link || link.pathname !== location.pathname) return;
    const item = document
      .getElementById(link.hash.slice(1))
      ?.closest<HTMLElement>("[data-filter-item]");
    if (item?.hidden)
      item
        .closest("[data-filter-root]")
        ?.querySelector<HTMLElement>("[data-filter-reset]")
        ?.click();
  },
  { capture: true },
);

// astro:page-load fires on first load AND after each view-transition navigation.
document.addEventListener("astro:page-load", initAll);
