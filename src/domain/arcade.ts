/**
 * Classifica arcade del mini gioco di Natale "L'ultima consegna della Vigilia" (pagina di accesso).
 * Come nei cabinati anni '90: 3 vite, livelli, sigla di 3 lettere, i 10 punteggi migliori della stagione. Nessun dato personale.
 */
export const VITE_INIZIALI = 3, VITE_MAX = 5;
/** una vita in più ogni 5.000 punti */
export const PUNTI_VITA = 5_000;
export const POSTI_CLASSIFICA = 10;
/** oltre questo punteggio la partita non è credibile */
export const PUNTI_MAX = 500_000;
/** tra la partenza e il salvataggio: al massimo due ore */
export const ATTESA_MAX_MS = 2 * 3600_000;

/** consegne da fare per finire il livello */
export const quotaLivello = (livello: number) => 4 + livello;
/** nomi dei livelli: dopo il quinto si ricomincia, più veloci ("giro 2") */
export const LIVELLI = ["VIA EMILIA", "CENTRO STORICO", "TANGENZIALE", "COLLI INNEVATI", "BUFERA DI NEVE"];
export const nomeLivello = (l: number) => `${LIVELLI[(l - 1) % LIVELLI.length]}${l > LIVELLI.length ? ` · GIRO ${Math.floor((l - 1) / LIVELLI.length) + 1}` : ""}`;
/** bonus di fine livello: 1000 per livello, 500 se senza multe, 20 per pacco rimasto a bordo */
export const bonusLivello = (livello: number, multe: number, scorta: number) => 1000 * livello + (multe === 0 ? 500 : 0) + 20 * scorta;

/** sigle che non si possono scrivere su una pagina di lavoro */
const VIETATE = new Set(["CAZ", "CUL", "FIG", "TET", "PUT", "TRO", "VAF", "FAN", "MER", "SEX", "ASS", "FUK", "FCK", "KKK", "NAZ", "SSS", "DIO", "GAY", "WTF", "STR"]);

export const siglaPulita = (s: string) => s.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 3);
export const siglaValida = (s: string) => /^[A-Z]{3}$/.test(s) && !VIETATE.has(s);

export type Voto = "Rookie" | "Corriere" | "Veterano" | "Top DSP";
/** il voto dipende dal livello raggiunto */
export function voto(livello: number): Voto {
  return livello >= 6 ? "Top DSP" : livello >= 4 ? "Veterano" : livello >= 2 ? "Corriere" : "Rookie";
}

export type Riga = { sigla: string; punti: number };
/** entra in classifica se ci sono posti liberi o se batte l'ultimo (a parità vince chi c'era prima) */
export function entraInClassifica(top: Riga[], punti: number, posti = POSTI_CLASSIFICA): boolean {
  if (punti <= 0) return false;
  if (top.length < posti) return true;
  return punti > Math.min(...top.slice(0, posti).map((r) => r.punti));
}

/** controlli del server su un punteggio arrivato da una pagina pubblica */
export function punteggioCredibile(x: { punti: number; pacchi: number; consegne: number; multe: number; livello: number; trascorsiMs: number }): string | null {
  if (!Number.isInteger(x.punti) || x.punti < 0 || x.punti > PUNTI_MAX) return "punteggio fuori scala";
  if (!Number.isInteger(x.livello) || x.livello < 1 || x.livello > 99) return "livello fuori scala";
  if (x.trascorsiMs > ATTESA_MAX_MS) return "partita scaduta";
  if (x.consegne > x.pacchi || x.pacchi > 5000 || x.multe > 5000) return "numeri incoerenti";
  // per passare di livello servono le consegne della quota
  let servono = 0;
  for (let l = 1; l < x.livello; l++) servono += quotaLivello(l);
  if (x.consegne < servono) return "livello non raggiunto";
  // ogni consegna chiede almeno mezzo secondo di strada; la partenza ha 3 secondi di conto alla rovescia
  if (x.trascorsiMs < 3_000 + x.consegne * 500) return "partita troppo breve";
  // pacchi al massimo 500 punti l'uno, consegne 600, più i bonus dei livelli finiti
  let bonus = 0;
  for (let l = 1; l < x.livello; l++) bonus += bonusLivello(l, 0, 9);
  if (x.punti > 300 + x.pacchi * 500 + x.consegne * 600 + bonus) return "punteggio incoerente";
  return null;
}
