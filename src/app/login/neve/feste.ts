/**
 * Frasi del pupazzo nei giorni di festa (pagina di accesso, pubblica: niente dati).
 * Il saluto compare all'apertura della pagina, le frasi escono per prime quando lo tocchi.
 */
export type Festa = { saluto: string; frasi: string[] };

const FESTE: Record<string, Festa> = {
  "12-08": { saluto: "Buona Immacolata! Oggi si fa l'albero 🎄", frasi: ["L'albero è acceso: guarda in basso a destra", "Oggi si addobba: anche il logo ha il cappello"] },
  "12-13": { saluto: "Buona Santa Lucia! ✨", frasi: ["Santa Lucia, il giorno più corto che ci sia", "Hai lasciato qualcosa per l'asinello? 🫏"] },
  "12-24": { saluto: "Buona Vigilia! 🎅", frasi: ["Semifestivo: occhio alle ore nel tracking", "Stasera niente fatture, promesso?", "I regali li hai già incartati? 🎁"] },
  "12-25": { saluto: "Buon Natale! 🎄", frasi: ["Panettone o pandoro?", "Oggi i furgoni riposano… quasi tutti", "Festivo: le ore valgono di più"] },
  "12-26": { saluto: "Buon Santo Stefano! ❄", frasi: ["Avanzi del pranzo di Natale? 🍝", "Festivo anche oggi: occhio al tracking"] },
  "12-31": { saluto: "Buon San Silvestro! 🥂", frasi: ["Ultimo giorno dell'anno: chiusura in vista!", "Semifestivo: occhio alle ore nel tracking", "Lenticchie pronte per stasera?"] },
  "01-01": { saluto: "Buon anno! 🎆", frasi: ["Nuovo anno, nuove fatture da caricare", "Hai già fatto i buoni propositi?", "Festivo: le ore valgono di più"] },
  "01-05": { saluto: "Stanotte arriva la Befana 🧹", frasi: ["Hai appeso la calza?", "Dolci o carbone? Dipende dal tracking 😄"] },
  "01-06": { saluto: "Buona Epifania! Domani volo via ❄", frasi: ["L'Epifania tutte le feste porta via", "Ultimo giorno con me: salutami! 👋"] },
};

export function festaDi(d: Date): Festa | null {
  return FESTE[`${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`] ?? null;
}
