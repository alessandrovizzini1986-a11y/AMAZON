// Tagli della mattina: le rotte che Amazon annulla in ritardo. In fattura sono le righe «AMZL Late Cancel» (classe
// EXTRA_ABORT): la quantità è il numero di rotte tagliate quel giorno in quella station, l'importo è quello che Amazon
// paga al posto della rotta. Accanto, le rotte fatturate dello stesso giorno (regola di Fatturato), per dire quanto pesano.
// Ragionata e prompt in docs/portale/PROMPT_tagli_mattina.md. Puro: niente database.
import { contaRotte, rotteNd } from "./fatturato";
import { rotteFatturaPerGiorno } from "@/domain/harmonyRotte";
import { settimanaAmazon } from "@/lib/costo-pacco/periods";

export const CLASSE_TAGLIO = "EXTRA_ABORT";
const eRotta = (classe: string) => classe.startsWith("ND_") || classe.startsWith("SD_");

/** Somme della fattura per giorno, station e classe (le fa il database). */
export type GruppoFattura = { data: string; ds: string; classe: string; quantita: number; avere: number };
/** Una riga per giorno e station in fattura: anche con zero tagli (un giorno fatturato senza tagli è uno zero vero). */
export type RigaTaglio = { data: string; ds: string; tagliate: number; importo: number; fatturate: number;
  /** le stesse rotte fatturate nei tre tipi del confronto con il forecast (next day, MFN pickup, same day): sommati danno `fatturate` */
  tipi: { next: number; mfn: number; same: number };
  /** dentro `tipi.next`, le rotte che hanno una tariffa loro: cargo bike (2 blocchi = 1 rotta) e Micro Oversize. Il resto sono le next a blocco pieno */
  dentroNext: { cargo: number; micro: number };
  /** le rotte che occupano un furgone nello stesso momento, come la «rotta massima» del Cruscotto: next day senza cargo bike e senza MFN, MFN pickup, e il giro same day più grande (i giri same day sono in orari diversi) */
  furgoni: { next: number; mfn: number; same: number } };

/** Rotte di un giorno che occupano un furgone: stessa regola del forecast (`settimane` in src/domain/forecast/storico.ts). */
export function furgoniDelGiorno(righe: { classe: string; quantita: number }[]): { next: number; mfn: number; same: number } {
  let next = 0, mfn = 0, a = 0, b = 0, c = 0;
  for (const r of righe) {
    if (r.classe === "ND_SWA") mfn += r.quantita;
    else if (r.classe === "ND_CARGOBIKE") continue; // il cargo bike non usa un furgone
    else if (r.classe.startsWith("ND_")) next += r.quantita;
    else if (r.classe === "SD_B") b += r.quantita; else if (r.classe === "SD_C") c += r.quantita; else if (r.classe.startsWith("SD_")) a += r.quantita;
  }
  return { next, mfn, same: Math.max(a, b, c) };
}

/** Cargo bike e Micro Oversize di un giorno, contati come dentro le next (`rotteNd`: il cargo bike a mezzi). */
export function dentroNextDi(righe: { classe: string; quantita: number }[]): { cargo: number; micro: number } {
  let cargo = 0, micro = 0;
  for (const r of righe) { if (r.classe === "ND_CARGOBIKE") cargo += rotteNd(r.classe, r.quantita); else if (r.classe === "ND_MICRO") micro += rotteNd(r.classe, r.quantita); }
  return { cargo, micro };
}

export function righeTagli(gruppi: GruppoFattura[]): RigaTaglio[] {
  const per = new Map<string, { data: string; ds: string; tagliate: number; importo: number; rotte: { ds: string; classe: string; quantita: number; data: string }[] }>();
  for (const g of gruppi) {
    const taglio = g.classe === CLASSE_TAGLIO;
    if (!taglio && !eRotta(g.classe)) continue;
    const k = `${g.ds}|${g.data}`;
    const x = per.get(k) ?? { data: g.data, ds: g.ds, tagliate: 0, importo: 0, rotte: [] };
    per.set(k, x);
    if (taglio) { x.tagliate += g.quantita; x.importo += g.avere; } else x.rotte.push({ ds: g.ds, classe: g.classe, quantita: g.quantita, data: g.data });
  }
  return [...per.values()].map((x) => ({ data: x.data, ds: x.ds, tagliate: x.tagliate, importo: Math.round(x.importo * 100) / 100, fatturate: x.rotte.length ? contaRotte(x.rotte) : 0,
    tipi: rotteFatturaPerGiorno(x.rotte).get(`${x.data}|${x.ds}`) ?? { next: 0, mfn: 0, same: 0 }, dentroNext: dentroNextDi(x.rotte), furgoni: furgoniDelGiorno(x.rotte) }))
    .sort((a, b) => a.data.localeCompare(b.data) || a.ds.localeCompare(b.ds));
}

