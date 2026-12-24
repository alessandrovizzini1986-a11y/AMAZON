/** L'ultima elaborazione salvata di un mese: quando (ISO), «da fare» se non c'è, «non letta» se la lettura non è riuscita. */
export type Elaborazione = { il: string } | "DA_FARE" | "NON_LETTA";
/** PRIMA = elaborata prima che il mese finisse: il file non poteva essere intero */
export type StatoElaborazione = { stato: "FATTO"; il: string } | { stato: "PRIMA"; il: string } | { stato: "DA_FARE" } | { stato: "NON_LETTO" };

/** Lo stato di un'elaborazione, con il giorno di Roma: la stessa regola per la frase in testa, per la tabella dei mesi e per i passi in testa alle pagine. */
export function statoElaborazione(e: Elaborazione, anno: number, mese: number): StatoElaborazione {
  if (e === "DA_FARE") return { stato: "DA_FARE" };
  if (e === "NON_LETTA") return { stato: "NON_LETTO" };
  const [a, m, g] = new Date(e.il).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }).split("-");
  return { stato: `${a}-${m}` <= `${anno}-${String(mese).padStart(2, "0")}` ? "PRIMA" : "FATTO", il: `${g}/${m}/${a}` };
}
