import { giorniNelMese } from "@/domain/conto/economico";
import { stationIl, type PeriodoStation } from "@/domain/flotta/spostamenti";

/**
 * Costo mensile dei furgoni per noleggiatore, diviso tra appalto Amazon e GLS: è la tabella della mail
 * "Stima costi" di ogni mese. Regole decise da Alessandro: sostitutivi esclusi, ALD e ALD MT in una riga sola, i canoni
 * stimati dal sito si contano a parte (23/11/2026); e, dal 23/12/2026 (richiesta n. 11 del sito), il canone conta **in
 * proporzione ai giorni** in cui il mezzo è stato a noleggio nel mese: chi arriva o viene riconsegnato a metà mese paga
 * solo i suoi giorni. Prima valeva il canone intero di chi era in flotta nel momento in cui si guardava, e niente per chi
 * era già cessato. La proporzione è la stessa del Conto economico (`giorniNelMese`: giorni a noleggio ÷ giorni del mese).
 */
export type Appalto = "AMAZON" | "GLS";
export type RigaCosto = {
  appalto: Appalto; compagnia: string; mezzi: number | null; canone: number; stimati: number;
  /** mezzi contati solo per una parte del mese (arrivati o cessati nel mese) */
  parziali?: number;
  /** mezzi a noleggio nel mese senza un canone nella scheda: contati tra i mezzi, zero nel canone */
  senzaCanone?: number;
};
export type VeicoloCosto = { compagnia: string | null; canone: number | null; amazon: boolean; stimato: boolean; /** parte del mese a noleggio, da 0 a 1 (senza: tutto il mese) */ quota?: number };

/** Le date che dicono quando un mezzo è stato a noleggio (AAAA-MM-GG). `storia` = i periodi nelle station. */
export type DateMezzo = { dismesso: boolean; inizio: string | null; fine: string | null; storia: { da: string; a: string | null }[] };

/**
 * Da quando a quando un mezzo è a noleggio. Ingresso = la data più vecchia tra inizio del contratto e primo giorno in una
 * station (un contratto rinnovato a metà mese non fa sparire i giorni prima); senza date = da sempre.
 * Uscita: solo per un mezzo cessato, ed è il giorno in cui è uscito dall'ultima station (la data di cessazione scritta
 * dalla Lista Targhe); se la storia non c'è o è rimasta aperta vale la fine del contratto. Un cessato senza nessuna data
 * non si può contare: `noto` è false. Un mezzo in flotta non ha uscita: conta fino a fine mese, anche se la data di fine
 * contratto è passata (i contratti si prorogano).
 */
export function periodoNoleggio(v: DateMezzo): { da: string | null; a: string | null; noto: boolean } {
  const ingressi = [v.inizio, ...v.storia.map((p) => p.da)].filter((x): x is string => !!x).sort();
  const da = ingressi[0] ?? null;
  if (!v.dismesso) return { da, a: null, noto: true };
  const chiusa = v.storia.length > 0 && v.storia.every((p) => !!p.a);
  const a = chiusa ? v.storia.map((p) => p.a!).sort().at(-1)! : v.fine;
  return { da, a, noto: !!a };
}

/** La parte del mese (AAAA-MM) in cui il mezzo è stato a noleggio: da 0 (niente) a 1 (tutto il mese). */
export function quotaNelMese(mese: string, v: DateMezzo): number {
  const p = periodoNoleggio(v);
  if (!p.noto) return 0;
  const [y, m] = mese.split("-").map(Number), giorni = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return giorniNelMese(mese, p.da ?? "2000-01-01", p.a) / giorni;
}

