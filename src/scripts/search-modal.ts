// Header search modal — opens a Pagefind search dialog from the header button,
// the "/" key, or Cmd/Ctrl+K. Static-safe; re-wires on view-transition navigation.
// (Pagefind only returns results on the built site, not in `astro dev`.)

import { loadSearchBox } from "./search-box";

function openDialog(dialog: HTMLDialogElement) {
  if (dialog.open) return;
  // This moves the focus to the first field of the dialog.
  dialog.showModal();
  loadSearchBox(dialog);
}

/** Pagefind replaces the field when it loads. The new field gets the focus and the text of the old one. */
function keepTyping(dialog: HTMLDialogElement) {
  const box = dialog.querySelector("pagefind-input");
  if (!box) return;
  let typed = "";
  box.addEventListener("input", (e) => {
    typed = (e.target as HTMLInputElement).value;
  });
  new MutationObserver(() => {
    const field = box.querySelector("input");
    const focusLost = document.activeElement === document.body || document.activeElement === dialog;
    if (!field || !dialog.open || !focusLost) return;
    field.focus();
    if (field.value === typed) return;
    field.value = typed;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }).observe(box, { childList: true });
}

function wire() {
  const trigger = document.getElementById("site-search-trigger");
  const dialog = document.getElementById("site-search") as HTMLDialogElement | null;
  if (!trigger || !dialog) return;

  if (!trigger.dataset.wired) {
    trigger.dataset.wired = "1";
    trigger.addEventListener("click", () => openDialog(dialog));
  }
  if (!dialog.dataset.wired) {
    dialog.dataset.wired = "1";
    keepTyping(dialog);
    // A click on the backdrop (the dialog element itself) closes it. So does a click on a hit, because
    // the hit can be a part of the page that is open.
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog || (e.target as Element).closest("a")) dialog.close();
    });
  }
}

// Global shortcuts — bound once. This module executes a single time per session,
// and `document` survives view-transition navigations, so a module-scoped guard suffices.
let keysBound = false;
function bindKeys() {
  if (keysBound) return;
  keysBound = true;
  document.addEventListener("keydown", (e) => {
    const dialog = document.getElementById("site-search") as HTMLDialogElement | null;
    if (!dialog) return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName ?? "";
    const typing = tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable === true;
    const cmdK = (e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey);
    const slash = e.key === "/" && !typing;
    if ((cmdK || slash) && !dialog.open) {
      e.preventDefault();
      openDialog(dialog);
    }
  });
  // Escape closes the open menu of the header and gives the focus back to its button.
  document.addEventListener("keydown", (e) => {
    const menu = document.querySelector("details[data-menu][open]");
    if (e.key !== "Escape" || !menu) return;
    menu.removeAttribute("open");
    menu.querySelector("summary")?.focus();
  });
  // Close the open menu of the header when clicking outside it.
  document.addEventListener("click", (e) => {
    const menu = document.querySelector("details[data-menu][open]");
    if (menu && !menu.contains(e.target as Node)) menu.removeAttribute("open");
  });
}

bindKeys();
document.addEventListener("astro:page-load", wire);
