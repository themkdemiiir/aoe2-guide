// The quick answers of the home page follow the choice of the visitor.
import { answerHtml, type Question, type QuickData } from "@/lib/quick-answers";
import { setPicked } from "./picker";

document.addEventListener("astro:page-load", () => {
  const source = document.querySelector("[data-quick-data]")?.textContent;
  if (!source) return;
  const data: QuickData = JSON.parse(source);
  for (const card of document.querySelectorAll<HTMLElement>("[data-ask]")) {
    const selects = [...card.querySelectorAll("select")];
    const answer = card.querySelector<HTMLElement>("[data-answer]");
    if (!answer) continue;
    // A visitor who opens an answer and comes back finds the question as it was.
    const key = `ask-${card.dataset.ask}`;
    const kept: string[] = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    selects.forEach((select, i) => {
      if ([...select.options].some((option) => option.value === kept[i]))
        setPicked(select, kept[i]);
    });
    const show = () => {
      const chosen = selects.map((select) => select.value);
      answer.innerHTML = answerHtml(card.dataset.ask as Question, chosen, data);
    };
    for (const select of selects) {
      select.addEventListener("change", () => {
        sessionStorage.setItem(key, JSON.stringify(selects.map((each) => each.value)));
        show();
      });
    }
    show();
  }
});
