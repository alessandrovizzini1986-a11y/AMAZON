import { giornoRoma } from "@/domain/telematica";

/**
 * Da quando il giro del portale Amazon è fermo: una soglia sola per tutto il sito, la stessa del registro di completezza
 * (`portale`, ogni giorno entro 3 giorni). Decisa dal titolare il 24/12/2026; prima Controlli, Cruscotto e Costo per pacco
 * aspettavano 14 giorni. I giorni sono quelli del calendario di Roma, non le 24 ore.
 * Un giro porta i pacchi fino al giorno prima: tre giorni dopo il giro manca il primo giorno dovuto. Puro.
 */
export const GIORNI_GIRO_FERMO = 3;

/** Quanti giorni fa è stato fatto l'ultimo giro (0 = oggi). Null = mai. */
export function giorniDalGiro(ultimo: Date | string | null | undefined, oggi: string): number | null {
  if (!ultimo) return null;
  return Math.max(0, Math.round((Date.parse(oggi) - Date.parse(giornoRoma(new Date(ultimo)))) / 864e5));
}

/** Il giro va rifatto: mai fatto, o fatto tre giorni fa o prima. */
export const giroFermo = (giorni: number | null): boolean => giorni === null || giorni >= GIORNI_GIRO_FERMO;
/**
 * I pacchi non arrivano dove dovrebbero: l'ultimo giorno che c'è è di più di tre giorni fa (la stessa regola del registro).
 * Un giro fermato a metà (login, captcha) può aver già portato i pacchi: si dice «dati fermi» solo se lo sono davvero i pacchi.
 * Nei festivi senza consegne Amazon manda lo stesso le righe, con zero pacchi (visto sui dati del 2026): non servono eccezioni.
 */
export const pacchiFermi = (ultimoGiorno: string, oggi: string): boolean => Math.round((Date.parse(oggi) - Date.parse(ultimoGiorno)) / 864e5) > GIORNI_GIRO_FERMO;
/** «oggi», «ieri», «4 giorni fa», «mai». */
export const quantoFa = (giorni: number | null): string => (giorni === null ? "mai" : giorni === 0 ? "oggi" : giorni === 1 ? "ieri" : `${giorni} giorni fa`);
