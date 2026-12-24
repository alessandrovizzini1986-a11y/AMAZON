import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { STATI_FUORI_FLOTTA } from "@/domain/flotta/stati";
import { annoPrima, confronto, mesePrima, nomeMese, quotePerAppalto, splitCosti, type Appalto, type Confronto, type RigaCosto } from "@/domain/flotta/costiMese";
import { lettoreStation, nelMese, periodiDelMezzo, storiaConNote } from "@/domain/flotta/spostamenti";

/** Mese di oggi a Roma (AAAA-MM). */
export const meseDiOggi = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }).slice(0, 7);

const giorno = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export type NotaNonUsata = { targa: string; station: string; nota: string };
export type CostiDelMese = {
  righe: RigaCosto[];
  /** mezzi passati da un appalto all'altro dentro il mese: contano in tutti e due, ognuno per i suoi giorni */
  spostati: number;
  /** di questi, quanti hanno il giorno dello spostamento preso dalla nota */
  spostatiDaNota: number;
  /** note di questo mese che parlano di uno spostamento tra GLS e Amazon e che il sito non ha potuto usare */
  nonUsate: NotaNonUsata[];
};

/**
 * Il costo del mese com'è adesso (di base il mese in corso): ogni mezzo conta per i giorni in cui è a noleggio nel mese e,
 * giorno per giorno, per l'appalto della station in cui era (`periodiDelMezzo`, la stessa regola del Conto economico e del
 * foglio F.O.). Dentro ci sono i mezzi in flotta (fino a fine mese) e quelli cessati nel mese, fino al giorno della
 * cessazione; i sostitutivi no. Un mezzo cessato senza nessuna data non si può contare.
 */
export async function costiDelMese(mese: string = meseDiOggi()): Promise<CostiDelMese> {
  const inizioMese = new Date(`${mese}-01T00:00:00Z`);
  const [veicoli, nonAmazon, stazioni] = await Promise.all([
    db.vehicle.findMany({
      // in flotta, oppure cessati con una data dentro il mese o dopo (gli altri cessati non hanno giorni nel mese)
      where: { stato: { not: "SOSTITUTIVO" }, OR: [{ stato: { not: "DISMESSO" } }, { contrattoDataFine: { gte: inizioMese } }, { stationHistory: { some: { toDate: { gte: inizioMese } } } }] },
      select: { targa: true, stato: true, leasingCompany: true, canoneMese: true, note: true, contrattoDataInizio: true, contrattoDataFine: true, station: { select: { code: true } }, stationHistory: { select: { fromDate: true, toDate: true, station: { select: { code: true } } } } },
    }),
    getConfigStringArray("appalto.nonAmazon.stationCodes"),
    db.station.findMany({ select: { code: true } }),
  ]);
  const stationDi = lettoreStation(stazioni.map((s) => s.code)), eAmazon = (st: string) => !nonAmazon.includes(st);
  let spostati = 0, spostatiDaNota = 0; const nonUsate: NotaNonUsata[] = [];
  const voci = veicoli.flatMap((v) => {
    const storia = v.stationHistory.map((h) => ({ station: h.station.code, da: giorno(h.fromDate)!, a: giorno(h.toDate) }));
    const letta = storiaConNote(storia, v.note, stationDi);
    const base = { compagnia: v.leasingCompany, canone: v.canoneMese === null ? null : Number(v.canoneMese), stimato: /canone stimato/i.test(v.note ?? "") };
    const quote = quotePerAppalto(mese, periodiDelMezzo({ stato: v.stato, compagnia: v.leasingCompany, canone: base.canone ?? 0, inizio: giorno(v.contrattoDataInizio), fine: giorno(v.contrattoDataFine), station: v.station.code, note: v.note, storia }, stationDi), eAmazon);
    if (quote.AMAZON > 0 && quote.GLS > 0) { spostati++; if (letta.usati.some((u) => u.dal.startsWith(mese))) spostatiDaNota++; }
    // una nota non usata interessa questa tabella solo se è di questo mese e parla di un passaggio tra i due appalti
    if (quote.AMAZON + quote.GLS > 0 && letta.nonUsati.some((x) => nelMese(x, mese) && eAmazon(x.prima) !== eAmazon(x.dopo ?? v.station.code))) nonUsate.push({ targa: v.targa, station: v.station.code, nota: (v.note ?? "").slice(0, 160) });
    return (["AMAZON", "GLS"] as const).filter((ap) => quote[ap] > 1e-9).map((ap) => ({ ...base, amazon: ap === "AMAZON", quota: Math.min(1, quote[ap]) }));
  });
  return { righe: splitCosti(voci), spostati, spostatiDaNota, nonUsate };
}
/** Solo le righe (per la fotografia del mese). */
export const costiDiAdesso = async (mese: string = meseDiOggi()): Promise<RigaCosto[]> => (await costiDelMese(mese)).righe;

