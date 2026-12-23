// The quick answers of the home page follow the choice of the visitor.
import { answerHtml, type Question, type QuickData } from "@/lib/quick-answers";

document.addEventListener("astro:page-load", () => {
  const source = document.querySelector("[data-quick-data]")?.textContent;
  if (!source) return;
  const data: QuickData = JSON.parse(source);
  for (const card of document.querySelectorAll<HTMLElement>("[data-ask]")) {
    const selects = [...card.querySelectorAll("select")];
    const answer = card.querySelector<HTMLElement>("[data-answer]");
    if (!answer) continue;
    const show = () => {
      const chosen = selects.map((select) => select.value);
      answer.innerHTML = answerHtml(card.dataset.ask as Question, chosen, data);
    };
    for (const select of selects) select.addEventListener("change", show);
    // A browser that goes back keeps the choice in the select, so the answer follows it.
    show();
  }
});
