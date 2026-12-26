/**
 * Ricerca globale (Ctrl K e menu del telefono): oltre alle pagine trova station, targhe e, solo per il super admin, persone.
 * Regole pure, senza database: come si normalizza quello che si scrive e quando vale la pena chiedere al server.
 */
export type TipoRisultato = "station" | "targa" | "sim" | "persona" | "fattura" | "fornitore" | "portale";
export type Risultato = { tipo: TipoRisultato; href: string; label: string; descr: string };

export const TITOLO_TIPO: Record<TipoRisultato, string> = { station: "Station", targa: "Targhe", sim: "Numeri SIM", persona: "Persone (le vedi solo tu)", fattura: "Fatture Amazon", fornitore: "Fornitori: quanto abbiamo speso", portale: "Accessi ai portali" };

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

/**
 * Il numero di una fattura Amazon dentro quello che si è scritto: «INV-IT3JDBF-0002702», «0002702», «fattura 2702». Null se non c'è.
 * Quattro cifre da sole possono essere anche un telefono o una targa: qui basta che siano le ultime del numero.
 */
export function pezzoFattura(q: string): string | null {
  const inv = q.toUpperCase().match(/INV-?[A-Z0-9]+-?(\d{3,7})/)?.[1], sole = q.trim().match(/^(?:.*\bfatt?ur[ae]\b\D*)?0*(\d{3,7})$/i)?.[1];
  const n = inv ?? sole;
  return n ? String(Number(n)).padStart(4, "0") : null;
}

/** Il nome di una ditta: la parola più lunga che non è di uso comune («password arval» → «arval»). Null se non ce n'è una di almeno 4 lettere. */
const COMUNI = new Set("password accesso accessi portale sito fornitore fornitori fattura fatture quanto quanti spesa speso costo costi paghiamo pagato credenziali numero verde telefono azienda ditta noleggio furgone furgoni amazon castel maggiore busta paga presenze dipendente dipendenti autista autisti gasolio ferie malattia rotte rotta pacchi mese settimana station personale tracking contratto contratti scadenza stipendio stipendi file excel come dove quando quale quali chi oggi ieri".split(" "));
export function nomeDitta(q: string): string | null {
  return normalizza(q).split(/[^a-z0-9&]+/).filter((w) => w.length >= 4 && !COMUNI.has(w) && !/^\d+$/.test(w)).sort((a, b) => b.length - a.length)[0] ?? null;
}
