import { etichettaTaglio, type CarburanteKm } from "@/domain/fatture/carburanteKm";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { aMese } from "@/lib/mesi";

const eur = (x: number) => `${Math.round(Math.abs(x)).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const giorniTra = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/**
 * Le station in cui la spesa Q8 non si può confrontare con il rimborso: nessun rifornimento nei giorni già fatturati, oppure
 * rifornimenti fermi tre giorni o più prima dell'ultimo giorno fatturato (la stessa tolleranza di «Carburante: Q8 e
 * telematica»). Lì la spesa risulterebbe più bassa del vero e uscirebbe un «Sì, avanzano» falso.
 */
export function senzaSpesaQ8(c: CarburanteKm, rifornimenti: { ds: string; giorno: string; litri: number }[]): string[] {
  return c.righe.filter((r) => {
    if (!r.taglio) return false;
    if (!r.q8Litri) return true;
    const ultimo = rifornimenti.reduce<string>((m, x) => (dsAmazon(x.ds) === r.ds && x.litri > 0 && x.giorno > m ? x.giorno : m), "");
    return !ultimo || giorniTra(ultimo, r.taglio) >= 3;
  }).map((r) => r.ds);
}

/** La risposta in testa a Carburante e km: il rimborso copre la spesa Q8? `station` = la sola station che la pagina mostra. */
export function rispostaCarburante(c: CarburanteKm, senzaQ8: string[], station: string | null, fineMese: string): { stato: "si" | "no" | "non-so"; testo: string } {
  const dove = `${station ? `a ${station}, ` : ""}${aMese(c.mese)}`;
  if (!c.taglioMax) return { stato: "non-so", testo: `Non lo so ancora: ${dove} non c'è nessuna fattura di carburante, il confronto parte quando arrivano le fatture.` };
  if (senzaQ8.length) return { stato: "non-so", testo: `Non lo so ancora: ${dove} manca la spesa Q8${station || senzaQ8.length === c.righe.length ? "" : ` di ${elenco(senzaQ8)}`}${c.totale.q8Litri ? ", tutta o in parte" : ""}.` };
  const uguali = c.righe.every((r) => r.taglio === c.taglioMax), senzaFatture = c.righe.filter((r) => !r.taglio).map((r) => r.ds);
  const fino = !uguali ? " Ogni station è contata fino al suo ultimo giorno in fattura." : c.taglioMax < fineMese ? ` Conto fatto fino al ${etichettaTaglio(c.taglioMax)}, ultimo giorno in fattura.` : "";
  const fuori = senzaFatture.length ? ` Di ${elenco(senzaFatture)} non lo so: non ci sono ancora fatture di carburante.` : "";
  const d = c.totale.differenza;
  if (d < -0.5) return { stato: "no", testo: `No: ${dove} il rimborso non copre la spesa Q8, mancano ${eur(d)}.${fino}${fuori}` };
  return { stato: "si", testo: `Sì: ${dove} il rimborso copre la spesa Q8${d > 0.5 ? `, avanzano ${eur(d)}` : ", senza avanzo"}.${fino}${fuori}` };
}