/** Nome della compagnia come nella mail: ALD MT sta con ALD. */
export function compagniaMail(c: string | null | undefined): string {
  const t = (c ?? "").trim();
  if (!t) return "Senza compagnia";
  return /^ALD(\s|$)/i.test(t) ? "ALD" : t;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function splitCosti(veicoli: VeicoloCosto[]): RigaCosto[] {
  const m = new Map<string, RigaCosto>();
  for (const v of veicoli) {
    const quota = Math.max(0, Math.min(1, v.quota ?? 1));
    if (quota === 0) continue; // nel mese non è mai stato a noleggio
    const appalto: Appalto = v.amazon ? "AMAZON" : "GLS", compagnia = compagniaMail(v.compagnia), k = `${appalto}|${compagnia}`;
    const r = m.get(k) ?? { appalto, compagnia, mezzi: 0, canone: 0, stimati: 0, parziali: 0, senzaCanone: 0 };
    r.mezzi = (r.mezzi ?? 0) + 1; r.canone += (v.canone ?? 0) * quota; if (v.stimato) r.stimati++;
    if (quota < 1) r.parziali = (r.parziali ?? 0) + 1;
    if (!((v.canone ?? 0) > 0)) r.senzaCanone = (r.senzaCanone ?? 0) + 1;
    m.set(k, r);
  }
  return [...m.values()].map((r) => ({ ...r, canone: r2(r.canone) })).sort((a, b) => a.appalto.localeCompare(b.appalto) || b.canone - a.canone || a.compagnia.localeCompare(b.compagnia));
}

export type RigaConfronto = { compagnia: string; mezzi: number | null; canone: number; stimati: number; parziali: number; senzaCanone: number; prec: number | null; anno: number | null; dPrec: number | null; dAnno: number | null };
export type Confronto = { righe: RigaConfronto[]; totale: RigaConfronto };

/**
 * Tabella di un appalto con le differenze sul mese prima e sullo stesso mese dell'anno prima.
 * `prec` / `anno` = null se per quel mese non c'è nessun dato (la differenza resta vuota, non zero).
 * Una compagnia presente solo nel mese di confronto compare con canone 0.
 */
export function confronto(appalto: Appalto, mese: RigaCosto[], prec: RigaCosto[] | null, anno: RigaCosto[] | null): Confronto {
  const di = (rs: RigaCosto[] | null) => (rs ? new Map(rs.filter((r) => r.appalto === appalto).map((r) => [r.compagnia, r])) : null);
  const m = di(mese)!, p = di(prec), a = di(anno);
  const haDati = (x: Map<string, RigaCosto> | null) => !!x && x.size > 0;
  const nomi = [...new Set([...m.keys(), ...(p?.keys() ?? []), ...(a?.keys() ?? [])])];
  const righe = nomi.map((compagnia): RigaConfronto => {
    const c = m.get(compagnia), vp = haDati(p) ? p!.get(compagnia)?.canone ?? 0 : null, va = haDati(a) ? a!.get(compagnia)?.canone ?? 0 : null, canone = c?.canone ?? 0;
    return { compagnia, mezzi: c ? c.mezzi : 0, canone, stimati: c?.stimati ?? 0, parziali: c?.parziali ?? 0, senzaCanone: c?.senzaCanone ?? 0, prec: vp, anno: va, dPrec: vp === null ? null : r2(canone - vp), dAnno: va === null ? null : r2(canone - va) };
  }).filter((r) => r.canone !== 0 || (r.prec ?? 0) !== 0 || (r.anno ?? 0) !== 0).sort((x, y) => y.canone - x.canone || x.compagnia.localeCompare(y.compagnia));
  const somma = (f: (r: RigaConfronto) => number | null) => (righe.some((r) => f(r) === null) ? null : r2(righe.reduce((s, r) => s + (f(r) ?? 0), 0)));
  const canone = r2(righe.reduce((s, r) => s + r.canone, 0)), tp = haDati(p) ? somma((r) => r.prec) : null, ta = haDati(a) ? somma((r) => r.anno) : null;
  const mezzi = righe.some((r) => r.mezzi === null) ? null : righe.reduce((s, r) => s + (r.mezzi ?? 0), 0);
  return { righe, totale: { compagnia: "Totale", mezzi, canone, stimati: righe.reduce((s, r) => s + r.stimati, 0), parziali: righe.reduce((s, r) => s + r.parziali, 0), senzaCanone: righe.reduce((s, r) => s + r.senzaCanone, 0), prec: tp, anno: ta, dPrec: tp === null ? null : r2(canone - tp), dAnno: ta === null ? null : r2(canone - ta) } };
}

/**
 * Un mezzo nel mese, diviso tra i due appalti: per ogni giorno a noleggio conta la station in cui era quel giorno
 * (`periodi` = la storia delle station, già corretta con le note: `storiaConNote`). Un furgone passato da GLS ad Amazon a
 * metà mese costa a GLS fino al giorno dello spostamento e ad Amazon da lì in poi. Le due quote sommate danno la parte
 * del mese a noleggio (`quotaNelMese`).
 */
export function quotePerAppalto(mese: string, v: DateMezzo, periodi: readonly PeriodoStation[], stationAttuale: string, eAmazon: (station: string) => boolean): Record<Appalto, number> {
  const p = periodoNoleggio(v), out: Record<Appalto, number> = { AMAZON: 0, GLS: 0 };
  if (!p.noto) return out;
  const [y, m] = mese.split("-").map(Number), giorni = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let g = 1; g <= giorni; g++) {
    const d = `${mese}-${String(g).padStart(2, "0")}`;
    if ((p.da && d < p.da) || (p.a && d > p.a)) continue;
    out[eAmazon(stationIl(d, periodi, stationAttuale)) ? "AMAZON" : "GLS"]++;
  }
  // si contano i giorni interi e si divide alla fine: un mese intero dà 1 esatto, non 0,9999
  return { AMAZON: out.AMAZON / giorni, GLS: out.GLS / giorni };
}

