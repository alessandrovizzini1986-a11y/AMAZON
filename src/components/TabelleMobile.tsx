"use client";

import { useEffect } from "react";
import { etichetteColonne } from "@/domain/tabelleMobile";
import { quandoLibero } from "./quandoLibero";

const STRETTO = "(max-width: 639px)";
/** Testo dell'intestazione senza la "i" delle spiegazioni e senza le frecce dell'ordinamento. */
const testo = (el: Element) => {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('[role="tooltip"], [role="button"], button > svg, .sr-only').forEach((x) => x.remove());
  return (c.textContent ?? "").replace(/[↑↓▲▼⇅]/g, "").replace(/\s+/g, " ").trim();
};

/** Righe sistemate per volta: tra un gruppo e l'altro il telefono torna a rispondere a tocchi e scorrimento. */
const RIGHE_PER_VOLTA = 150;

/** Sistema una tabella a gruppi di righe. `ancora` dice se nel frattempo è partito un altro passaggio (questo si ferma). */
async function etichetta(t: HTMLTableElement, mobile: boolean, ancora: () => boolean) {
  // tabelle dentro tabelle: ognuna con le sue righe
  const dirette = <T extends Element>(sel: string) => [...t.querySelectorAll<T>(sel)].filter((x) => x.closest("table") === t);
  const testa = dirette<HTMLTableRowElement>("thead > tr").map((tr) => [...tr.children].map((th) => ({ testo: testo(th), colSpan: (th as HTMLTableCellElement).colSpan, rowSpan: (th as HTMLTableCellElement).rowSpan })));
  const et = etichetteColonne(testa);
  const ruolo = (el: Element, r: string) => { if (mobile) { if (!el.hasAttribute("role")) { el.setAttribute("role", r); el.setAttribute("data-ruolo-mobile", ""); } } else if (el.hasAttribute("data-ruolo-mobile")) { el.removeAttribute("role"); el.removeAttribute("data-ruolo-mobile"); } };
  ruolo(t, "table");
  for (const g of dirette("thead, tbody, tfoot")) ruolo(g, "rowgroup");
  const righe = dirette<HTMLTableRowElement>("tbody > tr, tfoot > tr");
  for (let i = 0; i < righe.length; i++) {
    if (i && i % RIGHE_PER_VOLTA === 0) { await new Promise((ok) => setTimeout(ok, 0)); if (!ancora()) return; }
    const tr = righe[i];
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
    let giro = 0;
    const passa = async () => {
      attesa = null;
      const mio = ++giro;
      // su schermo largo le etichette non servono: si tolgono solo i ruoli messi per il telefono
      for (const t of document.querySelectorAll<HTMLTableElement>('main table:not([data-tabella="larga"])')) {
        if (mio !== giro) return;
        if (mq.matches || t.hasAttribute("data-ruolo-mobile")) await etichetta(t, mq.matches, () => mio === giro);
      }
    };
    const chiedi = () => { if (attesa === null) attesa = setTimeout(passa, 80); };
    // il primo giro subito dopo l'apertura, non dentro: sul telefono lento la pagina compare prima
    const annulla = quandoLibero(() => { void passa(); }, 150);
    // solo le tabelle dentro <main>: le modifiche fuori (menu, avvisi, addobbi) non fanno ripartire il giro
    const oss = new MutationObserver(chiedi);
    oss.observe(document.querySelector("main") ?? document.body, { childList: true, subtree: true });
    mq.addEventListener("change", chiedi);
    return () => { giro++; annulla(); oss.disconnect(); mq.removeEventListener("change", chiedi); if (attesa !== null) clearTimeout(attesa); };
  }, []);
  return null;
}
