/**
 * Classifica arcade del mini gioco di Natale "L'ultima consegna della Vigilia" (pagina di accesso).
 * Come nei cabinati: sigla di 3 lettere, i 10 punteggi migliori della stagione. Nessun dato personale.
 */
export const DURATA_PARTITA_MS = 90_000;
export const POSTI_CLASSIFICA = 10;
/** oltre questo punteggio la partita non è credibile (il massimo teorico in 90 secondi è molto più basso) */
export const PUNTI_MAX = 20_000;
/** tra la partenza e il salvataggio: almeno la durata della partita (meno un margine), al massimo mezz'ora */
export const ATTESA_MIN_MS = DURATA_PARTITA_MS - 5_000, ATTESA_MAX_MS = 30 * 60_000;

/** sigle che non si possono scrivere su una pagina di lavoro */
const VIETATE = new Set(["CAZ", "CUL", "FIG", "TET", "PUT", "TRO", "VAF", "FAN", "MER", "SEX", "ASS", "FUK", "FCK", "KKK", "NAZ", "SSS", "DIO", "GAY", "WTF", "STR"]);

export const siglaPulita = (s: string) => s.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 3);
export const siglaValida = (s: string) => /^[A-Z]{3}$/.test(s) && !VIETATE.has(s);

export type Voto = "Rookie" | "Corriere" | "Veterano" | "Top DSP";
export function voto(punti: number): Voto {
  return punti >= 3000 ? "Top DSP" : punti >= 1500 ? "Veterano" : punti >= 500 ? "Corriere" : "Rookie";
}

export type Riga = { sigla: string; punti: number };
/** entra in classifica se ci sono posti liberi o se batte l'ultimo (a parità vince chi c'era prima) */
export function entraInClassifica(top: Riga[], punti: number, posti = POSTI_CLASSIFICA): boolean {
  if (punti <= 0) return false;
  if (top.length < posti) return true;
  return punti > Math.min(...top.slice(0, posti).map((r) => r.punti));
}

/** controlli del server su un punteggio arrivato da una pagina pubblica */
export function punteggioCredibile(x: { punti: number; pacchi: number; consegne: number; multe: number; trascorsiMs: number }): string | null {
  if (!Number.isInteger(x.punti) || x.punti < 0 || x.punti > PUNTI_MAX) return "punteggio fuori scala";
  if (x.trascorsiMs < ATTESA_MIN_MS) return "partita troppo breve";
  if (x.trascorsiMs > ATTESA_MAX_MS) return "partita scaduta";
  if (x.consegne > x.pacchi || x.pacchi > 200 || x.multe > 200) return "numeri incoerenti";
  // un pacco vale al massimo 500 punti (Prime, combo ×5, turbo), una consegna 600: niente pacchi, niente punteggi alti
  if (x.punti > 300 + x.pacchi * 500 + x.consegne * 600) return "punteggio incoerente";
  return null;
}
