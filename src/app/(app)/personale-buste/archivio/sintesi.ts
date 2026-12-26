import { etichettaMese } from "@/lib/mesi";
import { sommaDi } from "@/domain/righeTotale";

/**
 * Il totale di «Totali per voce»: con tutte le station i dipendenti di Amazon e di GLS stanno nelle stesse voci, ma i due appalti
 * non si sommano mai, quindi le righe sono due. `compGls` e `trattGls` = la parte di GLS di ogni voce.
 */
export function totaliDelleVoci(voci: { competenze: number; trattenute: number; compGls: number; trattGls: number }[], station: string): { nome: string; voci: number | null; competenze: number; trattenute: number }[] {
  const comp = sommaDi(voci, (v) => v.competenze), tratt = sommaDi(voci, (v) => v.trattenute), cg = sommaDi(voci, (v) => v.compGls), tg = sommaDi(voci, (v) => v.trattGls);
  if (station || (!cg && !tg)) return [{ nome: "Totale", voci: voci.length, competenze: comp, trattenute: tratt }];
  return [{ nome: "Totale Amazon", voci: null, competenze: comp - cg, trattenute: tratt - tg }, { nome: "Totale GLS", voci: null, competenze: cg, trattenute: tg }];
}

/**
 * Di quali cedolini sono i numeri in testa all'Archivio buste. I filtri stanno sotto i numeri: senza questa riga non si saprebbe
 * di che mese, gruppo e station si parla.
 */
export const diCosaSono = (x: { q: string; gruppo: string; station: string; mese: string }): string =>
  x.q ? `Cedolini trovati cercando «${x.q}», in tutti i mesi` : `${x.gruppo === "SIC" ? "Dipendenti (SIC)" : "Somministrati (STD)"}, ${x.station || "tutte le station"}, busta di ${x.mese}`;

/**
 * Cosa scrivere quando per il mese, il gruppo e la station scelti non c'è nessun cedolino: nomina la station (di GLS o dei
 * somministrati un mese può mancare anche se le altre ce l'hanno) e dice i mesi che invece ci sono.
 */
export function fraseSenzaBuste(x: { mese: string; gruppo: string; station: string; mesi: { meseBusta: string; gruppo: string; station: string }[] }): string {
  const presenti = [...new Set(x.mesi.filter((m) => m.gruppo === x.gruppo && (!x.station || m.station === x.station)).map((m) => m.meseBusta))].sort();
  // l'anno si scrive solo se i mesi presenti non sono tutti dell'anno scelto
  const conAnno = presenti.some((m) => m.slice(0, 4) !== x.mese.slice(0, 4));
  const nome = (m: string) => (conAnno ? etichettaMese(m) : etichettaMese(m).replace(/ \d{4}$/, "")).toLowerCase();
  return `Per ${etichettaMese(x.mese).toLowerCase()} non ci sono cedolini dei ${x.gruppo === "SIC" ? "dipendenti" : "somministrati"}${x.station ? ` di ${x.station}` : ""}. ${presenti.length ? `Ci sono per: ${presenti.map(nome).join(", ")}.` : "Non ce ne sono per nessun mese."}`;
}
