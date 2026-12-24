"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { etichetteColonne } from "@/domain/tabelleMobile";
import { coppieTotale, eTotale, righeDiTotale, totaleNascosto, versoIlTotale } from "@/domain/totaleVisibile";

/** Testo di una cella senza la "i" delle spiegazioni, le frecce dell'ordinamento e le percentuali piccole (come TabelleMobile). */
const testo = (el: Element) => {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('[role="tooltip"], [role="button"], button > svg, .sr-only, [data-quota]').forEach((x) => x.remove());
  return (c.textContent ?? "").replace(/[↑↓▲▼⇅]/g, "").replace(/\s+/g, " ").trim();
};

/** Le righe di totale di una tabella: tutte quelle del tfoot (Amazon e GLS sono due), altrimenti l'ultima del tbody se comincia con «Totale». */
function righeTotale(t: HTMLTableElement): HTMLTableRowElement[] {
  const piede = [...(t.tFoot?.rows ?? [])], del = righeDiTotale(piede.map((r) => testo(r.cells[0] ?? r))).map((i) => piede[i]);
  if (del.length) return del;
  const corpo = t.tBodies[t.tBodies.length - 1]?.rows, r = corpo?.[corpo.length - 1];
  return r?.cells[0] && eTotale(testo(r.cells[0])) ? [r] : [];
}

/** Il riquadro che scorre in verticale in cui sta la tabella (elenchi con un'altezza massima); null = scorre solo la pagina. */
function riquadroDi(t: HTMLElement): HTMLElement | null {
  for (let x = t.parentElement; x && x.tagName !== "MAIN"; x = x.parentElement)
    if (x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY)) return x;
  return null;
}

type Riga = { etichetta: string; coppie: { colonna: string; valore: string }[] };
type Striscia = { righe: Riga[]; riga: HTMLTableRowElement };

/**
 * Totale sempre visibile: mentre scorri una tabella lunga, se la sua riga «Totale» è più giù dello schermo compare in
 * basso una striscia con i valori del totale; toccandola si va alla riga. Vale per tutte le tabelle del sito con una
 * riga «Totale» in fondo (richiesta del titolare, 15/12/2026). Non cambia le tabelle. Con Amazon e GLS le righe sono due.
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
        // `data-senza-striscia`: una tabella piccola che ha già il suo totale in testa (il widget delle rotte di «In breve»)
        // una tabella dentro una sezione chiusa non si vede: il suo totale non deve comparire in basso (20/12/2026)
        if (t.offsetParent === null || t.dataset.senzaStriscia !== undefined || t.closest("details:not([open])")) continue;
        const bt = t.getBoundingClientRect();
        if (bt.top > basso || bt.bottom < 0) continue;
        const righe = righeTotale(t);
        if (!righe.length || !totaleNascosto({ tabella: bt, totale: righe[0].getBoundingClientRect(), riquadro: riquadroDi(t)?.getBoundingClientRect(), basso })) continue;
        // la tabella è sullo schermo ma il suo totale non si vede ancora: è lei
        const testa = [...(t.tHead?.rows ?? [])].map((tr) => [...tr.cells].map((th) => ({ testo: testo(th), colSpan: th.colSpan, rowSpan: th.rowSpan })));
        const et = etichetteColonne(testa);
        const totali = righe.map((r) => ({ etichetta: testo(r.cells[0]), coppie: coppieTotale(et, [...r.cells].map((td) => ({ testo: testo(td), colSpan: td.colSpan }))) })).filter((x) => x.coppie.length);
        if (totali.length) { setS({ righe: totali, riga: righe[0] }); return; }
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
      // la riga di adesso (la tabella può essere stata ridisegnata); se sta in un riquadro che scorre si scorre prima quello, poi la pagina
      const r = s.riga.isConnected ? s.riga : null;
      if (r) {
        const q = riquadroDi(r), bq = q?.getBoundingClientRect();
        const v = versoIlTotale({ totale: r.getBoundingClientRect(), riquadro: q && bq ? { top: bq.top, altezza: q.clientHeight, scroll: q.scrollTop, scrollMax: q.scrollHeight - q.clientHeight } : null, pagina: { scroll: window.scrollY, altezza: window.innerHeight } });
        if (q && v.riquadro !== null) q.scrollTop = v.riquadro;
        window.scrollTo({ top: v.pagina, behavior: "smooth" });
        // sul telefono le schede lontane si disegnano solo passandoci sopra (content-visibility) e la pagina cambia altezza mentre
        // scorre: se all'arrivo la riga non è in vista ci si riporta, a meno che chi legge non abbia già toccato lo schermo
        let toccato = false;
        for (const e of ["wheel", "touchstart", "keydown"]) window.addEventListener(e, () => { toccato = true; }, { once: true, passive: true });
        const arrivo = (prima: number, giri: number) => setTimeout(() => {
          if (toccato || !r.isConnected) return;
          if (window.scrollY !== prima && giri < 20) { arrivo(window.scrollY, giri + 1); return; } // si sta ancora muovendo
          const y = r.getBoundingClientRect().top;
          if (y < 60 || y > window.innerHeight - 140) r.scrollIntoView({ block: "center" });
        }, 200);
        arrivo(-1, 0);
      }
      setS(null);
    }}
      className={`fixed left-2 right-16 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[15] flex flex-col gap-1.5 overflow-auto rounded-control border border-line bg-surface-raised px-3 py-2 text-left text-xs shadow-lg md:right-auto md:bottom-3 md:left-1/2 md:max-w-[min(1100px,90vw)] md:-translate-x-1/2 print:hidden ${s.righe.length > 1 ? "max-h-40" : "max-h-24"}`}
      aria-label={`${s.righe.map((r) => r.etichetta).join(", ")}: vai alla riga del totale`}>
      {s.righe.map((r, k) => (
        <span key={k} className={`flex items-start gap-x-3 ${s.righe.length > 1 ? "max-md:flex-col" : ""}`}>
          <b className="shrink-0 text-sm">{r.etichetta}</b>
          <span className="flex flex-wrap gap-x-4 gap-y-0.5">
            {r.coppie.slice(0, 12).map((c, i) => <span key={i} className="whitespace-nowrap"><span className="text-ink-muted">{c.colonna}:</span> <b className="font-mono">{c.valore}</b></span>)}
          </span>
        </span>
      ))}
    </button>
  );
}