/** Rotte tagliate sulle rotte previste (fatturate + tagliate), da 0 a 1; null se quel giorno non c'era niente. */
export const pctTagliate = (tagliate: number, fatturate: number): number | null => (tagliate + fatturate > 0 ? tagliate / (tagliate + fatturate) : null);

export const GIORNI_SETTIMANA = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"] as const;
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
/** 0 = lunedì … 6 = domenica */
export const numeroGiorno = (data: string) => (new Date(`${data}T12:00:00Z`).getUTCDay() + 6) % 7;
export const giornoSettimana = (data: string) => GIORNI_SETTIMANA[numeroGiorno(data)];
export const chiaveMese = (data: string) => data.slice(0, 7);
export const nomeMese = (chiave: string) => `${MESI[Number(chiave.slice(5, 7)) - 1]} ${chiave.slice(0, 4)}`;
export const chiaveSettimana = (data: string) => settimanaAmazon(data).etichetta;

export type GruppoTagli = {
  chiave: string; nome: string;
  /** rotte tagliate */
  tagliate: number;
  /** quante volte: giorni × station con almeno un taglio */
  volte: number;
  /** giorni di calendario con almeno un taglio (in una station qualsiasi) */
  giorni: number;
  /** giorni di calendario del gruppo presenti in fattura: serve per la media al giorno */
  giorniTotali: number;
  importo: number; fatturate: number;
  /** rotte tagliate ÷ rotte previste, da 0 a 1 */
  pct: number | null;
};

/** Somma le righe per una chiave (giorno della settimana, mese, settimana, station). L'ordine è quello delle chiavi. */
export function raggruppa(righe: RigaTaglio[], di: (r: RigaTaglio) => { chiave: string; nome: string }): GruppoTagli[] {
  const per = new Map<string, GruppoTagli & { conTagli: Set<string>; tutti: Set<string> }>();
  for (const r of righe) {
    const { chiave, nome } = di(r);
    const g = per.get(chiave) ?? { chiave, nome, tagliate: 0, volte: 0, giorni: 0, giorniTotali: 0, importo: 0, fatturate: 0, pct: null, conTagli: new Set<string>(), tutti: new Set<string>() };
    per.set(chiave, g);
    g.tagliate += r.tagliate; g.importo += r.importo; g.fatturate += r.fatturate; g.tutti.add(r.data);
    if (r.tagliate > 0) { g.volte++; g.conTagli.add(r.data); }
  }
  return [...per.values()].sort((a, b) => a.chiave.localeCompare(b.chiave))
    .map(({ conTagli, tutti, ...g }) => ({ ...g, importo: Math.round(g.importo * 100) / 100, giorni: conTagli.size, giorniTotali: tutti.size, pct: pctTagliate(g.tagliate, g.fatturate) }));
}

export const perGiornoSettimana = (righe: RigaTaglio[]) => raggruppa(righe, (r) => ({ chiave: String(numeroGiorno(r.data)), nome: giornoSettimana(r.data) }));
export const perMese = (righe: RigaTaglio[]) => raggruppa(righe, (r) => ({ chiave: chiaveMese(r.data), nome: nomeMese(chiaveMese(r.data)) }));
export const perSettimana = (righe: RigaTaglio[]) => raggruppa(righe, (r) => ({ chiave: chiaveSettimana(r.data), nome: chiaveSettimana(r.data) }));
export const perStation = (righe: RigaTaglio[]) => raggruppa(righe, (r) => ({ chiave: r.ds, nome: r.ds }));
export const totaleTagli = (righe: RigaTaglio[]) => raggruppa(righe, () => ({ chiave: "*", nome: "Totale" }))[0] ?? null;

/** Il gruppo «peggiore»: quello con più rotte tagliate; a parità, la percentuale più alta. null se non c'è nessun taglio. */
export function peggiore(gruppi: GruppoTagli[]): GruppoTagli | null {
  const conTagli = gruppi.filter((g) => g.tagliate > 0);
  return conTagli.length ? conTagli.reduce((a, b) => (b.tagliate > a.tagliate || (b.tagliate === a.tagliate && (b.pct ?? 0) > (a.pct ?? 0)) ? b : a)) : null;
}
