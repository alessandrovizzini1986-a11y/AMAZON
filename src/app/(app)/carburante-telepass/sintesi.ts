import { statoElaborazione, type Elaborazione } from "@/domain/telepass/elaborazione";

export { statoElaborazione, type Elaborazione };

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

/**
 * La risposta in testa a «Stato del mese»: il mese è fatto o cosa manca (ordine del sito, 23/12/2026). Usa le ultime
 * elaborazioni salvate che la pagina ha già letto, con le stesse parole della tabella: «fatto il …», «da fare».
 */
export function fraseMese(x: { anno: number; mese: number; telepass: Elaborazione; q8: Elaborazione; anomalie: number }): string {
  const nome = `${MESI[x.mese - 1]} ${x.anno}`;
  const parti = [["Telepass", statoElaborazione(x.telepass, x.anno, x.mese)], ["gasolio", statoElaborazione(x.q8, x.anno, x.mese)]] as const;
  const nonLette = parti.filter(([, s]) => s.stato === "NON_LETTO").map(([n]) => n);
  if (nonLette.length) return `Non te lo so dire: non riesco a leggere ${nonLette.join(" e ")}. Riprova tra poco.`;
  const stato = parti.map(([n, s]) => (s.stato === "FATTO" ? `${n} fatto il ${s.il}` : s.stato === "PRIMA" ? `${n} fatto il ${s.il}, prima della fine del mese (va rifatto con il file intero)` : `${n} da fare`)).join(", ");
  if (parti.some(([, s]) => s.stato !== "FATTO")) return `No, ${nome} non è ancora completo: ${stato}.`;
  if (x.anomalie > 0) return `${nome[0].toUpperCase()}${nome.slice(1)} è fatto (${stato}), ma ${x.anomalie === 1 ? "resta una cosa" : `restano ${x.anomalie} cose`} da sistemare: vedi la tabella.`;
  return `Sì, ${nome} è fatto: ${stato}.`;
}
