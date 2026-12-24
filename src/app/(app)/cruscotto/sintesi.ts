import type { Novita } from "@/lib/novita";

/**
 * «Cosa è cambiato» senza le notti che il riquadro «Furgoni a casa di un lavoratore», subito sopra, elenca già (stesso giorno
 * e stessa targa). Restano le notti degli altri giorni e quelle giustificate o confermate. Se il riquadro non si è letto,
 * `mostrate` è vuoto e non si toglie niente. Si filtra prima di tagliare l'elenco e di contare le altre.
 */
export function senzaNottiGiaMostrate(novita: Novita[], mostrate: { giorno: string; targa: string }[]): Novita[] {
  const gia = new Set(mostrate.map((n) => `${n.giorno}|${n.targa}`));
  return novita.filter((n) => !n.targa || !gia.has(`${n.giorno}|${n.targa}`));
}
