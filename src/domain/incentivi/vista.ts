/**
 * Incentivi Peak: dalla verifica della libreria del kit a quello che mostra il sito (regole pure, senza database).
 * - Stato dei ricorsi (`IncentivoVerificaStato`) sopra l'esito: una settimana già decisa non chiede più un ricorso.
 * - Una settimana con 0 € calcolati e nessuna fattura non è una «fattura mancante» (es. DVN6 prima del P1): non si mostra.
 * - Numeri in testa, previsione con la fascia ±10% di rotte, valore in euro di un cambio di livello.
 */
import { calcolaPeak, ripartisciPerGiorno, type CrGiorno, type Linea, type ParametriPeak, type RigaCalcolo, type RigaVerifica, type RotteGiorno } from "@/lib/incentivi-peak";
import { inizioSettimana } from "@/lib/incentivi-peak/calcolo";
import { settimanaIso } from "@/lib/costo-pacco/periods";

import type { StatoRicorso } from "./stati";
export { nomeLinea, STATI_RICORSO, type StatoRicorso } from "./stati";
export type StatoSalvato = { inizioSettimana: string; ds: string; stato: string; importoContestato: number | null; importoRecuperato: number | null; note: string };
export type RigaVista = RigaVerifica & { stato: StatoRicorso | null; notaStato: string; importoRecuperato: number | null; daContestare: boolean;
  /** pagato in meno, non deciso, con la scadenza del ricorso già passata */
  scaduto: boolean };

const r0 = (n: number) => Math.round(n);

/** I testi scritti dalla libreria del kit (avvisi, note, dati che mancano) come si leggono in pagina: «sett. 49», 20/12/2026, «più». */
export const inParole = (t: string): string => t
  .replace(/\b([A-Z]{3}\d) ([NS]D)\b/g, (_, ds, l) => `${ds} ${l === "ND" ? "Next" : "Same day"}`)
  .replace(/\b\d{4}-W(\d{2})\b/g, (_, n) => `sett. ${Number(n)}`).replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1").replace(/\bpiu'/g, "più")
  .replace("del registro fatture", "di quelle che abbiamo in fattura").replace("data emissione mancante", "manca la data della fattura").replace(/\bBaseline\b/g, "Rotte di partenza")
  .replace("mancante: P2 non calcolabile", "mancanti: il P2 non si può calcolare").replace("forecast/portale", "rotte previste o del portale").replace("Rotte da forecast", "Rotte previste").replace(/ per DS e linea\b/, " per station");
/** Da dove vengono le rotte di una settimana. */
export const nomeFonte = (f: string): string => ({ fattura: "in fattura", portale: "Harmony o giro del portale", forecast: "previste", misto: "in parte previste", manuale: "corrette a mano", nessuna: "—" })[f] ?? f;
const ESITO_RICORSO = "Pagato in meno: valuta ricorso";

/** Righe della verifica con lo stato del ricorso; senza le settimane a 0 € calcolati e senza fattura. Un ricorso con la
 *  scadenza passata non è più «da contestare»: è scaduto (si vede a parte). */
export function righeVista(ver: RigaVerifica[], stati: StatoSalvato[], oggi: string): RigaVista[] {
  const per = new Map(stati.map((s) => [`${s.inizioSettimana}|${s.ds}`, s]));
  return ver
    .filter((v) => !(v.calcolato === 0 && v.pagato === null))
    .map((v) => {
      const s = per.get(`${v.inizio}|${v.ds}`);
      const stato = (s?.stato as StatoRicorso | undefined) ?? null;
      const aperto = v.esito === ESITO_RICORSO && (!stato || stato === "aperta");
      const scaduto = aperto && !!v.scadenzaRicorso && v.scadenzaRicorso < oggi;
      return { ...v, stato, notaStato: s?.note ?? "", importoRecuperato: s?.importoRecuperato ?? null, daContestare: aperto && !scaduto, scaduto };
    })
    .sort((a, b) => a.inizio.localeCompare(b.inizio) || a.ds.localeCompare(b.ds));
}

