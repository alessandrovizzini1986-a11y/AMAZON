import { etichettaTaglio, type CarburanteKm, type RigaStation, type SettimanaKm } from "@/domain/fatture/carburanteKm";
import { aMese } from "@/lib/mesi";

const eur = (x: number) => `${Math.round(Math.abs(x)).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const giorniTra = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** I giorni di spesa Q8 arrivano fino a `giorno`? Meno di tre giorni di distacco vanno bene (la stessa tolleranza di «Carburante: Q8 e telematica»). */
const arrivaA = (fileFinoAl: string | null, giorno: string) => !!fileFinoAl && giorniTra(fileFinoAl, giorno) < 3;

/**
 * Le station in cui la spesa Q8 non si può confrontare con il rimborso: nessun rifornimento nei giorni già fatturati, oppure il
 * file Q8 si ferma tre giorni o più prima del loro ultimo giorno fatturato. Lì la spesa risulterebbe più bassa del vero e
 * uscirebbe un «Sì, avanzano» falso. Il file è uno per tutta la flotta: `fileFinoAl` = l'ultimo giorno del mese con un rifornimento
 * in una station Amazon qualsiasi. Una station con pochi furgoni che non fa rifornimenti negli ultimi giorni non è una spesa che manca.
 */
export function senzaSpesaQ8(c: CarburanteKm, fileFinoAl: string | null): string[] {
  return c.righe.filter((r) => r.taglio && (!r.q8Litri || !arrivaA(fileFinoAl, r.taglio))).map((r) => r.ds);
}

type Vuota = "differenza" | "q8Euro" | "q8Litri";
export type RigaVista = Omit<RigaStation, Vuota> & Record<Vuota, number | null>;
export type SettimanaVista = Omit<SettimanaKm, "diff" | "perDs"> & { diff: number | null; perDs: Record<string, { km: number; rimborso: number; q8: number; diff: number | null }> };
export type VistaCarburante = { mese: string; righe: RigaVista[]; totale: RigaVista; settimane: SettimanaVista[] };

/**
 * Il mese come si mostra, in pagina e nell'Excel: dove la spesa Q8 manca o è a metà, la differenza e i numeri che nascono dalla spesa
 * sono vuoti («—») e il perché è una frase sola, altrimenti sembrerebbe un avanzo. Il totale è vuoto se manca la spesa di una station.
 * Nelle settimane si toglie solo la differenza di quelle che il file Q8 non copre.
 */
export function vistaCarburante(c: CarburanteKm, senzaQ8: string[], fileFinoAl: string | null): VistaCarburante {
  const vuota = (r: RigaStation): RigaVista => ({ ...r, differenza: null, q8Euro: r.q8Litri ? r.q8Euro : null, q8Litri: r.q8Litri || null, q8EuroKm: null, litri100: null, kmLitro: null, carburanteRotta: null, q8SuFatturato: null });
  const righe = c.righe.map((r): RigaVista => !r.taglio ? { ...r, differenza: null } : senzaQ8.includes(r.ds) ? { ...vuota(r), motivi: [r.q8Litri ? "La spesa Q8 non è completa: non si può dire se il rimborso la copre." : "Manca la spesa Q8: non si può dire se il rimborso la copre."] } : r);
  const settimane = c.settimane.map((w): SettimanaVista => {
    // null = non fatturata per quella station; true = la spesa Q8 di quei giorni non c'è
    const manca = (r: RigaStation) => (!r.taglio || w.dal > r.taglio ? null : senzaQ8.includes(r.ds) && (!r.q8Litri || !arrivaA(fileFinoAl, w.al < r.taglio ? w.al : r.taglio)));
    return { ...w, diff: c.righe.some((r) => manca(r)) ? null : w.diff, perDs: Object.fromEntries(c.righe.map((r) => [r.ds, { ...w.perDs[r.ds], diff: manca(r) === false ? w.perDs[r.ds].diff : null }])) };
  });
  return { mese: c.mese, righe, totale: senzaQ8.length || !c.taglioMax ? vuota(c.totale) : c.totale, settimane };
}

/** La risposta in testa a «Gasolio: spesa e rimborso»: il rimborso copre la spesa Q8? `station` = la sola station che la pagina mostra. */
export function rispostaCarburante(c: CarburanteKm, senzaQ8: string[], station: string | null, fineMese: string, nonLetto: string | null = null): { stato: "si" | "no" | "non-so"; testo: string } {
  const dove = `${station ? `a ${station}, ` : ""}${aMese(c.mese)}`;
  if (nonLetto) return { stato: "non-so", testo: `Non te lo so dire: non riesco a leggere ${nonLetto}. Ricarica la pagina tra poco.` };
  if (!c.taglioMax) return { stato: "non-so", testo: `Non lo so ancora: ${dove} non c'è nessuna fattura di carburante, il confronto parte quando arrivano le fatture.` };
  if (senzaQ8.length) return { stato: "non-so", testo: `Non lo so ancora: ${dove} manca la spesa Q8${station || senzaQ8.length === c.righe.length ? "" : ` di ${elenco(senzaQ8)}`}${c.totale.q8Litri ? ", tutta o in parte" : ""}.` };
  const uguali = c.righe.every((r) => r.taglio === c.taglioMax), senzaFatture = c.righe.filter((r) => !r.taglio).map((r) => r.ds);
  const fino = !uguali ? " Ogni station è contata fino al suo ultimo giorno in fattura." : c.taglioMax < fineMese ? ` Conto fatto fino al ${etichettaTaglio(c.taglioMax)}, ultimo giorno in fattura.` : "";
  const fuori = senzaFatture.length ? ` Di ${elenco(senzaFatture)} non lo so: non ci sono ancora fatture di carburante.` : "";
  const d = c.totale.differenza;
  if (d < -0.5) return { stato: "no", testo: `No: ${dove} il rimborso non copre la spesa Q8, mancano ${eur(d)}.${fino}${fuori}` };
  return { stato: "si", testo: `Sì: ${dove} il rimborso copre la spesa Q8${d > 0.5 ? `, avanzano ${eur(d)}` : ", senza avanzo"}.${fino}${fuori}` };
}
