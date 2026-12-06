"use client";

import { useEffect } from "react";
import { etichetteColonne } from "@/domain/tabelleMobile";

const STRETTO = "(max-width: 639px)";
/** Testo dell'intestazione senza la "i" delle spiegazioni e senza le frecce dell'ordinamento. */
const testo = (el: Element) => {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('[role="tooltip"], [role="button"], button > svg, .sr-only').forEach((x) => x.remove());
  return (c.textContent ?? "").replace(/[↑↓▲▼⇅]/g, "").replace(/\s+/g, " ").trim();
};

function etichetta(t: HTMLTableElement, mobile: boolean) {
  // tabelle dentro tabelle: ognuna con le sue righe
  const dirette = <T extends Element>(sel: string) => [...t.querySelectorAll<T>(sel)].filter((x) => x.closest("table") === t);
  const testa = dirette<HTMLTableRowElement>("thead > tr").map((tr) => [...tr.children].map((th) => ({ testo: testo(th), colSpan: (th as HTMLTableCellElement).colSpan, rowSpan: (th as HTMLTableCellElement).rowSpan })));
  const et = etichetteColonne(testa);
  const ruolo = (el: Element, r: string) => { if (mobile) { if (!el.hasAttribute("role")) { el.setAttribute("role", r); el.setAttribute("data-ruolo-mobile", ""); } } else if (el.hasAttribute("data-ruolo-mobile")) { el.removeAttribute("role"); el.removeAttribute("data-ruolo-mobile"); } };
  ruolo(t, "table");
  for (const g of dirette("thead, tbody, tfoot")) ruolo(g, "rowgroup");
  for (const tr of dirette<HTMLTableRowElement>("tbody > tr, tfoot > tr")) {
    ruolo(tr, "row");
    let c = 0;
    for (const td of [...tr.children] as HTMLTableCellElement[]) {
      const e = et[c] ?? "";
      if (td.getAttribute("data-label") !== e) td.setAttribute("data-label", e);
      ruolo(td, "cell");
      c += Math.max(1, td.colSpan || 1);
    }
  }
}

/**
 * Mette su ogni cella il nome della sua colonna (data-label), che su telefono il CSS mostra accanto al valore.
 * Segue le tabelle che cambiano dopo il caricamento (filtri, ordinamenti, pagine nuove).
 */
export function TabelleMobile() {
  useEffect(() => {
    const mq = window.matchMedia(STRETTO);
    let attesa: ReturnType<typeof setTimeout> | null = null;
    const passa = () => {
      attesa = null;
      // su schermo largo le etichette non servono: si tolgono solo i ruoli messi per il telefono
      for (const t of document.querySelectorAll<HTMLTableElement>('main table:not([data-tabella="larga"])')) if (mq.matches || t.hasAttribute("data-ruolo-mobile")) etichetta(t, mq.matches);
    };
    const chiedi = () => { if (attesa === null) attesa = setTimeout(passa, 80); };
    passa();
    const oss = new MutationObserver(chiedi);
    oss.observe(document.body, { childList: true, subtree: true });
    mq.addEventListener("change", chiedi);
    return () => { oss.disconnect(); mq.removeEventListener("change", chiedi); if (attesa !== null) clearTimeout(attesa); };
  }, []);
  return null;
}
