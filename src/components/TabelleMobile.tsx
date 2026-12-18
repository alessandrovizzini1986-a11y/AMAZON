"use client";

import { useEffect } from "react";
import { etichetteColonne } from "@/domain/tabelleMobile";
import { quandoLibero } from "./quandoLibero";
import { daAccorciare, eRigaTotale, etichettaComando } from "@/domain/tabelleCorte";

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
 * Tabelle lunghe: le prime righe e un pulsante «Mostra tutte le N righe» (regola in domain/tabelleCorte, righe nascoste dal
 * CSS con `data-corta`). Il pulsante sta in una <caption> in fondo alla tabella: React non la conosce e non la tocca.
 */
function accorcia(t: HTMLTableElement) {
  const comando = t.querySelector<HTMLElement>(":scope > caption[data-corta-comando]");
  const corpo = t.tBodies.length === 1 ? t.tBodies[0] : null;
  const righe = corpo?.rows.length ?? 0;
  if (!corpo || t.hasAttribute("data-tabella-intera") || t.parentElement?.closest("table") || !daAccorciare(righe)) {
    if (comando) { comando.remove(); t.removeAttribute("data-corta"); t.removeAttribute("data-aperta"); }
    return;
  }
  const ultima = corpo.rows[righe - 1];
  if (eRigaTotale(ultima.cells[0]?.textContent ?? "")) { if (!ultima.hasAttribute("data-riga-totale")) ultima.setAttribute("data-riga-totale", ""); }
  if (t.getAttribute("data-corta") !== String(righe)) t.setAttribute("data-corta", String(righe));
  let b = comando?.querySelector("button") ?? null;
  if (!b) {
    const c = document.createElement("caption"); c.setAttribute("data-corta-comando", "");
    b = document.createElement("button"); b.type = "button"; b.className = "btn-secondary";
    const bottone = b;
    b.addEventListener("click", () => {
      const aperta = t.toggleAttribute("data-aperta");
      bottone.textContent = etichettaComando(Number(t.getAttribute("data-corta")), aperta); bottone.setAttribute("aria-expanded", String(aperta));
      if (!aperta) t.scrollIntoView({ block: "nearest" });
    });
    c.appendChild(b); t.appendChild(c);
  }
  const aperta = t.hasAttribute("data-aperta"), scritta = etichettaComando(righe, aperta);
  if (b.textContent !== scritta) b.textContent = scritta;
  b.setAttribute("aria-expanded", String(aperta));
}

/** Un collegamento che porta a un punto dentro una sezione chiusa (o a una riga nascosta di una tabella lunga) la apre. */
function apriAncora() {
  if (location.hash.length < 2) return;
  let el: HTMLElement | null = null;
  try { el = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return; }
  if (!el) return;
  let dentro = false;
  for (let x: HTMLElement | null = el; x; x = x.parentElement) {
    if (x instanceof HTMLDetailsElement && !x.open) { x.open = true; dentro = true; }
    if (x instanceof HTMLTableElement && x.hasAttribute("data-corta") && !x.hasAttribute("data-aperta") && x !== el) { x.setAttribute("data-aperta", ""); dentro = true; }
  }
  if (dentro) el.scrollIntoView({ block: "start" });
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
      // prima le tabelle lunghe (anche quelle «larghe»): così il telefono etichetta lo stesso numero di righe
      for (const t of document.querySelectorAll<HTMLTableElement>("main table")) accorcia(t);
      apriAncora();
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
    window.addEventListener("hashchange", apriAncora);
    return () => { giro++; annulla(); oss.disconnect(); mq.removeEventListener("change", chiedi); window.removeEventListener("hashchange", apriAncora); if (attesa !== null) clearTimeout(attesa); };
  }, []);
  return null;
}
