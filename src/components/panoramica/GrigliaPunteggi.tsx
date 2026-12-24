import Link from "next/link";
import type { Giudizio } from "@/domain/qualitaAmazon";

// i giudizi sono quelli di Amazon: il colore accompagna sempre il punteggio scritto e la legenda con le parole
const TINTA: Record<Giudizio, string> = { "Fantastic+": "bg-ok-soft text-ok", Fantastic: "bg-ok-soft text-ok", Great: "bg-info-soft text-info", Fair: "bg-warn-soft text-warn", Poor: "bg-danger-soft text-danger font-semibold" };
const sett = (w: string) => w.replace(/^\d{4}-W?/, "");
const n = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: x % 1 ? 1 : 0, maximumFractionDigits: x % 1 ? 1 : 0 });

/**
 * Il punteggio della scorecard di Amazon per station e settimana, con il colore del suo giudizio: la stessa griglia nella
 * panoramica di Amazon e in Qualità e sicurezza. `settimane` dalla più vecchia alla più recente. Quello che manca resta vuoto.
 * È fatta di riquadri e non è una tabella: sul telefono le tabelle diventano schede.
 */
export function GrigliaPunteggi({ settimane, stazioni, di, vai, qualitaFinoA, sicurezzaFinoA }: {
  settimane: string[]; stazioni: string[];
  di: (ds: string, settimana: string) => { punteggio: number | null; giudizio: Giudizio | null } | null;
  vai: (ds: string, settimana: string) => string;
  qualitaFinoA: string | null; sicurezzaFinoA: string | null;
}) {
  const soloSicurezza = (w: string) => !qualitaFinoA || w > qualitaFinoA;
  return (
    <>
      <div role="table" aria-label="Punteggio della scorecard per station e settimana" className="grid items-center gap-1 text-sm" style={{ gridTemplateColumns: `3.5rem repeat(${settimane.length}, minmax(1.7rem, 1fr))` }}>
        <div role="row" className="contents">
          <span role="columnheader" className="text-xs font-semibold uppercase tracking-wide text-ink-muted">DS</span>
          {settimane.map((w) => <span role="columnheader" key={w} className="text-center text-xs font-semibold text-ink-muted" title={soloSicurezza(w) ? "Solo sicurezza: la qualità non è ancora arrivata" : undefined}>{sett(w)}{soloSicurezza(w) ? "*" : ""}</span>)}
        </div>
        {stazioni.map((ds) => (
          <div role="row" key={ds} className="contents">
            <span role="rowheader" className="text-sm font-semibold text-ink">{ds}</span>
            {settimane.map((w) => {
              const x = di(ds, w), g = x?.giudizio ?? null, solo = soloSicurezza(w), p = x?.punteggio ?? null;
              return <span role="cell" key={w}><Link href={vai(ds, w)} title={`${ds}, settimana ${sett(w)}: ${p !== null ? `punteggio ${p.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}` : "punteggio non ancora dato"}${g ? `, ${g}` : ""}${solo ? " (solo sicurezza: la qualità non è ancora arrivata)" : ""}`} className={`flex h-8 items-center justify-center rounded-[5px] text-[13px] tabular-nums ${g ? TINTA[g] : "bg-surface-sunken text-ink-faint"} ${solo ? "opacity-60" : ""}`}>{p !== null ? n(p) : ""}</Link></span>;
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-ok-soft align-middle" />Fantastic o Fantastic+</span>
        <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-info-soft align-middle" />Great</span>
        <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-warn-soft align-middle" />Fair</span>
        <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-danger-soft align-middle" />Poor</span>
        <span><span className="mr-1 inline-block h-3 w-4 rounded-[3px] bg-surface-sunken align-middle" />non ancora dato</span>
      </p>
      <p className="mt-1 text-xs text-ink-muted">Qualità scaricata fino alla settimana {qualitaFinoA ? sett(qualitaFinoA) : "—"}, sicurezza fino alla {sicurezzaFinoA ? sett(sicurezzaFinoA) : "—"}.{settimane.some(soloSicurezza) ? " Le settimane con * hanno solo la sicurezza: punteggio e giudizio sono quelli della sicurezza, più chiari finché non arriva la qualità." : ""}</p>
    </>
  );
}
