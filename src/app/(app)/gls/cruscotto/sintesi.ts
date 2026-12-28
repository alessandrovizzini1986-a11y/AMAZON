import type { CruscottoGls } from "@/lib/gls/autistiKpi";
import { NOME_VERSO, quota, senzaMotivo, type Resa, type RigaAutista, type Verso, type Volumi } from "@/domain/gls/autistiKpi";
import type { Conteggi } from "@/domain/gls/motivi";

/** Le frasi del cruscotto GLS e della scheda di un autista: prima la risposta, poi il perché (docs/ux-guida/CARTA_TESTI.md). */
const n = (x: number, d = 0) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
export const num = (x: number | null | undefined, d = 0) => (x === null || x === undefined ? "—" : n(x, d));
export const pct = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${n(x * 100, 1)}%`);
/** «1,2 punti in più», «0,4 punti in meno», «uguale». */
export function punti(ora: number | null, prima: number | null): string | null {
  if (ora === null || prima === null) return null;
  const d = Math.round((ora - prima) * 1000) / 10;
  return d === 0 ? "uguale" : `${n(Math.abs(d), 1)} ${Math.abs(d) === 1 ? "punto" : "punti"} in ${d > 0 ? "più" : "meno"}`;
}
export const corta = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
export const giornate = (k: number) => (k === 1 ? "una giornata" : `${n(k)} giornate`);
/** «91,7 pacchi su 100»: senza articolo davanti al numero (carta dei testi, regola 11). */
export const su100 = (x: number | null) => (x === null ? "—" : `${n(x * 100, 1)} pacchi su 100`);
/** «154 in più», «80 in meno»: pacchi riportati rispetto a chi guida lo stesso mezzo. */
export const rispettoAltri = (x: number) => { const y = Math.round(x); return y === 0 ? "come gli altri" : `${n(Math.abs(y))} in ${y > 0 ? "più" : "meno"}`; };
const PRIMA = (sett: number) => `delle ${sett} settimane prima`;
/** Quanto è cambiata la resa, con il paragone: «1,2 punti in più delle 4 settimane prima». */
export const rispettoA = (ora: number | null, prima: number | null, sett: number) => { const p = punti(ora, prima); return p === null ? `non so com'era nelle ${sett} settimane prima` : p === "uguale" ? `come nelle ${sett} settimane prima` : `${p} ${PRIMA(sett)}`; };

export function rispostaCruscotto(c: Pick<CruscottoGls, "resaOra" | "resaPrima" | "verso">, sett: number): { tono: "ok" | "guarda" | "neutro"; testo: string } {
  const ora = su100(c.resaOra.resa), d = rispettoA(c.resaOra.resa, c.resaPrima.resa, sett);
  if (c.verso === "migliora") return { tono: "ok", testo: `Sì, stiamo migliorando. Consegniamo ${ora}: ${d}.` };
  if (c.verso === "peggiora") return { tono: "guarda", testo: `No, stiamo peggiorando. Consegniamo ${ora}: ${d}.` };
  if (c.verso === "pochi") return { tono: "neutro", testo: `Non lo so ancora: ho troppo pochi giorni per dirlo. Per ora consegniamo ${ora}.` };
  if (c.verso === "manca") return { tono: "neutro", testo: `Non lo so: delle ${sett} settimane prima ho troppo pochi giorni. Adesso consegniamo ${ora}.` };
  return { tono: "neutro", testo: `Siamo stabili. Consegniamo ${ora}: ${d}, dentro le solite oscillazioni.` };
}
export const quantiVerso = (righe: readonly Pick<RigaAutista, "verso">[]): Record<Verso, number> => righe.reduce((o, r) => ({ ...o, [r.verso]: o[r.verso] + 1 }), { migliora: 0, peggiora: 0, stabile: 0, pochi: 0, manca: 0 } as Record<Verso, number>);
export function fraseAutisti(righe: readonly Pick<RigaAutista, "verso">[]): string {
  const q = quantiVerso(righe);
  return `${q.migliora === 1 ? "Uno migliora" : `${q.migliora} migliorano`}, ${q.peggiora === 1 ? "uno peggiora" : `${q.peggiora} peggiorano`}, ${q.stabile} ${q.stabile === 1 ? "è stabile" : "sono stabili"}.${q.pochi + q.manca ? ` Di ${q.pochi + q.manca} non lo so: hanno poche giornate, adesso o nel periodo prima.` : ""}`;
}
/** Quanto pesano i peggiori sul totale dei pacchi riportati. */
export function fraseTop(top: readonly RigaAutista[], ora: Volumi): string {
  if (!top.length) return "Nessuno riporta indietro più pacchi degli altri.";
  const loro = top.reduce((s, r) => s + r.affidate - r.consegnate, 0), tutte = ora.affidate - ora.consegnate, p = quota(loro, tutte);
  return `${top.length === 1 ? "Un autista riporta" : `${top.length} autisti riportano`} indietro ${n(loro)} pacchi, su ${n(tutte)} non consegnati da tutti (${n((p ?? 0) * 100)}%).`;
}
export const quantiSenzaMotivo = (m: Conteggi): number => senzaMotivo(m) ?? 0;

export function rispostaAutista(nome: string, r: RigaAutista | null, resaAltri: number | null, sett: number, mezzoNoto = true): { tono: "ok" | "guarda" | "neutro"; testo: string } {
  if (!r) return { tono: "neutro", testo: `${nome} non risulta in giro nelle ultime ${sett} settimane. Sotto trovi com'era andata prima.` };
  const testa = r.verso === "migliora" ? "Sì, migliora." : r.verso === "peggiora" ? "No, peggiora." : r.verso === "stabile" ? "È stabile." : r.verso === "manca" ? `Non lo so: nelle ${sett} settimane prima ha lavorato troppo poco per fare il confronto.` : `Non lo so ancora: ha solo ${giornate(r.giornate)}.`;
  const confronto = r.primaResa === null || r.verso === "manca" ? "" : `: ${rispettoA(r.resa, r.primaResa, sett)}`, altri = resaAltri === null || r.resa === null ? "" : mezzoNoto ? ` Chi guida lo stesso mezzo ne consegna ${n(resaAltri * 100, 1)}.` : ` Non so che mezzo guida: tutti insieme ne consegnano ${n(resaAltri * 100, 1)}.`;
  return { tono: r.verso === "migliora" ? "ok" : r.verso === "peggiora" ? "guarda" : "neutro", testo: `${testa} Consegna ${su100(r.resa)}${confronto}.${altri}` };
}
export const scrittaVerso = (v: Verso) => `${NOME_VERSO[v].segno} ${NOME_VERSO[v].nome}`;
/** «Un paio di minuti dopo» non serve: si scrive il numero. Positivo = la orario rilevato è più tardi del log. */
export const scartoScritto = (m: number | null) => (m === null ? "—" : m === 0 ? "uguale" : `${n(Math.abs(m))} min ${m > 0 ? "dopo" : "prima"}`);
export const classeVerso: Record<Verso, string> = { migliora: "text-ok", peggiora: "text-danger", stabile: "text-ink-muted", pochi: "text-ink-muted", manca: "text-ink-muted" };
export type { Resa };
