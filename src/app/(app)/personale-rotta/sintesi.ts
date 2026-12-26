import type { RigaRotta } from "@/domain/personale/costoRotta";
import type { InfoDato } from "@/domain/statoDato";
import { aMese, etichettaMese } from "@/lib/mesi";

const eur = (n: number) => `${Math.round(n).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
/** «nei 9 mesi tra gennaio e novembre 2026»: i mesi completi possono non essere di fila, quindi si dice quanti sono. */
const periodo = (mesi: string[]) => (mesi.length === 1 ? etichettaMese(mesi[0]).toLowerCase() : `${mesi.length} mesi tra ${etichettaMese(mesi[0]).toLowerCase()} e ${etichettaMese(mesi.at(-1)!).toLowerCase()}`);

/** La frase in testa a «Quanto costa un autista per rotta» (dei dipendenti): media del periodo e dei filtri scelti. */
export function fraseRotta(x: { mesi: string[]; station: string; cerca: boolean; driver: number; costoRotta: number | null; senza: number | null; assenze: number }): string {
  const quando = x.mesi.length === 1 ? aMese(x.mesi[0]) : `nei ${periodo(x.mesi)}`, di = x.station ? ` di ${x.station}` : "";
  const Q = quando[0].toUpperCase() + quando.slice(1);
  if (!x.driver) return `${Q} non c'è nessun autista${di} con questi filtri.`;
  if (x.costoRotta === null) return `${Q} chi è in elenco non ha fatto nessuna rotta: quanto costa una rotta non te lo so dire.`;
  const chi = x.cerca ? (x.driver === 1 ? `l'autista in elenco${di}` : `un autista tra i ${x.driver} in elenco${di}`) : `un autista dipendente${di}`;
  return `${Q} ${chi} è costato in media ${eur(x.costoRotta)} per ogni rotta fatta.${x.assenze >= 0.5 && x.senza !== null ? ` Senza le assenze sarebbero stati ${eur(x.senza)}: le assenze sono costate in tutto ${eur(x.assenze)}.` : ""}`;
}

/** Stato, periodo e fonte dei numeri in testa: quelli del periodo e delle righe che si stanno guardando. */
export function infoRotta(mesi: string[], righe: Pick<RigaRotta, "fonte">[]): InfoDato {
  const stima = righe.some((r) => r.fonte !== "payroll"), vero = righe.some((r) => r.fonte !== "buste");
  return {
    stato: stima ? "stima" : "definitivo", periodo: periodo(mesi),
    fonte: `${stima && vero ? "file delle paghe dove c'è, altrimenti buste paga" : stima ? "buste paga" : "file delle paghe"}; rotte dal calendario delle buste`,
    nota: stima ? "Dove manca il file delle paghe il costo è stimato dalle buste × 1,3." : "Costo dal file delle paghe del mese e del mese dopo.",
  };
}
