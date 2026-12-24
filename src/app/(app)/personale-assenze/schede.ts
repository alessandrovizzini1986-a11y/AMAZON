/** Le schede della pagina Amazon: un argomento alla volta, ognuna con il suo indirizzo (?scheda=). I numeri di sintesi in alto restano sempre. */
export const SCHEDE = [
  ["assenteismo", "Assenteismo", "Station per mese e da inizio anno, con il dettaglio di ogni numero"],
  ["persone", "Chi è stato più assente", "Le persone con più giorni di assenza, station per station"],
  ["priorita", "Dove intervenire", "Le cose da sapere, la classifica per priorità, rischio e peso di ogni station"],
  ["andamento", "Andamento", "Mese per mese, SIC contro STD e station per mese"],
] as const;
export type Scheda = (typeof SCHEDE)[number][0];
