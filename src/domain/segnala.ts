/**
 * «Richieste modifica» (fino al 28/12/2026 «Scrivi all'ufficio»: il titolare, «non la chiamare ufficio»): i messaggi che un utente
 * manda senza passare dall'assistente (titolare 21/12/2026: «una chat,
 * senza intelligenza artificiale, per caricare richieste di modifiche, screenshot di errori e allegati»).
 * Finiscono tra le richieste di modifica (RichiestaSviluppo), da approvare. Qui le regole, senza database.
 */
export const TIPI_MESSAGGIO = { ERRORE: "Un errore del sito", MODIFICA: "Una modifica", SUGGERIMENTO: "Un suggerimento", ALTRO: "Altro" } as const;
export type TipoMessaggio = keyof typeof TIPI_MESSAGGIO;

export const MAX_ALLEGATI = 5;
/** un allegato: 3,5 MB; tutti insieme 4 MB (chi ospita il sito accetta 4,5 MB per invio; le foto grandi si rimpiccioliscono prima) */
export const MAX_ALLEGATO = 3.5 * 1024 * 1024, MAX_TOTALE = 4 * 1024 * 1024;
/** un'immagine più pesante di così si rimpicciolisce nel browser prima di allegarla */
export const IMMAGINE_DA_RIDURRE = 700 * 1024, LATO_IMMAGINE = 1800;
export const MAX_AL_GIORNO = 20;

/** Il titolo della richiesta: il tipo e l'inizio del testo, su una riga. */
export function titoloMessaggio(tipo: TipoMessaggio, testo: string): string {
  const riga = testo.replace(/\s+/g, " ").trim();
  const inizio = riga.length > 90 ? `${riga.slice(0, 89).trimEnd()}…` : riga;
  return `${tipo === "ERRORE" ? "Errore" : tipo === "MODIFICA" ? "Richiesta" : tipo === "SUGGERIMENTO" ? "Suggerimento" : "Messaggio"}: ${inizio}`;
}

/** Perché un insieme di allegati non si può mandare, o null se va bene. */
export function allegatiNonValidi(file: { name: string; size: number }[]): string | null {
  if (file.length > MAX_ALLEGATI) return `Puoi allegare al massimo ${MAX_ALLEGATI} file per richiesta.`;
  const grande = file.find((f) => f.size > MAX_ALLEGATO);
  if (grande) return `«${grande.name}» è troppo grande: ogni file può pesare al massimo 3,5 MB.`;
  if (file.reduce((s, f) => s + f.size, 0) > MAX_TOTALE) return "Gli allegati insieme pesano troppo: al massimo 4 MB per richiesta. Mandane meno, o in due richieste.";
  return null;
}

/** Lo stato di una richiesta, detto a chi l'ha scritta. */
export const STATO_MESSAGGIO: Record<string, { testo: string; classe: string }> = {
  DA_APPROVARE: { testo: "Arrivata al titolare", classe: "badge-info" },
  NUOVA: { testo: "Letta: verrà fatta", classe: "badge-warn" },
  IN_LAVORO: { testo: "Ci stanno lavorando", classe: "badge-warn" },
  FATTA: { testo: "Fatta", classe: "badge-ok" },
  SCARTATA: { testo: "Non verrà fatta", classe: "badge-neutral" },
};
