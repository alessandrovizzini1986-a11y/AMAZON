/** L'ultima elaborazione salvata di un mese: quando (ISO), «da fare» se non c'è, «non letta» se la lettura non è riuscita. */
export type Elaborazione = { il: string } | "DA_FARE" | "NON_LETTA";
/** PRIMA = elaborata prima che il mese finisse: il file non poteva essere intero */
export type StatoElaborazione = { stato: "FATTO"; il: string } | { stato: "PRIMA"; il: string } | { stato: "DA_FARE" } | { stato: "NON_LETTO" };

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

/** Lo stato di un'elaborazione, con il giorno di Roma: la stessa regola per la frase in testa e per la tabella dei mesi. */
export function statoElaborazione(e: Elaborazione, anno: number, mese: number): StatoElaborazione {
  if (e === "DA_FARE") return { stato: "DA_FARE" };
  if (e === "NON_LETTA") return { stato: "NON_LETTO" };
  const [a, m, g] = new Date(e.il).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }).split("-");
  return { stato: `${a}-${m}` <= `${anno}-${String(mese).padStart(2, "0")}` ? "PRIMA" : "FATTO", il: `${g}/${m}/${a}` };
}

/**
 * La risposta in testa a «Stato del mese»: il mese è fatto o cosa manca (ordine del sito, 23/12/2026). Usa le ultime
 * elaborazioni salvate che la pagina ha già letto, con le stesse parole della tabella: «fatto il …», «da fare».
 */
export function fraseMese(x: { anno: number; mese: number; telepass: Elaborazione; q8: Elaborazione; anomalie: number }): string {
  const nome = `${MESI[x.mese - 1]} ${x.anno}`;
  const parti = [["Telepass", statoElaborazione(x.telepass, x.anno, x.mese)], ["Q8", statoElaborazione(x.q8, x.anno, x.mese)]] as const;
  const nonLette = parti.filter(([, s]) => s.stato === "NON_LETTO").map(([n]) => n);
  if (nonLette.length) return `Non te lo so dire: non sono riuscito a leggere le elaborazioni di ${nonLette.join(" e ")}. Riprova tra poco.`;
  const stato = parti.map(([n, s]) => (s.stato === "FATTO" ? `${n} fatto il ${s.il}` : s.stato === "PRIMA" ? `${n} elaborato il ${s.il}, prima della fine del mese (va rifatto con il file intero)` : `${n} da fare`)).join(", ");
  if (parti.some(([, s]) => s.stato !== "FATTO")) return `No, ${nome} non è ancora completo: ${stato}.`;
  if (x.anomalie > 0) return `Sì, ${nome} è fatto, ma ${x.anomalie === 1 ? "resta un'anomalia" : `restano ${x.anomalie} anomalie`} da chiudere: ${stato}.`;
  return `Sì, ${nome} è fatto: ${stato}.`;
}
