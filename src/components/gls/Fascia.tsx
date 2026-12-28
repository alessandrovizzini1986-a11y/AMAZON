import { COLORI } from "@/components/panoramica/colori";
import { NOME_TRATTO, TRATTI, hhmm, trattiDella, type GiornataTipo, type Tratto } from "@/domain/gls/giornataTipo";

const COLORE: Record<Tratto, string> = { carico: COLORI.grigio, viaggio: COLORI.giallo, consegne: COLORI.blu, ritiri: COLORI.arancio, rientro: COLORI.acqua, chiusura: "#8792a2" };

/** La fascia oraria di una giornata tipo: sopra carico → viaggio → consegne → rientro → chiusura, sotto i ritiri (che si fanno mentre si consegna). */
export function Fascia({ t, da, a, nome }: { t: GiornataTipo; da: number; a: number; /** di chi è: un tipo di mezzo, un autista */ nome: string }) {
  const tratti = trattiDella(t), x = (m: number) => `${((m - da) / (a - da)) * 100}%`, w = (p: { da: number; a: number }) => `${((p.a - p.da) / (a - da)) * 100}%`;
  if (!tratti.length) return <p className="text-sm text-ink-muted">Per {nome} non ci sono orari da disegnare.</p>;
  return (
    <div role="img" aria-label={`${nome}: ${tratti.map((p) => `${NOME_TRATTO[p.tratto].toLowerCase()} dalle ${hhmm(p.da)} alle ${hhmm(p.a)}`).join(", ")}`}>
      <div className="relative h-5 rounded-sm bg-surface">{tratti.filter((p) => p.tratto !== "ritiri").map((p) => <span key={p.tratto} title={`${NOME_TRATTO[p.tratto]}: ${hhmm(p.da)}–${hhmm(p.a)}`} className="absolute inset-y-0 border-r-2 border-white" style={{ left: x(p.da), width: w(p), background: COLORE[p.tratto] }} />)}</div>
      <div className="relative mt-0.5 h-2.5 rounded-sm bg-surface">{tratti.filter((p) => p.tratto === "ritiri").map((p) => <span key={p.tratto} title={`Ritiri: ${hhmm(p.da)}–${hhmm(p.a)}`} className="absolute inset-y-0 rounded-sm" style={{ left: x(p.da), width: w(p), background: COLORE.ritiri }} />)}</div>
    </div>
  );
}

export function LegendaFascia() {
  return <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">{TRATTI.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-2.5 w-4 rounded-sm" style={{ background: COLORE[k] }} />{NOME_TRATTO[k]}</span>)}</div>;
}
/** Le ore sotto le fasce. */
export function OreFascia({ da, a }: { da: number; a: number }) {
  return <div className="relative h-4 text-[11px] text-ink-muted">{Array.from({ length: (a - da) / 60 + 1 }, (_, i) => da + i * 60).map((m, i) => <span key={m} className={`absolute -translate-x-1/2 ${i % 2 ? "hidden sm:inline" : ""}`} style={{ left: `${((m - da) / (a - da)) * 100}%` }}>{String(m / 60).padStart(2, "0")}</span>)}</div>;
}
/** Da che ora a che ora si disegna: ore intere, con un po' d'aria. */
export function estremi(tipi: readonly (GiornataTipo | null)[], altri: readonly (number | null)[] = []): { da: number; a: number } {
  const t = tipi.flatMap((x) => (x ? trattiDella(x) : [])), v = [...t.flatMap((p) => [p.da, p.a]), ...altri.filter((x): x is number => x !== null)];
  return v.length ? { da: Math.floor((Math.min(...v) - 20) / 60) * 60, a: Math.ceil((Math.max(...v) + 20) / 60) * 60 } : { da: 480, a: 1140 };
}
