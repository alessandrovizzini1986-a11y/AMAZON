import "server-only";
import { costiPerRotta, type DentroVoce } from "@/lib/conto/perRotta";
import { totaliMandato } from "@/lib/gls/controllo";
import { pacchiPerMese, type PacchiMese } from "@/domain/gls/perPacco";
import type { MeseCosti } from "@/domain/conto/perRotta";

export type CostiPerPaccoGls = { anno: string; mesi: MeseCosti[]; pacchi: PacchiMese[]; altri: Record<string, DentroVoce[]> };

/**
 * I costi di GLS mese per mese (gli stessi di «Quanto costa una rotta», dal Conto economico) e i pacchi dei mandati degli
 * stessi mesi (gli stessi totali del controllo giornaliero). Nessuna lettura nuova: due funzioni che il sito ha già.
 */
export async function costiPerPaccoGls(anno: string): Promise<CostiPerPaccoGls> {
  const [d, giorni] = await Promise.all([costiPerRotta("gls", anno), totaliMandato()]);
  return { anno, mesi: d.mesi, pacchi: pacchiPerMese(giorni.filter((g) => g.data.startsWith(anno))), altri: d.altri };
}
