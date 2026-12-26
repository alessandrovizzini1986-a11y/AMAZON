/** Un codice breve da dettare o fotografare: E + giorno e mese + 4 caratteri (senza 0/O e 1/I, che si confondono). */
export function codiceErrore(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", d = new Date();
  const gm = `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}`;
  return `E${gm}-${Array.from({ length: 4 }, () => a[Math.floor(Math.random() * a.length)]).join("")}`;
}

/**
 * Manda al registro un errore del browser (api/errore-client, AuditLog "errore.client" con il codice nel meta) e
 * restituisce il codice da mostrare. Non fa mai fallire chi lo chiama.
 */
export function segnalaErrore(dove: string, e: unknown, digest?: string): string {
  const codice = codiceErrore();
  try {
    const err = e instanceof Error ? e : new Error(String(e));
    void fetch("/api/errore-client", {
      method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
      body: JSON.stringify({ codice, dove, messaggio: err.message, stack: err.stack?.split("\n").slice(0, 12).join("\n"), url: location.pathname, digest }),
    }).catch(() => null);
  } catch { /* niente */ }
  return codice;
}

/**
 * È un errore da versione vecchia? Il telefono aveva una pagina di prima dell'ultima pubblicazione e cerca cose che il
 * sito nuovo non ha più: pezzi di programma (chunk) oppure il codice interno di un pulsante (server action: cambia a
 * ogni pubblicazione; «Server Action … was not found on the server»).
 */
export function eVersioneVecchia(e: unknown): boolean {
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Importing a module script failed|Failed to load module script|UnrecognizedActionError|Server Action .{0,80}not found|failed-to-find-server-action/i.test(m);
}

/** Dopo una ricarica automatica non se ne fa un'altra per questo tempo: niente giri infiniti. */
export const PAUSA_RICARICA_MS = 60_000;

/** Si può ricaricare da soli? Sì se non lo si è già fatto da poco (ultima = quando, in millisecondi; null = mai). */
export function puoRicaricare(ultima: number | null, adesso: number): boolean {
  return ultima === null || !Number.isFinite(ultima) || adesso - ultima > PAUSA_RICARICA_MS;
}

/**
 * Errore da versione vecchia: si ricarica la pagina da soli, così arriva la versione nuova. Una volta sola al minuto
 * (prima era una volta sola per tutta la sessione: alla seconda pubblicazione della giornata non ricaricava più).
 */
export function ricaricaSeVersioneVecchia(e: unknown): boolean {
  if (!eVersioneVecchia(e)) return false;
  try {
    const v = sessionStorage.getItem("ricaricata-per-versione"), ultima = v === null ? null : Number(v);
    // "1" è il segno che lasciava la regola di prima: vale come «mai»
    if (!puoRicaricare(ultima !== null && ultima > 1 ? ultima : null, Date.now())) return false;
    sessionStorage.setItem("ricaricata-per-versione", String(Date.now()));
  } catch { return false; }
  location.reload();
  return true;
}

/** L'errore è un messaggio scritto da noi per chi legge? No se viene dalla rete, dal programma, o da Next (che sul sito pubblicato toglie il testo vero). */
function messaggioNostro(e: unknown): string | null {
  if (typeof e === "string") return e.trim() || null;
  if (!(e instanceof Error) || e instanceof DOMException || "digest" in e || ["TypeError", "ReferenceError", "RangeError", "SyntaxError", "ZodError", "AbortError", "TimeoutError"].includes(e.name)) return null;
  const m = e.message.trim();
  if (!m || /^[[{]/.test(m) || /Server Components render|unexpected response|Failed to fetch|fetch failed|Load failed|NetworkError|network connection|timed out|Cannot read|is not (a function|defined)|undefined is not/i.test(m)) return null;
  return m;
}
const AGGIORNATO = "Il sito è stato aggiornato mentre la pagina era aperta. Ricaricala e riprova.";

/**
 * Cosa dire quando un salvataggio finisce in errore. Se la risposta non è arrivata il sito può aver salvato lo stesso: mai «non ho
 * salvato». Un rifiuto con la sua ragione il server lo dà come risposta (`{ errore }`): lanciato, il suo testo non arriva al browser.
 */
export const erroreSalvando = (e: unknown): string => (eVersioneVecchia(e) ? AGGIORNATO : messaggioNostro(e) ?? "Non ho avuto risposta: non so se è stato salvato. Ricarica la pagina e controlla prima di rifarlo.");

/** Lo stesso per una lettura: qui non c'è niente che possa essersi salvato. */
export const erroreLeggendo = (e: unknown): string => (eVersioneVecchia(e) ? AGGIORNATO : messaggioNostro(e) ?? "Non riesco a leggere i dati adesso. Ricarica la pagina.");