export const mesePrima = (mese: string) => { const [y, m] = mese.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; };
export const annoPrima = (mese: string) => `${Number(mese.slice(0, 4)) - 1}${mese.slice(4)}`;
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const nomeMese = (mese: string) => `${MESI[Number(mese.slice(5)) - 1]} ${mese.slice(0, 4)}`;

const euroInteri = (v: number) => `${String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} €`;
type BloccoAppalto = { etichetta: string; dati: Pick<Confronto, "totale"> };
/** Il totale di ogni appalto, uno per uno: Amazon e GLS non si sommano mai. Un appalto senza niente nel mese non compare. */
export const totaliPerAppalto = (blocchi: readonly BloccoAppalto[]) =>
  blocchi.filter((b) => b.dati.totale.canone !== 0 || !!b.dati.totale.mezzi).map((b) => ({ nome: b.etichetta === "AMAZON" ? "Amazon" : b.etichetta, euro: euroInteri(b.dati.totale.canone) }));
/**
 * La risposta in testa alla tabella: «A dicembre 2026 i furgoni costano X per Amazon e Y per GLS.» «Costano» solo per il mese
 * in corso, che cambia ancora; null se per quel mese non c'è nessun dato (mancante non è zero).
 */
export function fraseCosti(x: { nome: string; corrente: boolean; fonte: "ADESSO" | "SITO" | "MAIL" | "NESSUNO"; blocchi: readonly BloccoAppalto[] }): string | null {
  const t = x.fonte === "NESSUNO" ? [] : totaliPerAppalto(x.blocchi);
  if (!t.length) return null;
  return `${/^a/i.test(x.nome) ? "Ad" : "A"} ${x.nome} i furgoni ${x.corrente ? "costano" : "sono costati"} ${t.map((v) => `${v.euro} per ${v.nome}`).join(" e ")}.`;
}
/** Il riassunto di «Come li conto», quando è chiuso: solo quello che c'è davvero in quel mese. */
export function riassuntoConteggio(x: { parziali: number; spostati: number; senzaCanone: number }): string {
  const v = [
    x.parziali > 0 && `${x.parziali} ${x.parziali === 1 ? "conta" : "contano"} solo in parte`,
    x.spostati > 0 && `${x.spostati} ${x.spostati === 1 ? "spostato" : "spostati"} tra GLS e Amazon`,
    x.senzaCanone > 0 && `${x.senzaCanone} senza canone`,
  ].filter(Boolean);
  return v.length ? v.join(" · ") : "ogni mezzo paga i giorni in cui è a noleggio";
}
