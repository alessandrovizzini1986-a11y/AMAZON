import { diversi, sommaDi } from "@/domain/righeTotale";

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
    driver: diversi(righe, (r) => r.transporterId), spediti,
    consegnatiPct: spediti ? (consegnati / spediti) * 100 : null,
    dnrPerMille: consegnati ? (sommaDi(righe, (r) => r.dnr) / consegnati) * 1000 : null,
    costoPersone: con.length ? costoPersone : null, struttura: sommaDi(righe, (r) => r.quotaStruttura),
    cppDiretto: pacchi ? costoPersone / pacchi : null,
    cppPieno: pacchi ? (costoPersone + sommaDi(con, (r) => r.quotaStruttura)) / pacchi : null,
  };
}
