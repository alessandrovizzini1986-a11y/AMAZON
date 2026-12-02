/** Archivio condiviso dei file trascinati nelle pagine: regole pure (testate). */

/** Quanti giorni un file resta sul sito dall'ultimo caricamento. Dopo restano i riepiloghi che ogni pagina salva. */
export const GIORNI_CONDIVISI = 90;

type Utente = { id: string; role: string; superAdmin?: boolean; nascosti?: string[] };

/**
 * Chi vede un file condiviso:
 * - riservato: il super admin e gli utenti scelti da lui;
 * - gli altri: chi può aprire la pagina da cui è stato caricato (stesso permesso, voce di menu non nascosta).
 */
export function vedeFile<U extends Utente>(
  user: U,
  f: { riservato: boolean; pagina: string; caricatoDaId?: string },
  riservati: string[],
  puoAprire: (u: U, pagina: string) => boolean,
): boolean {
  if (user.superAdmin || (f.caricatoDaId && f.caricatoDaId === user.id)) return true;
  if (f.riservato) return riservati.includes(user.id);
  return puoAprire(user, f.pagina);
}
