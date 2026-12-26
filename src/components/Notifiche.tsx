"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { EV_APRI_AVVISI, EV_AVVISI_APERTI, diNonLetti } from "@/lib/avvisi";
import { contoAvvisi, staInCima } from "@/domain/notifiche";
import Link from "next/link";
import { segnaLetta } from "@/app/(app)/notifiche/actions";

export type Notifica = { id: string; titolo: string; testo: string; href: string | null; etichetta: string | null };

/** Un testo che di sicuro non sta in una riga: ha un a capo o è lungo. Sotto questa misura «Leggi tutto» non serve. */
const lungo = (testo: string) => testo.includes("\n") || testo.length > 60;

/**
 * Avvisi personali non ancora letti: una fascia in cima alla pagina, finché non si preme "Ho letto".
 * È una riga sola, sul telefono (giro del 18/12/2026: occupava un quarto dello schermo in ogni pagina) e dal
 * 20/12/2026 anche sul computer (titolare: «troppa roba tutta insieme… ordine ed essenzialità»: tre avvisi in fila
 * spingevano la pagina fuori dallo schermo): titolo, l'inizio del testo, quanti altri ce ne sono e «Ho letto»;
 * toccando il titolo si aprono tutti per intero. Dal 26/12/2026 sul telefono il titolo sta su due righe e accanto c'è cosa fare
 * («Apri il file»): «Ho letto» sta nell'avviso aperto, o nella riga se non c'è altro da fare.
 * Arrivano dal più recente, pochi alla volta: `totale` è quanti sono davvero i non letti, compresi i più vecchi che qui non
 * ci sono ancora (compaiono man mano che si chiudono gli altri).
 * Un avviso che non sta in cima a questa pagina (`staInCima`) si conta lo stesso e si legge aprendo la campanella in alto.
 */
export function Notifiche({ notifiche, totale }: { notifiche: Notifica[]; totale: number }) {
  const [chiuse, setChiuse] = useState<string[]>([]);
  const [aperto, setAperto] = useState(false);
  const [estese, setEstese] = useState<string[]>([]);
  const [, avvia] = useTransition();
  const aperte = notifiche.filter((n) => !chiuse.includes(n.id));
  const { nonLetti, piuVecchi } = contoAvvisi(notifiche, chiuse, totale);
  const percorso = usePathname();
  const riquadro = useRef<HTMLDivElement>(null);
  const inCima = aperte.filter((n) => staInCima(n, percorso));
  useEffect(() => { diNonLetti(nonLetti); }, [nonLetti]);
  useEffect(() => { window.dispatchEvent(new CustomEvent(EV_AVVISI_APERTI, { detail: aperto })); }, [aperto]);
  useEffect(() => { setAperto(false); }, [percorso]);
  useEffect(() => {
    const apri = () => { const giu = window.scrollY > 80; setAperto((x) => !x || giu); window.scrollTo({ top: 0 }); requestAnimationFrame(() => riquadro.current?.focus({ preventScroll: true })); };
    window.addEventListener(EV_APRI_AVVISI, apri);
    return () => window.removeEventListener(EV_APRI_AVVISI, apri);
  }, []);
  if (!aperte.length || (!aperto && !inCima.length)) return null;
  const chiudi = (id: string) => { setChiuse((x) => [...x, id]); avvia(() => { void segnaLetta(id); }); };
  const prima = inCima[0], altri = nonLetti - 1;
  return (
    <div ref={riquadro} tabIndex={-1} className="mb-4 outline-none print:hidden sm:mb-6" role="region" aria-label="Avvisi per te">
      {/* una riga */}
      {!aperto && prima && (
        <div className="flex items-center gap-2 rounded-control border border-brand bg-brand-light pl-3 pr-1">
          <button type="button" aria-expanded={false} onClick={() => setAperto(true)} className="flex min-h-[44px] min-w-0 flex-1 items-center gap-1.5 text-left">
            <span className="text-sm font-semibold text-brand max-sm:line-clamp-2 sm:shrink-0 sm:truncate">{prima.titolo}</span>
            <span className="hidden min-w-0 truncate text-sm text-ink-muted sm:inline">{prima.testo.split("\n")[0]}</span>
            {altri > 0 && <span className="shrink-0 rounded-full bg-brand px-1.5 text-xs font-semibold leading-5 text-white" aria-label={altri === 1 ? "e un altro avviso" : `e altri ${altri} avvisi`}>+{altri}</span>}
            <span aria-hidden className="shrink-0 text-xs text-brand">▾</span>
            <span className="sr-only">Tocca per leggere tutto</span>
          </button>
          {prima.href && <Link href={prima.href} className="shrink-0 rounded-control px-3 text-sm font-semibold text-brand underline-offset-2 hover:underline max-sm:max-w-[45%] max-sm:text-right max-sm:underline" onClick={() => chiudi(prima.id)}>{prima.etichetta || "Apri"}</Link>}
          <button type="button" className={`min-h-[44px] shrink-0 rounded-control px-3 text-sm font-semibold text-brand underline-offset-2 hover:underline ${prima.href ? "max-sm:hidden" : ""}`} onClick={() => chiudi(prima.id)}>Ho letto</button>
        </div>
      )}
      <div className={`${aperto ? "flex" : "hidden"} flex-col gap-2`}>
        <button type="button" aria-expanded onClick={() => setAperto(false)} className="min-h-[44px] self-end px-1 text-xs font-semibold text-brand">Richiudi <span aria-hidden>▴</span></button>
        {aperte.map((n) => {
          const tutto = aperto || estese.includes(n.id) || !lungo(n.testo);
          return (
            <div key={n.id} className="flex flex-col gap-x-4 gap-y-2 rounded-control border border-brand bg-brand-light px-4 py-2.5 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-brand">{n.titolo}</p>
                <div className={`mt-0.5 text-sm ${tutto ? "" : "flex items-baseline gap-2"}`}>
                  <p className={tutto ? "whitespace-pre-line" : "min-w-0 truncate"}>{tutto ? n.testo : n.testo.split("\n")[0]}</p>
                  {lungo(n.testo) && !aperto && (
                    <button type="button" aria-expanded={tutto} className={`shrink-0 text-xs font-semibold text-brand hover:underline ${tutto ? "mt-1" : ""}`}
                      onClick={() => setEstese((x) => (x.includes(n.id) ? x.filter((y) => y !== n.id) : [...x, n.id]))}>{tutto ? "Riduci" : "Leggi tutto"}</button>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {n.href && <Link href={n.href} className="btn-secondary border-brand text-sm text-brand" onClick={() => chiudi(n.id)}>{n.etichetta || "Apri"}</Link>}
                <button type="button" className="btn-secondary text-sm" onClick={() => chiudi(n.id)}>Ho letto</button>
              </div>
            </div>
          );
        })}
        {piuVecchi > 0 && <p className="px-1 text-sm text-ink-muted">{piuVecchi === 1 ? "E un altro più vecchio: compare quando premi «Ho letto»." : `E altri ${piuVecchi} più vecchi: compaiono man mano che premi «Ho letto».`}</p>}
      </div>
    </div>
  );
}
