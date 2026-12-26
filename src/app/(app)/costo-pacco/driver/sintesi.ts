import { diversi, sommaDi } from "@/domain/righeTotale";
import { aMese, meseScritto } from "@/lib/mesi";
import { cpp, int } from "../comune";

type Riga = { transporterId: string; spediti: number; consegnati: number; dnr: number; conCosto: boolean; costoDiretto: number; quotaStruttura: number };

/**
 * Il totale della tabella dei driver: le percentuali e i costi per pacco sono somma ÷ somma, mai medie di medie. Il costo per
 * pacco conta solo i driver di cui si conosce il costo della persona, come nelle righe (gli altri lo farebbero sembrare più basso).
 */
export function totaleDriver(righe: Riga[]) {
  if (!righe.length) return null;
  const spediti = sommaDi(righe, (r) => r.spediti), consegnati = sommaDi(righe, (r) => r.consegnati);
  const con = righe.filter((r) => r.conCosto), pacchi = sommaDi(con, (r) => r.spediti), costoPersone = sommaDi(con, (r) => r.costoDiretto);
  return {
    driver: diversi(righe, (r) => r.transporterId), conCosto: diversi(con, (r) => r.transporterId), spediti,
    consegnatiPct: spediti ? (consegnati / spediti) * 100 : null,
    dnrPerMille: consegnati ? (sommaDi(righe, (r) => r.dnr) / consegnati) * 1000 : null,
    costoPersone: con.length ? costoPersone : null, struttura: sommaDi(righe, (r) => r.quotaStruttura),
    cppDiretto: pacchi ? costoPersone / pacchi : null,
    cppPieno: pacchi ? (costoPersone + sommaDi(con, (r) => r.quotaStruttura)) / pacchi : null,
  };
}

/** La risposta in testa: quanto costa un pacco, dal totale della tabella. Il conto è solo su chi ha un costo, e si dice su quanti.
 * `finoAl` = i pacchi del mese arrivano solo a quel giorno (GG/MM/AAAA): il costo è quello di adesso, non del mese. */
export function fraseDriver(t: ReturnType<typeof totaleDriver>, mese: string, ds: string, finoAl: string | null = null): string {
  if (!t) return `Di ${meseScritto(mese)}${ds ? `, per ${ds},` : ""} non ho pacchi di nessun autista.`;
  if (t.cppPieno === null) return `Quanto costa un pacco non lo so ancora: per ${meseScritto(mese)} manca il costo delle persone. I pacchi ci sono.`;
  const a = aMese(mese);
  const spese = t.struttura ? "furgoni e spese compresi" : "ma solo per le persone: furgoni e spese mancano";
  return `${finoAl ? "Per ora, con i pacchi fino al " + finoAl + "," : `${a[0].toUpperCase()}${a.slice(1)}`} un pacco${ds ? ` degli autisti di ${ds}` : ""} costa in media ${cpp(t.cppPieno)}, ${spese}${t.conCosto < t.driver ? `. Il conto è su ${int(t.conCosto)} dei ${int(t.driver)} autisti: degli altri il costo manca` : ""}.`;
}
