import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { totaliRun } from "@/domain/fatture/rimborsi";
import { etichettaTaglio, q8FinoAlTaglio, taglioPerDs, type RigaFattura, type Rifornimento } from "@/domain/fatture/carburanteKm";

/** Da dove viene la spesa di carburante del mese. */
export type FonteCarburante = "consuntivo" | "q8-taglio" | "q8-mese" | "nessuna";
export type SpesaCarburante = { perDs: Record<string, number | null>; fonte: FonteCarburante; nota: string };
export type RigaConsuntivoCarburante = { mese: string; voce: string; ds: string; importo: number };

const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Spesa di carburante Amazon del mese per DS: una regola sola, usata da Rimborsi e da Conto economico.
 * 1. consuntivo contabile (CostoConsuntivo, voce CARBURANTE) se il mese ce l'ha;
 * 2. altrimenti i rifornimenti Q8 del mese (Q8Transazione) fino all'ultimo giorno in fattura di ogni DS
 *    (taglioPerDs: per un mese chiuso e fatturato tutto è la fine del mese);
 * 3. altrimenti l'ultima elaborazione Q8 del mese (mese intero);
 * 4. altrimenti niente (null).
 */
export function spesaCarburanteMese(p: {
  mese: string;
  dsList?: string[];
  consuntivo: RigaConsuntivoCarburante[];
  rifornimenti: Rifornimento[];
  righeFattura: RigaFattura[];
  run: { totaliJson: unknown; nomeFile?: string | null } | null;
}): SpesaCarburante {
  const { mese: m } = p;
  const dsList = p.dsList ?? DS_FATTURATO;
  const cons = p.consuntivo.filter((c) => c.mese === m && c.voce === "CARBURANTE");
  if (cons.length) {
    const somma = new Map<string, number>();
    for (const c of cons) somma.set(c.ds, (somma.get(c.ds) ?? 0) + c.importo);
    return { perDs: Object.fromEntries(dsList.map((ds) => [ds, r2(somma.get(ds) ?? 0)])), fonte: "consuntivo", nota: "costo da consuntivo contabile (mese di registrazione: i pedaggi sono di solito del mese prima)" };
  }
  const delMese = p.rifornimenti.filter((x) => x.giorno.startsWith(m));
  if (delMese.length) {
    const taglio = taglioPerDs(p.righeFattura, m, dsList);
    const costo = q8FinoAlTaglio(delMese, taglio, m);
    const t = [...new Set(Object.values(taglio).filter(Boolean))];
    const nota = t.length === 1 && Object.values(taglio).every(Boolean) ? `Q8 dal 1° al ${etichettaTaglio(t[0])}, ultimo giorno in fattura` : `Q8 fino all'ultimo giorno in fattura di ogni DS: ${dsList.map((d) => `${d} ${etichettaTaglio(taglio[d])}`).join(", ")}`;
    return { perDs: Object.fromEntries(dsList.map((ds) => [ds, costo[ds] ?? null])), fonte: "q8-taglio", nota: `${nota} (dettaglio in Gasolio: spesa e rimborso)` };
  }
  if (p.run) {
    const tot = totaliRun(p.run.totaliJson, dsList);
    return { perDs: Object.fromEntries(dsList.map((ds) => [ds, tot[ds] ?? 0])), fonte: "q8-mese", nota: `Q8: ${p.run.nomeFile ?? "elaborazione"} (mese intero)` };
  }
  return { perDs: Object.fromEntries(dsList.map((ds) => [ds, null])), fonte: "nessuna", nota: "Q8 del mese non elaborato" };
}

/**
 * La stessa regola per chi lavora giorno per giorno (Cruscotto): nei mesi con il consuntivo contabile del carburante
 * i rifornimenti Q8 di quel mese si tolgono e al loro posto c'è il costo contabile di ogni DS, messo al giorno 1
 * (il consuntivo vale per il mese intero, come in `spesaCarburanteMese`). Gli altri mesi restano i rifornimenti Q8.
 */
export function rifornimentiConConsuntivo<T extends { ds: string; giorno: string; euro: number }>(
  rifornimenti: T[],
  consuntivo: RigaConsuntivoCarburante[],
  nuovo: (ds: string, giorno: string, euro: number) => T,
): { righe: T[]; mesiContabili: string[] } {
  const cons = consuntivo.filter((c) => c.voce === "CARBURANTE");
  const mesi = new Set(cons.map((c) => c.mese));
  const somma = new Map<string, number>();
  for (const c of cons) somma.set(`${c.mese}|${c.ds}`, (somma.get(`${c.mese}|${c.ds}`) ?? 0) + c.importo);
  const righe = [
    ...rifornimenti.filter((r) => !mesi.has(r.giorno.slice(0, 7))),
    ...[...somma].map(([k, euro]) => { const [m, ds] = k.split("|"); return nuovo(ds, `${m}-01`, r2(euro)); }),
  ];
  return { righe, mesiContabili: [...mesi].sort() };
}
