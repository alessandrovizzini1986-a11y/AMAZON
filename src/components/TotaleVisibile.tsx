"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { etichetteColonne } from "@/domain/tabelleMobile";
import { coppieTotale, eTotale } from "@/domain/totaleVisibile";

/** Testo di una cella senza la "i" delle spiegazioni, le frecce dell'ordinamento e le percentuali piccole (come TabelleMobile). */
const testo = (el: Element) => {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('[role="tooltip"], [role="button"], button > svg, .sr-only, [data-quota]').forEach((x) => x.remove());
  return (c.textContent ?? "").replace(/[↑↓▲▼⇅]/g, "").replace(/\s+/g, " ").trim();
};

/** La riga del totale di una tabella: l'ultima del tfoot, altrimenti l'ultima del tbody se comincia con «Totale». */
function rigaTotale(t: HTMLTableElement): HTMLTableRowElement | null {
  const piede = t.tFoot?.rows;
  if (piede?.length) { const r = piede[piede.length - 1]; if (eTotale(testo(r.cells[0] ?? r))) return r; }
  const corpo = t.tBodies[t.tBodies.length - 1]?.rows;
  const r = corpo?.[corpo.length - 1];
  return r && r.cells[0] && eTotale(testo(r.cells[0])) ? r : null;
}

type Striscia = { etichetta: string; coppie: { colonna: string; valore: string }[]; riga: HTMLTableRowElement };

/**
 * Totale sempre visibile: mentre scorri una tabella lunga, se la sua riga «Totale» è più giù dello schermo compare in
 * basso una striscia con i valori del totale; toccandola si va alla riga. Vale per tutte le tabelle del sito con una
 * riga «Totale» in fondo (richiesta del titolare, 15/12/2026). Non cambia le tabelle.
 */
export function TotaleVisibile() {
  const pagina = usePathname();
  const [s, setS] = useState<Striscia | null>(null);
  useEffect(() => {
    let attesa = false;
    const giro = () => {
      attesa = false;
      const basso = window.innerHeight - (window.matchMedia("(max-width: 767px)").matches ? 140 : 70);
      for (const t of document.querySelectorAll<HTMLTableElement>("main table")) {
        const r = rigaTotale(t);
        // una tabella dentro una sezione chiusa non si vede: il suo totale non deve comparire in basso (20/12/2026)
        // `data-senza-striscia`: una tabella piccola che ha già il suo totale in testa (il widget delle rotte di «In breve»)
        if (!r || t.offsetParent === null || t.dataset.senzaStriscia !== undefined || t.closest("details:not([open])")) continue;
        const bt = t.getBoundingClientRect(), br = r.getBoundingClientRect();
        // la tabella è sullo schermo ma il suo totale è più giù: è lei
        if (bt.top < basso - 80 && bt.bottom > 120 && br.top > basso) {
          const testa = [...(t.tHead?.rows ?? [])].map((tr) => [...tr.cells].map((th) => ({ testo: testo(th), colSpan: th.colSpan, rowSpan: th.rowSpan })));
          const et = etichetteColonne(testa);
          const coppie = coppieTotale(et, [...r.cells].map((td) => ({ testo: testo(td), colSpan: td.colSpan })));
          if (coppie.length) { setS({ etichetta: testo(r.cells[0]), coppie, riga: r }); return; }
        }
      }
      setS(null);
    };
    const chiedi = () => { if (!attesa) { attesa = true; requestAnimationFrame(giro); } };
    chiedi();
    window.addEventListener("scroll", chiedi, { passive: true, capture: true });
    window.addEventListener("resize", chiedi);
    return () => { window.removeEventListener("scroll", chiedi, { capture: true }); window.removeEventListener("resize", chiedi); };
  }, [pagina]);
  if (!s) return null;
  return (
    <button type="button" onClick={() => {
      // la riga di adesso (la tabella può essere stata ridisegnata) e lo scorrimento della pagina, non del riquadro
      const r = s.riga.isConnected ? s.riga : null;
      if (r) window.scrollTo({ top: Math.max(0, r.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2), behavior: "smooth" });
      setS(null);
    }}
      className="fixed left-2 right-16 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[15] flex max-h-24 items-start gap-3 overflow-x-auto rounded-control border border-line bg-surface-raised px-3 py-2 text-left text-xs shadow-lg md:right-auto md:bottom-3 md:left-1/2 md:max-w-[min(1100px,90vw)] md:-translate-x-1/2 print:hidden"
      aria-label={`${s.etichetta}: vai alla riga del totale`}>
      <b className="shrink-0 text-sm">{s.etichetta}</b>
      <span className="flex flex-wrap gap-x-4 gap-y-0.5">
        {s.coppie.slice(0, 12).map((c, i) => <span key={i} className="whitespace-nowrap"><span className="text-ink-muted">{c.colonna}:</span> <b className="font-mono">{c.valore}</b></span>)}
      </span>
    </button>
  );
}
