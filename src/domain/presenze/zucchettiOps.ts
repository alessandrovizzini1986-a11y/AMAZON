/**
 * Il controllo di fine mese con Zucchetti visto da un operations (titolare 22/12/2026: «devono poter fare anche il
 * controllo di Zucchetti a fine mese, se tutto torna con i tracking»). Il conto è quello dell'ufficio
 * (`controlloFineMese`): qui solo la risposta station per station, in parole.
 */
import type { EsitoFineMese } from "./controlloFineMese";

export type EsitoStation = {
  station: string;
  /** null = manca un file: il confronto non si è potuto fare */
  torna: boolean | null;
  manca: ("il tracking dei dipendenti" | "l'export Zucchetti")[];
  giorniDiversi: number;
  /** persone con almeno un giorno diverso */
  persone: number;
  soloTracking: number;
  soloZucchetti: number;
  oreTracking: number;
  oreZucchetti: number;
};

/** La risposta per ogni station dell'operations, anche per quelle di cui manca un file. */
export function esitiPerStation(e: EsitoFineMese, stations: readonly string[], ha: { tracking: readonly string[]; zucchetti: readonly string[] }): EsitoStation[] {
  return stations.map((station) => {
    const manca: EsitoStation["manca"] = [];
    if (!ha.tracking.includes(station)) manca.push("il tracking dei dipendenti");
    if (!ha.zucchetti.includes(station)) manca.push("l'export Zucchetti");
    const r = e.riepilogo.find((x) => x.station === station);
    const diversi = e.delta.filter((d) => d.station === station);
    const soloTracking = e.nonAbbinati.filter((x) => x.station === station && x.fonte === "TRACKING").length;
    const soloZucchetti = e.nonAbbinati.filter((x) => x.station === station && x.fonte === "ZUCCHETTI").length;
    const fatto = !manca.length && !!r;
    return {
      station, manca, torna: fatto ? diversi.length === 0 && soloTracking === 0 && soloZucchetti === 0 : null,
      giorniDiversi: diversi.length, persone: new Set(diversi.map((d) => d.matricola)).size, soloTracking, soloZucchetti,
      oreTracking: r?.oreTrackingTot ?? 0, oreZucchetti: r?.oreZucchettiTot ?? 0,
    };
  });
}

const n = (q: number, uno: string, tanti: string) => `${q} ${q === 1 ? uno : tanti}`;

/** «Sì, torna tutto.» / «No: 3 giorni con ore diverse (2 persone) e 1 persona che c'è solo nel tracking.» */
export function fraseStation(r: EsitoStation): string {
  if (r.torna === null) return `Non ho potuto fare il confronto: ${r.manca.length > 1 ? "mancano" : "manca"} ${r.manca.length ? r.manca.join(" e ") : "il foglio del mese in uno dei due file"}.`;
  if (r.torna) return "Sì, torna tutto: le ore del tracking e quelle di Zucchetti sono uguali, giorno per giorno.";
  const pezzi: string[] = [];
  if (r.giorniDiversi) pezzi.push(`${n(r.giorniDiversi, "giorno con ore diverse", "giorni con ore diverse")} (${n(r.persone, "persona", "persone")})`);
  if (r.soloTracking) pezzi.push(`${n(r.soloTracking, "persona che c'è solo nel tracking", "persone che ci sono solo nel tracking")}`);
  if (r.soloZucchetti) pezzi.push(`${n(r.soloZucchetti, "persona che c'è solo su Zucchetti", "persone che ci sono solo su Zucchetti")}`);
  return `No: ${pezzi.length <= 1 ? pezzi.join("") : `${pezzi.slice(0, -1).join(", ")} e ${pezzi[pezzi.length - 1]}`}.`;
}

/** Il mese che un operations controlla di solito: negli ultimi giorni del mese quello in corso, altrimenti quello appena finito. */
export function meseDaControllare(oggi: string): string {
  const [a, m, g] = oggi.split("-").map(Number);
  if (g >= 25) return oggi.slice(0, 7);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

/** La risposta in una riga per tutte le station insieme, e il suo tono: mai un «sì» se per una station il confronto non c'è. */
export function fraseTutte(righe: readonly EsitoStation[], nomeMese: string): { testo: string; tono: "ok" | "no" | "manca" } {
  const fatte = righe.filter((r) => r.torna !== null), sbagliate = fatte.filter((r) => !r.torna).length, senza = righe.length - fatte.length;
  const manca = senza ? `per ${senza === 1 ? "una station" : `${senza} station`} manca un file` : "";
  if (!fatte.length) return { testo: "Non ho potuto confrontare niente: mancano i file.", tono: "manca" };
  if (sbagliate) return { testo: `No: ${sbagliate === 1 ? "in una station ci sono" : `in ${sbagliate} station ci sono`} differenze da sistemare${manca ? `, e ${manca}` : ""}.`, tono: "no" };
  if (senza) return { testo: `Dove ho potuto confrontare torna tutto, ma ${manca}: il controllo non è finito.`, tono: "manca" };
  return { testo: `Sì: per ${nomeMese} torna tutto${righe.length > 1 ? ", in tutte le tue station" : ""}.`, tono: "ok" };
}
