/** Le schede della pagina Amazon: un argomento alla volta, ognuna con il suo indirizzo (?scheda=). I numeri di sintesi in alto restano sempre. */
export const SCHEDE = [
  ["assenteismo", "Assenteismo", "station per station, mese per mese"],
  ["persone", "Chi è stato più assente", "le persone con più giorni di assenza"],
  ["priorita", "Da dove cominciare", "da quale station cominciare, e perché"],
  ["andamento", "Mese per mese", "dipendenti e somministrati a confronto"],
] as const;
export type Scheda = (typeof SCHEDE)[number][0];
