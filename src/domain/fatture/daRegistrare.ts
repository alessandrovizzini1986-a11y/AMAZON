/**
 * Da fattura letta dal PDF a fattura da registrare (numero, importi, periodo e righe), e divisione in lotti da massimo
 * 500 righe. La usano Fatture → Importa (PDF trascinati) e il giro del portale Amazon (PDF scaricati dal preferito):
 * stessa regola, stesse righe.
 */
import type { Fattura } from "./parser";
import type { RigaFatt } from "./righe";

const isoD = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export type FatturaDaRegistrare = {
  numero: string; ds: string; tipo: "Fattura" | "Nota di credito"; dataFattura: string; periodoDa: string; periodoA: string;
  importoDovuto: number; sommaTotale: number; sommaAvere: number; rifNotaCredito: string | null; pdfNome: string; pdfSha256: string;
  righe: RigaFatt[]; sostituisci?: boolean;
};

/** `righe` = le righe di questa fattura già convertite (eventualmente con MICRO/MACROAREA precompilate). */
export function fatturaDaRegistrare(numero: string, f: Fattura, file: string, sha256: string, righe: RigaFatt[], sostituisci = false): FatturaDaRegistrare {
  const primo = f.righe[0].Data;
  return {
    numero, ds: f.ds!, tipo: f.tipoDoc as FatturaDaRegistrare["tipo"], dataFattura: isoD(f.dataFattura) ?? isoD(f.periodoA) ?? isoD(primo)!, periodoDa: isoD(f.periodoDa) ?? isoD(primo)!,
    periodoA: isoD(f.periodoA) ?? isoD(f.righe[f.righe.length - 1].Data)!, importoDovuto: f.importoDovuto ?? f.sommaTotale, sommaTotale: f.sommaTotale, sommaAvere: f.sommaAvere,
    rifNotaCredito: f.rifNotaCredito, pdfNome: file, pdfSha256: sha256, righe, sostituisci,
  };
}

/** Lotti da massimo `max` righe (una fattura non si spezza). */
export function lottiFatture<T extends { righe: unknown[] }>(fatture: T[], max = 500): T[][] {
  const lotti: T[][] = [];
  let cur: T[] = [], n = 0;
  for (const f of fatture) {
    if (n + f.righe.length > max && cur.length) { lotti.push(cur); cur = []; n = 0; }
    cur.push(f); n += f.righe.length;
  }
  if (cur.length) lotti.push(cur);
  return lotti;
}
