/**
 * Chi ha ancora l'accesso. Il cookie dura 12 ore e non sa se nel frattempo l'accesso è stato tolto: lo si guarda sul database
 * a ogni pagina (titolare 26/12/2026: chi viene disattivato mentre è dentro deve uscire subito).
 * `undefined` = la lettura non è riuscita: nessuno esce per un database che non risponde. `null` = l'utenza non c'è più.
 */
export const accessoTolto = (utente: { active: boolean } | null | undefined): boolean => utente !== undefined && !utente?.active;

/** Dove passa chi non ha più l'accesso: lì il cookie si cancella (una pagina non può farlo) e si arriva al login. */
export const PAGINA_USCITA = "/login/uscita";

/**
 * Il perché, per la pagina di accesso: un cookie senza dati, per un'ora (vale per tutto il sito: con il solo /login il browser non lo leggeva arrivando da un clic). Non sta nell'indirizzo perché
 * chi viene fermato può essere una chiamata di sfondo (la mappa, la ricerca): la persona arriva al login solo con il clic dopo.
 */
export const COOKIE_TOLTO = "fleet_tolto";