export type Kpi = {
  stagione: number; consuntivo: number; stima: number; pagato: number; calcolatoFatturato: number; deltaFatturato: number;
  daContestare: number; righeDaContestare: number; primaScadenza: string | null; giorniAllaScadenza: number | null; senzaScadenza: number;
  fattureMancanti: number; inAttesa: number; provvisorie: number; settimanaPagataFinoA: string | null;
  scaduti: number; righeScadute: number;
};

/** I numeri in testa alla pagina. Il delta si conta solo sulle righe già fatturate (stesso perimetro di calcolato e pagato). */
export function kpi(righe: RigaVista[], oggi: string): Kpi {
  const fatt = righe.filter((r) => r.pagato !== null);
  const contestare = righe.filter((r) => r.daContestare);
  const scadenze = contestare.map((r) => r.scadenzaRicorso).filter((s): s is string => !!s && s >= oggi).sort();
  const consuntivo = righe.filter((r) => r.fonte === "fattura").reduce((t, r) => t + r.calcolato, 0);
  const stagione = righe.reduce((t, r) => t + r.calcolato, 0);
  return {
    stagione: r0(stagione), consuntivo: r0(consuntivo), stima: r0(stagione - consuntivo),
    pagato: r0(fatt.reduce((t, r) => t + (r.pagato ?? 0), 0)), calcolatoFatturato: r0(fatt.reduce((t, r) => t + r.calcolato, 0)),
    deltaFatturato: r0(fatt.reduce((t, r) => t + (r.delta ?? 0), 0)),
    daContestare: r0(contestare.reduce((t, r) => t - (r.delta ?? 0), 0)), righeDaContestare: contestare.length,
    primaScadenza: scadenze[0] ?? null, giorniAllaScadenza: scadenze[0] ? Math.round((Date.parse(scadenze[0]) - Date.parse(oggi)) / 864e5) : null,
    senzaScadenza: contestare.filter((r) => !r.scadenzaRicorso).length,
    fattureMancanti: righe.filter((r) => r.esito === "Fattura mancante").length, inAttesa: righe.filter((r) => r.esito === "In attesa di fattura").length,
    provvisorie: righe.filter((r) => r.esito === "Dati rotte provvisori").length,
    settimanaPagataFinoA: fatt.map((r) => r.inizio).sort().at(-1) ?? null,
    scaduti: r0(righe.filter((r) => r.scaduto).reduce((t, r) => t - (r.delta ?? 0), 0)), righeScadute: righe.filter((r) => r.scaduto).length,
  };
}

/** Euro in più (o in meno) se la settimana sale (o scende) di un livello: incrementali × differenza di prezzo del livello. */
export function valoreCambioLivello(r: RigaCalcolo, p: ParametriPeak, verso: "su" | "giu"): number | null {
  if (r.baseline === null) return null;
  const liv = p.livelli[r.linea as Linea];
  const nuovo = verso === "su" ? r.livello + 1 : r.livello - 1;
  if (nuovo < 0 || (verso === "su" && !liv.some((l) => l.livello === nuovo))) return null;
  const prezzo = (n: number) => liv.find((l) => l.livello === n)?.euroCr100 ?? 0;
  const incr = r.incrementaliCr100 + (verso === "su" ? (r.rottePerLivelloSu ?? 0) : -(r.rottePerLivelloGiu ?? 0));
  if (nuovo === 0) return -r.p2;
  return r0(Math.max(0, incr) * prezzo(nuovo) - r.incrementaliCr100 * prezzo(r.livello));
}

