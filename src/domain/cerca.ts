/**
 * Ricerca globale (Ctrl K e menu del telefono): oltre alle pagine trova station, targhe e, solo per il super admin, persone.
 * Regole pure, senza database: come si normalizza quello che si scrive e quando vale la pena chiedere al server.
 */
export type TipoRisultato = "station" | "targa" | "sim" | "persona";
export type Risultato = { tipo: TipoRisultato; href: string; label: string; descr: string };

export const TITOLO_TIPO: Record<TipoRisultato, string> = { station: "Station", targa: "Targhe", sim: "Numeri SIM", persona: "Persone (le vedi solo tu)" };

/** Testo senza accenti, minuscolo, spazi singoli. */
export const normalizza = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Una targa si cerca senza spazi né trattini e in maiuscolo: "gd 076-dp" → "GD076DP". Null se non può essere un pezzo di targa. */
export function pezzoTarga(q: string): string | null {
  const t = q.toUpperCase().replace(/[\s\-.]/g, "");
  return /^[A-Z0-9]{3,8}$/.test(t) && /\d/.test(t) ? t : null;
}

/**
 * Un pezzo di numero di telefono: solo cifre (spazi, punti, trattini e il prefisso +39 si tolgono), almeno 4.
 * "333 12 34" → "3331234". Null se non è un numero.
 */
export function pezzoNumero(q: string): string | null {
  const t = q.replace(/[\s\-./()]/g, "").replace(/^(\+|00)39(?=\d{6,})/, "");
  return /^\d{4,13}$/.test(t) ? t : null;
}

/**
 * Le parole di un nome (almeno 2 lettere ciascuna, al massimo 3): ognuna deve essere l'inizio di una parola del nome
 * ("ros" trova ROSSI, non BAROSI). Con una cifra non è un nome (è una targa o una station): nessuna parola.
 */
export const paroleNome = (q: string) => (/\d/.test(q) ? [] : normalizza(q).split(" ").filter((w) => w.length >= 2 && /^[a-z']+$/.test(w)).slice(0, 3));

/** Si chiede al server solo da 2 caratteri in su (le pagine si cercano subito, nel browser). */
export const daCercare = (q: string) => q.trim().length >= 2;
