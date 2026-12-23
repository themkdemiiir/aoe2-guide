// Lets a visitor type in a long select: `<select {...pickerText(lang)}>`. The select stays in the page and keeps the value, so other scripts read it and get its `change` event as before. Without
// JavaScript the select itself works. The keys follow the editable combobox of the ARIA Authoring Practices.
// An option can hold `data-icon` (a picture) and `data-also` (a second name that finds it too).
import { matchRank } from "@/lib/find-name";

const GAP = 4;
/** The part of the field that shows the arrow. */
const ARROW = 40;
/** The rows that Page Up and Page Down move. */
const PAGE = 8;
const TALLEST = 400;

/** Sets the value of a select from a script and shows it in the field. It sends no `change` event. */
export function setPicked(select: HTMLSelectElement, value: string) {
  select.value = value;
  select.dispatchEvent(new Event("picked"));
}

const STEPS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: PAGE, PageUp: -PAGE };

let made = 0;

function addPicker(select: HTMLSelectElement) {
  const id = `picker-${made++}`;
  const field = document.createElement("input");
  field.id = id;
  field.type = "text";
  field.className = select.className;
  field.lang = select.lang;
  field.autocomplete = "off";
  field.spellcheck = false;
  field.enterKeyHint = "done";
  field.role = "combobox";
  field.ariaExpanded = "false";
  field.ariaAutoComplete = "list";
  const label = select.labels[0];
  const ownName = select.getAttribute("aria-label");
  if (ownName) field.setAttribute("aria-label", ownName);
  const labelText = [...(label?.childNodes ?? [])].find(
    (node) => !node.contains(select) && node.textContent?.trim(),
  );
  const name = ownName ?? labelText?.textContent?.trim() ?? "";
  if (label?.htmlFor) label.htmlFor = id;
  select.before(field);
  select.hidden = true;

  let popup: HTMLElement | null = null;
  let list: HTMLElement | null = null;
  let active: HTMLElement | null = null;

  const showName = () => {
    field.value = select.selectedOptions[0].text;
    field.size = Math.max(field.value.length, 4);
    // A long name shows its start again, not the end that the visitor typed.
    if (document.activeElement === field) field.setSelectionRange(0, 0);
    field.scrollLeft = 0;
  };

  function setActive(row: HTMLElement | null) {
    active?.removeAttribute("data-active");
    active = row;
    if (!row || !list) {
      field.removeAttribute("aria-activedescendant");
      return;
    }
    row.setAttribute("data-active", "");
    field.setAttribute("aria-activedescendant", row.id);
    const top = row.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    const over = top + row.offsetHeight - list.clientHeight;
    if (over > list.scrollTop) list.scrollTop = over;
  }

  function rowOf(option: HTMLOptionElement): HTMLElement {
    const row = document.createElement("div");
    row.role = "option";
    row.id = `${id}-${option.index}`;
    row.ariaSelected = String(option.selected);
    row.dataset.value = option.value;
    if (option.dataset.icon) {
      const picture = new Image(32, 32);
      picture.loading = "lazy";
      picture.alt = "";
      picture.src = option.dataset.icon;
      row.append(picture);
    }
    row.append(option.text);
    return row;
  }

  /** Lists every option in its groups, or the options that fit the typed letters with the best one first. */
  function fill(typed: string) {
    if (!popup) return;
    list = document.createElement("div");
    list.role = "listbox";
    list.id = `${id}-list`;
    list.lang = select.lang;
    list.ariaLabel = name;
    if (typed.trim()) {
      const hits = [...select.options]
        .map((option) => {
          const ranks = [option.text, option.dataset.also ?? option.text].map(
            (text) => matchRank(text, typed) ?? 9,
          );
          return { option, rank: Math.min(...ranks) };
        })
        .filter(({ rank }) => rank < 9)
        .sort((a, b) => a.rank - b.rank);
      list.append(...hits.map(({ option }) => rowOf(option)));
      if (hits.length === 0) {
        const none = document.createElement("p");
        none.role = "status";
        none.textContent = select.dataset.picker ?? "";
        popup.replaceChildren(list, none);
        setActive(null);
        return;
      }
    } else {
      for (const child of select.children) {
        if (child instanceof HTMLOptionElement) list.append(rowOf(child));
        if (child instanceof HTMLOptGroupElement) {
          const group = document.createElement("div");
          group.role = "group";
          group.ariaLabel = child.label;
          const title = document.createElement("p");
          title.ariaHidden = "true";
          title.textContent = child.label;
          group.append(
            title,
            ...[...child.children].map((option) => rowOf(option as HTMLOptionElement)),
          );
          list.append(group);
        }
      }
    }
    const hint = document.createElement("p");
    hint.className = "picker-hint";
    hint.textContent = select.dataset.pickerHint ?? "";
    popup.replaceChildren(...(typed.trim() ? [list] : [hint, list]));
    const rows = list.querySelectorAll<HTMLElement>("[role=option]");
    const chosen = list.querySelector<HTMLElement>("[aria-selected=true]");
    setActive(typed.trim() ? rows[0] : chosen);
  }

  /** Puts the list where the screen has more room. The keyboard of a phone takes a part of the screen. */
  function place() {
    if (!popup) return;
    const box = field.getBoundingClientRect();
    const seen = window.visualViewport;
    const top = seen?.offsetTop ?? 0;
    const bottom = top + (seen?.height ?? window.innerHeight);
    const [above, below] = [box.top - top - 2 * GAP, bottom - box.bottom - 2 * GAP];
    const up = below < 220 && above > below;
    popup.style.maxHeight = `${Math.min(TALLEST, up ? above : below)}px`;
    popup.style.minWidth = `${box.width}px`;
    popup.style.left = `${Math.max(GAP, Math.min(box.left, document.documentElement.clientWidth - popup.offsetWidth - 2 * GAP))}px`;
    popup.style.top = `${up ? box.top - GAP - popup.offsetHeight : box.bottom + GAP}px`;
  }

  function open(typed = "") {
    if (!popup) {
      popup = document.createElement("div");
      popup.className = "picker";
      popup.popover = "manual";
      // A press on the list must not take the focus from the field.
      popup.addEventListener("mousedown", (event) => event.preventDefault());
      popup.addEventListener("click", (event) => {
        const row = (event.target as Element).closest<HTMLElement>("[role=option]");
        if (row) choose(row);
      });
      document.body.append(popup);
      popup.showPopover();
      field.ariaExpanded = "true";
      field.setAttribute("aria-controls", `${id}-list`);
      window.addEventListener("scroll", place, { capture: true, passive: true });
      window.visualViewport?.addEventListener("resize", place);
    }
    fill(typed);
    place();
    // The list has its height now, so the chosen row can stand in the middle.
    if (!typed.trim() && list && active) {
      list.scrollTop = active.offsetTop - (list.clientHeight - active.offsetHeight) / 2;
    }
  }

  function close() {
    window.removeEventListener("scroll", place, { capture: true });
    window.visualViewport?.removeEventListener("resize", place);
    popup?.remove();
    popup = null;
    list = null;
    setActive(null);
    field.ariaExpanded = "false";
    field.removeAttribute("aria-controls");
    showName();
  }

  function choose(row: HTMLElement) {
    const value = row.dataset.value ?? "";
    const changed = value !== select.value;
    select.value = value;
    close();
    // The keyboard of a phone covers the answer.
    if (matchMedia("(pointer: coarse)").matches) field.blur();
    if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  field.addEventListener("click", (event) => {
    if (popup) {
      if (event.offsetX > field.clientWidth - ARROW) close();
      return;
    }
    open();
    field.select();
  });
  field.addEventListener("input", () => {
    field.size = Math.max(field.value.length, 4);
    open(field.value);
  });
  // The field sits inside forms that listen to `change`. Only the select sends it.
  field.addEventListener("change", (event) => event.stopPropagation());
  field.addEventListener("blur", close);
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (active) choose(active);
      else if (!popup) open();
    } else if (event.key in STEPS) {
      event.preventDefault();
      if (!popup) return open();
      const rows = [...popup.querySelectorAll<HTMLElement>("[role=option]")];
      if (rows.length === 0) return;
      const next = (active ? rows.indexOf(active) : -1) + STEPS[event.key];
      setActive(rows[Math.max(0, Math.min(next, rows.length - 1))]);
    } else if (event.key === "Escape" && popup) {
      event.preventDefault();
      close();
      field.select();
    } else if (event.key === "Tab" && active && field.value !== select.selectedOptions[0].text) {
      choose(active);
    }
  });
  select.addEventListener("picked", showName);
  showName();
}

document.addEventListener("astro:page-load", () => {
  for (const select of document.querySelectorAll<HTMLSelectElement>(
    "select[data-picker]:not([hidden])",
  ))
    addPicker(select);
});