/** Settimane non ancora pagate (stima): totale, e la fascia con tutte le rotte −10% e +10%, per settimana. */
export function previsione(rotte: RotteGiorno[], p: ParametriPeak, cr: CrGiorno[], settimane: string[]) {
  const set = new Set(settimane);
  const tot = (k: number) => {
    const rr = rotte.filter((r) => set.has(inizioSettimana(r.data))).map((r) => ({ ...r, rotte: Math.round(r.rotte * k) }));
    const m = new Map<string, number>();
    for (const c of calcolaPeak(rr, p, cr)) m.set(c.inizio, (m.get(c.inizio) ?? 0) + c.totale);
    return m;
  };
  const base = tot(1), meno = tot(0.9), piu = tot(1.1);
  return [...set].sort().map((s) => ({ inizio: s, base: r0(base.get(s) ?? 0), meno10: r0(meno.get(s) ?? 0), piu10: r0(piu.get(s) ?? 0) }));
}

/**
 * Incentivi delle settimane non ancora pagate, per mese di calendario e per settimana ISO (per il forecast dei ricavi):
 * P1 esatto per giorno, P2 ripartito sui giorni della settimana in proporzione alle rotte (`ripartisciPerGiorno` del kit).
 * Le settimane già pagate sono già nel fatturato (riga «Incentivo stagionale»): qui non entrano, così niente doppioni.
 */
export function nonPagatiPerPeriodo(calcolo: RigaCalcolo[], rotte: RotteGiorno[], p: ParametriPeak, cr: CrGiorno[], settimaneNonPagate: string[]) {
  const set = new Set(settimaneNonPagate);
  const giorni = ripartisciPerGiorno(calcolo.filter((c) => set.has(c.inizio)), rotte, p, cr);
  const mesi = new Map<string, number>(), iso = new Map<string, number>();
  for (const g of giorni) {
    const v = g.p1 + g.p2;
    mesi.set(g.data.slice(0, 7), (mesi.get(g.data.slice(0, 7)) ?? 0) + v);
    const w = settimanaIso(g.data).etichetta;
    iso.set(w, (iso.get(w) ?? 0) + v);
  }
  return {
    mesi: [...mesi].sort().map(([mese, totale]) => ({ mese, totale: r0(totale) })),
    iso: [...iso].sort().map(([settimana, totale]) => ({ settimana, totale: r0(totale) })),
  };
}

export type CorrezioneRicavo = { data: string; ds: string; importo: number; tipo: "pagato" | "stima" };

/**
 * Incentivi Peak nei ricavi giorno per giorno (Conto economico e Costo per pacco), titolare 16/12/2026:
 * - settimana pagata: la fattura «Incentivo stagionale» porta tutto sulla domenica della settimana servita; qui il pagato si
 *   toglie dalla domenica e si rimette sui giorni della settimana in proporzione all'incentivo calcolato di ogni giorno (P1 esatto,
 *   P2 in proporzione alle rotte: `ripartisciPerGiorno` del kit). La somma della settimana resta il pagato: cambia solo il giorno;
 * - settimana non ancora pagata: il calcolato giorno per giorno, come stima (chi lo usa decide fin dove: di solito solo i giorni
 *   già coperti dalle fatture settimanali).
 * DS = quella degli incentivi (DVN5, DVN6, DLZ3 separate): chi somma per station usa `dsAmazon`.
 */
export function correzioniRicavi(calcolo: RigaCalcolo[], rotte: RotteGiorno[], p: ParametriPeak, cr: CrGiorno[], righe: RigaVista[]): CorrezioneRicavo[] {
  const giorni = ripartisciPerGiorno(calcolo, rotte, p, cr);
  const perSett = new Map<string, { data: string; ds: string; v: number }[]>();
  for (const g of giorni) {
    const v = g.p1 + g.p2;
    if (!v) continue;
    const k = `${inizioSettimana(g.data)}|${g.ds}`;
    (perSett.get(k) ?? perSett.set(k, []).get(k)!).push({ data: g.data, ds: g.ds, v });
  }
  const out: CorrezioneRicavo[] = [];
  const somma = new Map<string, number>();
  const piu = (data: string, ds: string, importo: number, tipo: CorrezioneRicavo["tipo"]) => {
    const k = `${data}|${ds}|${tipo}`;
    somma.set(k, (somma.get(k) ?? 0) + importo);
  };
  for (const r of righe) {
    const gg = perSett.get(`${r.inizio}|${r.ds}`) ?? [];
    const calc = gg.reduce((t, g) => t + g.v, 0);
    if (r.pagato !== null) {
      if (!calc) continue; // niente da ripartire: il pagato resta sulla domenica, com'è in fattura
      piu(r.inizio, r.ds, -r.pagato, "pagato");
      for (const g of gg) piu(g.data, g.ds, (r.pagato * g.v) / calc, "pagato");
    } else for (const g of gg) piu(g.data, g.ds, g.v, "stima");
  }
  for (const [k, v] of somma) {
    const [data, ds, tipo] = k.split("|");
    const importo = Math.round(v * 100) / 100;
    if (importo) out.push({ data, ds, importo, tipo: tipo as CorrezioneRicavo["tipo"] });
  }
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.ds.localeCompare(b.ds) || a.tipo.localeCompare(b.tipo));
}

