/**
 * Il Fine mese dell'ufficio prima di premere il pulsante: questo mese è già stato controllato? Sono due fatti diversi e si
 * dicono tutti e due: il controllo salvato (serve il pulsante «Salva il controllo») e le ore del mese salvate per Buste paga
 * (si salvano da sole a ogni controllo). Quello che il sito non sa non si dice.
 */
import type { OreSalvate } from "@/domain/presenze/oreSalvate";
import type { Invio } from "@/domain/percorsi/lavori";

export function fraseStatoMese(x: {
  /** «novembre 2026» */ nomeMese: string;
  /** giorno dell'ultimo controllo salvato («2/12/2026»); null = nessuno; undefined = non si sa */ ultimo: string | null | undefined;
  /** cosa aveva trovato quel controllo: righe salvate e quante non sono ancora chiuse */ trovate?: { nAlert: number; aperti: number };
  /** null = non si sa */ ore: OreSalvate | null;
}): string | null {
  const Mese = x.nomeMese.charAt(0).toUpperCase() + x.nomeMese.slice(1), ore = x.ore;
  // solo quante righe aveva trovato: che tornasse tutto non si dice, perché poteva mancare un file
  const t = x.trovate, esito = !t ? "" : !t.nAlert ? " e non aveva trovato righe da guardare" : ` e aveva trovato ${t.nAlert === 1 ? "una riga" : `${t.nAlert} righe`} da guardare, ${t.aperti ? `${t.aperti} ancora ${t.aperti === 1 ? "aperta" : "aperte"}` : t.nAlert === 1 ? "già chiusa" : "tutte chiuse"}`;
  if (x.ultimo === null && ore?.fatte === 0) return `${Mese} non è ancora stato controllato.`;
  const frasi = [
    x.ultimo ? `${Mese}: l'ultimo controllo salvato è del ${x.ultimo}${esito}.` : x.ultimo === null ? `Per ${x.nomeMese} non c'è ancora un controllo salvato.` : null,
    !ore ? null : !ore.mancano.length ? "Le ore per Buste paga sono salvate per tutte le station."
      : ore.fatte === 0 ? "Le ore per Buste paga non sono salvate per nessuna station."
        : `Le ore per Buste paga non sono salvate per tutti: ${ore.mancano.length === 1 ? "manca" : "mancano"} ${ore.mancano.map((k) => k.replace(" SIC", " dipendenti").replace(" STD", " somministrati")).join(", ")}.`,
  ].filter(Boolean);
  return frasi.length ? frasi.join(" ") : null;
}

/** Il controllo salvato di un mese, tra gli ultimi `limite` letti: undefined se il mese è più vecchio del più vecchio che si vede. */
export function ultimoSalvato(runs: readonly { a: string; eseguitoIl: string }[], mese: string, limite = 20): string | null | undefined {
  const mie = runs.filter((r) => r.a.slice(0, 7) === mese).map((r) => r.eseguitoIl).sort();
  if (mie.length) return mie[mie.length - 1];
  return runs.length >= limite && mese < runs.map((r) => r.a.slice(0, 7)).sort()[0] ? undefined : null;
}

/** «Segnato il 02/01/2031, 09:15 da …: 390 persone con le ore salvate.» `quando` = data e ora già scritte. */
export const fraseInvio = (v: Invio, quando: string): string =>
  `Segnato il ${quando}${v.da ? ` da ${v.da}` : ""}: ${v.righe ? `${v.righe.toLocaleString("it-IT", { useGrouping: "always" })} ${v.righe === 1 ? "persona" : "persone"} con le ore del mese salvate sul sito` : "sul sito le ore del mese non erano ancora salvate"}.`;
