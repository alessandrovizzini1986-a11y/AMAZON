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

/**
 * Come una rotta vera: si parte dalla station con il furgone carico, ogni porta è una fermata (un pacco),
 * a fine rotta si torna in station. DCR = pacchi consegnati / pacchi caricati.
 */
export const pacchiRotta = (livello: number) => 8 + 2 * livello;
/** sotto questo DCR la rotta è bocciata: una vita in meno e si rifà */
export const DCR_MINIMO = 50;
export const dcr = (consegnati: number, caricati: number) => (caricati > 0 ? Math.round((consegnati / caricati) * 1000) / 10 : 0);
export type Fascia = "FANTASTIC" | "GREAT" | "FAIR" | "POOR";
export const fasciaDcr = (p: number): Fascia => (p >= 98 ? "FANTASTIC" : p >= 90 ? "GREAT" : p >= 75 ? "FAIR" : "POOR");
/** nomi delle rotte: dopo la quinta si ricomincia, più veloci ("giro 2") */
export const LIVELLI = ["VIA EMILIA", "CENTRO STORICO", "TANGENZIALE", "COLLI INNEVATI", "BUFERA DI NEVE"];
export const nomeLivello = (l: number) => `${LIVELLI[(l - 1) % LIVELLI.length]}${l > LIVELLI.length ? ` · GIRO ${Math.floor((l - 1) / LIVELLI.length) + 1}` : ""}`;
/** bonus di fine rotta: 1000 × livello in proporzione al DCR, +1000 con il 100%, +500 senza multe */
export const bonusRotta = (livello: number, dcrRotta: number, multe: number) => Math.round(1000 * livello * dcrRotta / 100) + (dcrRotta >= 100 ? 1000 : 0) + (multe === 0 ? 500 : 0);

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

/** controlli del server su un punteggio arrivato da una pagina pubblica (pacchi = caricati in tutta la partita) */
export function punteggioCredibile(x: { punti: number; pacchi: number; consegne: number; multe: number; livello: number; dcr: number; trascorsiMs: number }): string | null {
  if (!Number.isInteger(x.punti) || x.punti < 0 || x.punti > PUNTI_MAX) return "punteggio fuori scala";
  if (!Number.isInteger(x.livello) || x.livello < 1 || x.livello > 99) return "livello fuori scala";
  if (x.trascorsiMs > ATTESA_MAX_MS) return "partita scaduta";
  if (x.consegne > x.pacchi || x.pacchi > 5000 || x.multe > 5000) return "numeri incoerenti";
  if (Math.abs(dcr(x.consegne, x.pacchi) - x.dcr) > 0.2) return "DCR incoerente";
  // per passare una rotta serve almeno metà delle consegne; i pacchi caricati sono almeno quelli delle rotte fatte
  let servono = 0, caricati = 0, bonus = 0;
  for (let l = 1; l < x.livello; l++) { servono += Math.ceil(pacchiRotta(l) * DCR_MINIMO / 100); caricati += pacchiRotta(l); bonus += bonusRotta(l, 100, 0); }
  if (x.consegne < servono || x.pacchi < caricati) return "livello non raggiunto";
  // ogni consegna chiede almeno mezzo secondo di strada; la partenza ha 3 secondi di conto alla rovescia
  if (x.trascorsiMs < 3_000 + x.consegne * 500) return "partita troppo breve";
  // consegna al massimo 1200 punti (Prime, perfetta, serie ×5, caffè), stelle al massimo 100 l'una (una ogni 0,3 secondi), più i bonus
  if (x.punti > 300 + x.consegne * 1200 + Math.ceil(x.trascorsiMs / 300) * 100 + bonus + 1000 * x.livello) return "punteggio incoerente";
  return null;
}