export type RecapDs = { ds: string; p1: number; p2: number; stagione: number; pagato: number; calcolatoPagato: number; delta: number; stima: number; daContestare: number; settimanePagate: number; settimaneAperte: number };

/** Recap per DS (titolare 16/12/2026: «quanto incentivo ha preso ogni DS»): pagato da Amazon, calcolato, differenza, stima. */
export function recapPerDs(righe: RigaVista[]): RecapDs[] {
  const per = new Map<string, RecapDs>();
  for (const r of righe) {
    const x = per.get(r.ds) ?? { ds: r.ds, p1: 0, p2: 0, stagione: 0, pagato: 0, calcolatoPagato: 0, delta: 0, stima: 0, daContestare: 0, settimanePagate: 0, settimaneAperte: 0 };
    x.p1 += r.calcolatoP1; x.p2 += r.calcolatoP2; x.stagione += r.calcolato;
    if (r.pagato !== null) { x.pagato += r.pagato; x.calcolatoPagato += r.calcolato; x.delta += r.delta ?? 0; x.settimanePagate++; }
    else { x.stima += r.calcolato; x.settimaneAperte++; }
    if (r.daContestare) x.daContestare -= r.delta ?? 0;
    per.set(r.ds, x);
  }
  return [...per.values()].map((x) => ({ ...x, p1: r0(x.p1), p2: r0(x.p2), stagione: r0(x.stagione), pagato: r0(x.pagato), calcolatoPagato: r0(x.calcolatoPagato), delta: r0(x.delta), stima: r0(x.stima), daContestare: r0(x.daContestare) }))
    .sort((a, b) => b.pagato - a.pagato || a.ds.localeCompare(b.ds));
}

export type PercheDs = {
  ds: string; totale: number; p1: number; p2: number; rotte: number; giorniNd: number; rotteNd: number; mediaNd: number | null; baseNd: number | null;
  fattore: number | null; rapporto: number | null; euroRotta: number | null; euroIncrementale: number | null; giorniCrSotto: number;
  motivo: "solo_p1" | "sopra" | "baseline" | "rotte"; frase: string;
};

const mediana = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); if (!s.length) return null; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const n1 = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" });

/**
 * Perché una DS prende tanto o poco incentivo (titolare 16/12/2026, docs/incentivi-peak/PROMPT_dashboard.md). Il P2 dipende dalle
 * rotte al giorno sopra la baseline (soglie uguali per tutte le DS): una DS prende poco perché la baseline è alta rispetto alle sue
 * rotte, o perché è piccola. Linea next day, giorni del P2; mediane sulle DS con baseline next day. La stessa regola è a formula
 * nel foglio Dashboard dell'Excel.
 */