/** Righe salvate di un mese (vuoto se non c'è storico). */
export async function costiSalvati(mese: string): Promise<RigaCosto[]> {
  try {
    return (await db.flottaCostoMese.findMany({ where: { mese } })).map((r) => ({ appalto: r.appalto as Appalto, compagnia: r.compagnia, mezzi: r.mezzi, canone: Number(r.canone), stimati: r.stimati, parziali: r.parziali, senzaCanone: r.senzaCanone }));
  } catch { return []; } // tabella non ancora creata su questo database
}

/**
 * Salva la fotografia del mese in corso: l'ultima scrittura del mese resta come storico.
 * Non tocca i mesi inseriti a mano (fonte MAIL) e non scrive se non è cambiato niente.
 */
export async function fotografaMese(mese: string, righe: RigaCosto[]): Promise<void> {
  try {
    const salvate = await db.flottaCostoMese.findMany({ where: { mese } });
    if (salvate.some((r) => r.fonte !== "SITO")) return;
    const firma = (rs: { appalto: string; compagnia: string; mezzi: number | null; canone: unknown; stimati: number; parziali?: number; senzaCanone?: number }[]) => rs.map((r) => `${r.appalto}|${r.compagnia}|${r.mezzi}|${Number(r.canone).toFixed(2)}|${r.stimati}|${r.parziali ?? 0}|${r.senzaCanone ?? 0}`).sort().join("\n");
    if (firma(salvate) === firma(righe)) return;
    await db.$transaction([db.flottaCostoMese.deleteMany({ where: { mese, fonte: "SITO" } }), db.flottaCostoMese.createMany({ data: righe.map((r) => ({ mese, ...r, parziali: r.parziali ?? 0, senzaCanone: r.senzaCanone ?? 0, fonte: "SITO" })) })]);
  } catch { /* lo storico non deve mai bloccare la pagina */ }
}

/** Da questo mese il canone conta in proporzione ai giorni (prima: canone intero di chi era in flotta). */
export const PRIMO_MESE_A_GIORNI = "2026-12";

export type SezioneCosti = {
  mese: string; nome: string; corrente: boolean; blocchi: { titolo: string; etichetta: string; dati: Confronto }[];
  fonte: "ADESSO" | "SITO" | "MAIL" | "NESSUNO"; precNome: string; annoNome: string; haStorico: boolean;
  /** il mese mostrato è contato in proporzione ai giorni; e quello di confronto? (se no, il confronto mescola due regole) */
  aGiorni: boolean; precAGiorni: boolean;
  spostati: number; spostatiDaNota: number; nonUsate: NotaNonUsata[];
};

/**
 * Tutto quello che serve alla tabella «Costo dei furgoni per noleggiatore», per le due pagine che la mostrano
 * (Situazione per stazione e Mezzi → Elenco dei furgoni → Costo per noleggiatore): stesso conto, stessa fotografia del mese.
 */
export async function sezioneCosti(meseChiesto: string | undefined): Promise<SezioneCosti> {
  const oggi = meseDiOggi();
  const mese = meseChiesto && /^\d{4}-\d{2}$/.test(meseChiesto) && meseChiesto <= oggi ? meseChiesto : oggi;
  const corrente = mese === oggi;
  const adesso = corrente ? await costiDelMese(oggi) : null;
  if (adesso) await fotografaMese(oggi, adesso.righe);
  const [salvate, prec, anno, fonti] = await Promise.all([
    corrente ? Promise.resolve([]) : costiSalvati(mese), costiSalvati(mesePrima(mese)), costiSalvati(annoPrima(mese)),
    db.flottaCostoMese.findMany({ where: { mese }, select: { fonte: true }, take: 1 }).catch(() => []),
  ]);
  const righe = adesso?.righe ?? salvate;
  const blocchi = (["AMAZON", "GLS"] as const).map((ap) => ({ titolo: ap === "AMAZON" ? "Appalto Amazon" : "Appalto GLS", etichetta: ap as string, dati: confronto(ap, righe, prec.length ? prec : null, anno.length ? anno : null) })).filter((b) => b.dati.righe.length > 0);
  return {
    mese, nome: nomeMese(mese), corrente, blocchi, precNome: nomeMese(mesePrima(mese)).split(" ")[0], annoNome: nomeMese(annoPrima(mese)), haStorico: prec.length > 0,
    fonte: corrente ? "ADESSO" : !righe.length ? "NESSUNO" : fonti[0]?.fonte === "MAIL" ? "MAIL" : "SITO",
    aGiorni: mese >= PRIMO_MESE_A_GIORNI, precAGiorni: mesePrima(mese) >= PRIMO_MESE_A_GIORNI,
    spostati: adesso?.spostati ?? 0, spostatiDaNota: adesso?.spostatiDaNota ?? 0, nonUsate: adesso?.nonUsate ?? [],
  };
}
