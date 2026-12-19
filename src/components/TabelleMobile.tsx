"use client";

import { useEffect } from "react";
import { etichetteColonne } from "@/domain/tabelleMobile";
import { quandoLibero } from "./quandoLibero";
import { daAccorciare, eRigaTotale, etichettaComando } from "@/domain/tabelleCorte";
import { accesa } from "./accesa";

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

/** Il punto a cui porta l'ancora dell'indirizzo, se c'è. */
function puntoAncora(): HTMLElement | null {
  if (location.hash.length < 2) return null;
  try { return document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return null; }
}

/**
 * Ogni quanto si riprova ad accorciare le tabelle il cui pezzo di pagina non è ancora acceso: fitto per i primi 3 secondi
 * (il pulsante arriva al più 120 ms dopo l'accensione), poi una volta al secondo. Un tentativo costa un evento per tabella.
 */
const RIPROVA_FITTA = 120, RIPROVE_FITTE = 25, RIPROVA_RADA = 1000;

/**
 * Tabelle lunghe: le prime righe e un pulsante «Mostra tutte le N righe» (regola in domain/tabelleCorte, righe nascoste dal
 * CSS con `data-corta`). Il pulsante sta in una <caption> in fondo alla tabella: React non la conosce e non la tocca.
 *
 * La <caption> è un elemento in più, e si aggiunge solo quando React ha già acceso quel pezzo di pagina (`accesa`): messa
 * prima, React trovava la tabella diversa da come l'aveva mandata il server e ridisegnava la pagina da capo (errore #418,
 * misurato il 19/12/2026: 59 caricamenti su 60 con un telefono lento, 0 su 60 aspettando). Fino ad allora la tabella
 * resta intera, senza attributi: righe nascoste e pulsante arrivano insieme.
 * Risponde "aspetta" (da riprovare tra poco), "accorciata" (appena fatto) o null.
 */
function accorcia(t: HTMLTableElement): "aspetta" | "accorciata" | null {
  const comando = t.querySelector<HTMLElement>(":scope > caption[data-corta-comando]");
  const corpo = t.tBodies.length === 1 ? t.tBodies[0] : null;
  const righe = corpo?.rows.length ?? 0;
  if (!corpo || t.hasAttribute("data-tabella-intera") || t.parentElement?.closest("table") || !daAccorciare(righe)) {
    if (comando) { comando.remove(); t.removeAttribute("data-corta"); t.removeAttribute("data-aperta"); }
    return null;
  }
  if (!comando && !accesa(t)) return "aspetta";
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
    // l'ancora dell'indirizzo porta a una riga di questa tabella: la tabella nasce aperta, così la riga resta in vista
    const punto = puntoAncora();
    if (punto && punto !== t && t.contains(punto)) t.setAttribute("data-aperta", "");
  }
  const aperta = t.hasAttribute("data-aperta"), scritta = etichettaComando(righe, aperta);
  if (b.textContent !== scritta) b.textContent = scritta;
  b.setAttribute("aria-expanded", String(aperta));
  return comando ? null : "accorciata";
}

/** L'indirizzo per cui l'ancora è già stata seguita: chi poi chiude la sezione a mano non se la vede riaprire al primo filtro. */
let ancoraSeguita: string | null = null;
/**
 * Riporta in vista il punto dell'ancora, finché l'utente non ha toccato la pagina: una tabella sopra che si accorcia più
 * tardi (il suo pezzo di pagina si è acceso dopo) lo sposta.
 */
let riporta: (() => void) | null = null;

/**
 * Un collegamento che porta a un punto dentro una sezione chiusa (o a una riga nascosta di una tabella lunga) la apre.
 * Una volta sola per indirizzo: si riprova finché il punto non c'è (contenuto che arriva dopo), poi basta.
 */