export function perchePerDs(calcolo: RigaCalcolo[], p: ParametriPeak): PercheDs[] {
  const per = new Map<string, RigaCalcolo[]>();
  for (const c of calcolo) (per.get(c.ds) ?? per.set(c.ds, []).get(c.ds)!).push(c);
  const base = [...per].map(([ds, rr]) => {
    const nd = rr.filter((r) => r.linea === "ND");
    const giorniNd = nd.reduce((t, r) => t + r.giorniLavorati, 0), rotteNd = nd.reduce((t, r) => t + r.rotteSettimana, 0);
    const baseNd = p.baseline[`${ds} ND`] ?? null;
    const mediaNd = giorniNd ? rotteNd / giorniNd : null;
    const incr = rr.reduce((t, r) => t + r.incrementaliCr100 + r.incrementaliCrSotto, 0);
    const p1 = rr.reduce((t, r) => t + r.p1, 0), p2 = rr.reduce((t, r) => t + r.p2, 0), rotte = rr.reduce((t, r) => t + r.rotteSettimana, 0);
    return {
      ds, totale: r0(p1 + p2), p1: r0(p1), p2: r0(p2), rotte, giorniNd, rotteNd,
      mediaNd: mediaNd === null ? null : Math.round(mediaNd * 10) / 10, baseNd,
      fattore: mediaNd !== null && baseNd !== null ? Math.round((mediaNd - baseNd) * 10) / 10 : null,
      rapporto: mediaNd !== null && baseNd ? Math.round((mediaNd / baseNd) * 1000) / 1000 : null,
      euroRotta: rotte ? Math.round(((p1 + p2) / rotte) * 100) / 100 : null, euroIncrementale: incr ? Math.round((p2 / incr) * 100) / 100 : null,
      giorniCrSotto: rr.reduce((t, r) => t + r.giorniCrSotto, 0),
    };
  });
  const confr = base.filter((b) => !!b.baseNd && b.mediaNd !== null); // baseline 0 o assente = nessun confronto (come nell'Excel)
  const mTot = mediana(confr.map((b) => b.totale)), mRap = mediana(confr.map((b) => b.rapporto!)), mMed = mediana(confr.map((b) => b.mediaNd!));
  const pct = (r: number) => `${Math.round((r - 1) * 100)}%`;
  return base.map((b): PercheDs => {
    const cr = b.giorniCrSotto ? ` ${b.giorniCrSotto === 1 ? "Un giorno" : `${b.giorniCrSotto} giorni`} con l'affidabilità (CR) sotto il 100%: lì il P2 vale la metà e il P1 non c'è.` : "";
    if (!b.baseNd || b.mediaNd === null || mTot === null || mRap === null || mMed === null)
      return { ...b, motivo: "solo_p1", frase: `Per le Next non ha rotte di partenza: prende solo il P1 (12 € a rotta Next, 7 € Same day, nel periodo del P1)${p.baseline[`${b.ds} SD`] !== undefined ? ` e il P2 sul Same day (rotte di partenza ${p.baseline[`${b.ds} SD`]})` : ""}.${cr}` };
    const dati = `${n1(b.mediaNd)} rotte al giorno, rotte di partenza ${b.baseNd}: ${n1(Math.abs(b.fattore!))} rotte ${b.fattore! < 0 ? "in meno" : "in più"} al giorno`;
    if (b.totale >= mTot) return { ...b, motivo: "sopra", frase: `Tra le station che prendono di più. ${dati}${b.euroIncrementale ? `, ${n1(b.euroIncrementale)} € per ogni rotta sopra quelle di partenza` : ""}.${cr}` };
    const daRap = b.rapporto! / mRap, daMed = b.mediaNd / mMed;
    return daRap <= daMed
      ? { ...b, motivo: "baseline", frase: `Rotte di partenza alte. ${dati} (sopra quelle di partenza: ${pct(b.rapporto!)}; nella station a metà classifica: ${pct(mRap)}).${cr}` }
      : { ...b, motivo: "rotte", frase: `Poche rotte: ${n1(b.mediaNd)} al giorno, contro ${n1(mMed)} della station a metà classifica (rotte di partenza ${b.baseNd}).${cr}` };
  }).sort((a, b) => b.totale - a.totale || a.ds.localeCompare(b.ds));
}
