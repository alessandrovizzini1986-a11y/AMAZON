/**
 * Calendario degli addobbi di Natale (piccolo: si carica sempre; gli addobbi solo in stagione).
 * - Dall'8 dicembre (Immacolata) al 6 gennaio: albero in basso a destra e lucine sotto la barra in alto.
 * - Dal 7 gennaio: alla prima pagina aperta (entro il 14) la Befana si porta via l'albero, una volta sola per computer.
 */
export type Periodo = "albero" | "befana";
export const CHIAVE_BEFANA = "fleet:befana";
export const CHIAVE_PROVA = "fleet:natale-prova";

export function periodoNatale(d: Date, befanaPassata: number | null): Periodo | null {
  const m = d.getMonth(), g = d.getDate();
  if ((m === 11 && g >= 8) || (m === 0 && g <= 6)) return "albero";
  if (m === 0 && g >= 7 && g <= 14 && befanaPassata !== d.getFullYear()) return "befana";
  return null;
}

/** Per provarli fuori stagione: ?natale=albero, ?natale=befana (valgono per la scheda aperta), ?natale=via per tornare normali. */
export function dataDiProvaNatale(v: string | null): Date | null {
  const anno = new Date().getFullYear();
  if (v === "albero") return new Date(anno, 11, 20, 12);
  if (v === "befana") return new Date(anno + 1, 0, 7, 12);
  return null;
}