function apriAncora(ev?: Event) {
  if (location.hash.length < 2) return;
  if (!ev && ancoraSeguita === location.href) return;
  const el = puntoAncora();
  if (!el) return;
  ancoraSeguita = location.href;
  let dentro = false;
  for (let x: HTMLElement | null = el; x; x = x.parentElement) {
    if (x instanceof HTMLDetailsElement && !x.open) { x.open = true; dentro = true; }
    if (x instanceof HTMLTableElement && x.hasAttribute("data-corta") && !x.hasAttribute("data-aperta") && x !== el) { x.setAttribute("data-aperta", ""); dentro = true; }
  }
  // Si porta in vista subito e, se serve, ancora poco dopo: all'apertura della pagina il contenuto sopra arriva a pezzi e
  // la prima volta il punto può non essere ancora al suo posto. Chi intanto scorre o tocca la pagina non viene riportato lì.
  const prima = ev === undefined, punto = el;
  if (!dentro && !prima) return;
  let toccata = false;
  const ferma = () => { toccata = true; };
  for (const t of ["wheel", "touchstart", "keydown", "mousedown"]) window.addEventListener(t, ferma, { once: true, passive: true });
  const vai = () => { if (!toccata && punto.isConnected && Math.abs(punto.getBoundingClientRect().top) > 140) punto.scrollIntoView({ block: "start" }); };
  if (dentro) punto.scrollIntoView({ block: "start" });
  for (const ms of [350, 1200]) setTimeout(vai, ms);
  riporta = vai;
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
    let riprova: ReturnType<typeof setTimeout> | null = null, tentativi = 0;
    // le tabelle lunghe; quelle il cui pezzo di pagina non è ancora acceso si riprovano tra poco, finché ce ne sono
    const corte = () => {
      let aspetta = false, nuove = false;
      for (const t of document.querySelectorAll<HTMLTableElement>("main table")) {
        const esito = accorcia(t);
        if (esito === "aspetta") aspetta = true; else if (esito === "accorciata") nuove = true;
      }
      if (nuove) riporta?.();
      if (riprova !== null) { clearTimeout(riprova); riprova = null; }
      if (aspetta) riprova = setTimeout(() => { riprova = null; tentativi++; corte(); }, tentativi < RIPROVE_FITTE ? RIPROVA_FITTA : RIPROVA_RADA);
      else tentativi = 0;
    };
    const passa = async () => {
      attesa = null;
      const mio = ++giro;
      // prima le tabelle lunghe (anche quelle «larghe»): così il telefono etichetta lo stesso numero di righe
      tentativi = 0;
      corte();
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
    // un collegamento alla stessa ancora che è già nell'indirizzo non cambia niente: la sezione si riapre lo stesso
    const stessaAncora = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || !a.hash || a.hash !== location.hash || a.pathname !== location.pathname || a.search !== location.search) return;
      setTimeout(() => apriAncora(e), 0);
    };
    document.addEventListener("click", stessaAncora);
    // in stampa le sezioni chiuse si aprono (e dopo tornano com'erano): su carta non c'è niente da toccare
    const primaDiStampare = () => { for (const d of document.querySelectorAll<HTMLDetailsElement>("main details:not([open])")) { d.open = true; d.setAttribute("data-aperta-per-stampa", ""); } };
    const dopoLaStampa = () => { for (const d of document.querySelectorAll<HTMLDetailsElement>("main details[data-aperta-per-stampa]")) { d.open = false; d.removeAttribute("data-aperta-per-stampa"); } };
    window.addEventListener("beforeprint", primaDiStampare);
    window.addEventListener("afterprint", dopoLaStampa);
    return () => { giro++; annulla(); oss.disconnect(); mq.removeEventListener("change", chiedi); window.removeEventListener("hashchange", apriAncora); document.removeEventListener("click", stessaAncora); window.removeEventListener("beforeprint", primaDiStampare); window.removeEventListener("afterprint", dopoLaStampa); if (attesa !== null) clearTimeout(attesa); if (riprova !== null) clearTimeout(riprova); };
  }, []);
  return null;
}
