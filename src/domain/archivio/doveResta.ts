import { GIORNI_CONDIVISI } from "./condivisi";

/**
 * Dove resta il file che si trascina in una zona di caricamento (24/12/2026). La frase la scrive la zona da sola, dai suoi
 * parametri: prima ogni testo la diceva per conto suo e parecchi erano rimasti indietro («il file non va al sito», quando la
 * zona lo mette nell'archivio del sito per 90 giorni). Null = la zona non lo sa dire (i tracking hanno il loro archivio, o
 * decide la pagina file per file) e lo dice il testo della pagina.
 * `corta` (26/12/2026) = quello che conta sotto il pulsante: per quanto resta sul sito e chi lo vede. Il PC e i limiti di peso stanno
 * nella frase intera, che si legge nel «?»; la zona scrive l'intera anche fuori quando il «?» non c'è o un file supera il limite.
 */
export function doveRestaIlFile(z: { archivio: boolean; condividi: boolean | "a-parte"; riservato: boolean; suoArchivio?: boolean; giorniPc: number; mbPc: number; mbSito: number }, corta = false): string | null {
  if (z.suoArchivio || z.condividi === "a-parte") return null;
  if (!z.archivio) return "non resta da nessuna parte, né su questo PC né sul sito. Per riusarlo, trascinalo di nuovo.";
  if (!z.condividi) return `resta solo su questo PC, per ${z.giorniPc} giorni. Non va sul sito.${corta ? "" : ` Sopra i ${z.mbPc} MB non resta: tieni la tua copia.`}`;
  const chi = z.riservato ? "Lì lo vedono chi l'ha caricato, il titolare e chi sceglie lui." : "Lì lo vede chi può aprire questa pagina.";
  if (corta) return `resta sul sito ${GIORNI_CONDIVISI} giorni. ${chi}`;
  return `resta su questo PC per ${z.giorniPc} giorni e nell'archivio del sito per ${GIORNI_CONDIVISI}. ${chi} Sopra i ${z.mbSito} MB resta solo su questo PC, sopra i ${z.mbPc} non resta: tieni la tua copia.`;
}
