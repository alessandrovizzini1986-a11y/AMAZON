import "server-only";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { oggiRoma } from "@/lib/compliance/dati";
import type { CorrezioneRicavo } from "@/domain/incentivi/vista";

/**
 * Incentivi Peak nei ricavi giorno per giorno, per Conto economico e Costo per pacco (titolare 16/12/2026): le correzioni di
 * `correzioniRicavi` (src/domain/incentivi/vista.ts) con la DS del sito (DVN5, DVN6 in DVN1, DLZ3 in DLZ2). Dalla stessa
 * verifica della pagina Incentivi Peak, in cache. Se il calcolo non riesce, nessuna correzione (i ricavi restano le fatture).
 */
export async function correzioniIncentivi(): Promise<CorrezioneRicavo[]> {
  try {
    const { incentiviPeak } = await import("@/lib/incentivi/peak");
    const x = await incentiviPeak(oggiRoma());
    return x.correzioni.map((c) => ({ ...c, ds: dsAmazon(c.ds) }));
  } catch {
    return [];
  }
}
