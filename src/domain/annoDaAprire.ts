import { meseSpostato } from "@/lib/mesi";

/**
 * Quale anno apre una pagina che ragiona per anno (costo per pacco, costo di una rotta, tagli della mattina…) quando
 * nell'indirizzo l'anno non c'è. A gennaio l'anno nuovo non ha ancora un mese completo: la pagina si aprirebbe vuota per
 * settimane. Allora vale l'anno prima, e la pagina lo dice. Chi sceglie l'anno a mano vede sempre quello che ha scelto.
 * Puro: chi legge i dati passa `leggi`, e l'anno prima si legge solo se serve (sono conti pesanti).
 */
export type AnnoAperto<T> = {
  anno: string; dati: T;
  /** l'anno di oggi, quando al suo posto si è aperto quello prima; null se la pagina mostra l'anno chiesto o quello di oggi */
  vuoto: string | null;
};

const ANNO = /^\d{4}$/, MESE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** L'anno scelto nell'indirizzo: quello scritto, o quello del mese scritto («?mese=2026-12»). null = non è stato scelto. */
export const annoScelto = (anno?: string | null, mese?: string | null): string | null =>
  anno && ANNO.test(anno) ? anno : mese && MESE.test(mese) ? mese.slice(0, 4) : null;

/** L'anno dell'ultimo mese finito: a gennaio è l'anno prima, perché dell'anno nuovo non può esserci un mese completo. */
export const annoUltimoMeseFinito = (oggi: string) => meseSpostato(oggi.slice(0, 7), -1).slice(0, 4);

/**
 * `buono` dice se l'anno letto ha qualcosa da mostrare. Di base si comincia dall'anno dell'ultimo mese finito; con
 * `mesiFiniti: false` da quello di oggi (i tagli contano i giorni in fattura, non i mesi completi). Se non è buono nemmeno
 * l'anno prima si resta su quello di oggi: la pagina dirà che il dato manca.
 */
export async function apriAnno<T>({ scelto, oggi, mesiFiniti = true, leggi, buono }: {
  scelto: string | null; oggi: string; mesiFiniti?: boolean; leggi: (anno: string) => Promise<T>; buono: (dati: T) => boolean;
}): Promise<AnnoAperto<T>> {
  if (scelto) return { anno: scelto, dati: await leggi(scelto), vuoto: null };
  const corrente = oggi.slice(0, 4), prima = String(Number(corrente) - 1);
  // a gennaio l'anno di oggi non si legge nemmeno: un mese finito non c'è
  const letto = !mesiFiniti || annoUltimoMeseFinito(oggi) === corrente ? { dati: await leggi(corrente) } : null;
  if (letto && buono(letto.dati)) return { anno: corrente, dati: letto.dati, vuoto: null };
  const datiPrima = await leggi(prima);
  if (buono(datiPrima)) return { anno: prima, dati: datiPrima, vuoto: corrente };
  return { anno: corrente, dati: letto ? letto.dati : await leggi(corrente), vuoto: null };
}

/** La riga che dice perché si vede l'anno prima. `manca`: cosa non c'è ancora («un mese completo», «nessuna rotta in fattura»). */
export const fraseAnnoPrima = (vuoto: string, anno: string, manca = "un mese completo") => `Nel ${vuoto} non c'è ancora ${manca}: questi sono i numeri del ${anno}.`;
