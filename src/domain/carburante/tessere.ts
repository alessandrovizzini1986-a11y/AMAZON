import { aMese } from "@/lib/mesi";

/**
 * Tessere del gasolio da controllare (titolare 29/12/2026, dalla AMZ744 di DLO2 che faceva il pieno di notte). Tre segnali.
 * Due vengono dal solo file Q8; il terzo, station ferma, anche dai pacchi di Amazon e dai mandati di GLS (titolare, stesso
 * giorno: «ci sono transazioni anche in giorni in cui non abbiamo lavorato, stesso controllo per GLS»). Valgono ovunque. Sono segnali, non prove. Solo calcoli.
 * I km tondi non sono più un segnale (titolare 29/12/2026: «lascia perdere, ne sono troppi»): non rimetterli senza che lo chieda.
 */
export const REGOLE_TESSERE = {
  /** di notte: dalle 22 alle 5 */ notteDa: "22", notteA: "05",
  /** distributore mai usato prima da quella tessera: solo dalle 21 alle 5, e solo se la tessera ha una storia */ seraDa: "21", storiaMin: 20,
} as const;

export type RifornimentoSegnato = {
  carta: string; /** il PAN come lo tiene il sito nei rifornimenti: «…0014» */ pan?: string | null; station: string | null; giorno: string; /** HH:MM:SS */ ora: string;
  litri: number; importo: number; citta: string | null; indirizzo: string | null; km: number | null;
  notte: boolean; nuovo: boolean; /** quel giorno la station non ha lavorato (se non si sa: false) */ ferma: boolean;
  /** la città dove quella tessera faceva gasolio più spesso prima di allora */ solito: string | null;
};
export const SEGNALI = ["FERMA", "NOTTE", "NUOVO"] as const;
export type Segnale = (typeof SEGNALI)[number];
export type CasoTessera = { chiave: string; carta: string; /** i PAN usati con quella punzonatura nel mese: interi se l'anagrafica delle carte li ha, altrimenti le ultime quattro cifre */ pan: string[]; station: string; mese: string; segnali: Segnale[]; righe: RifornimentoSegnato[]; litri: number; importo: number; solito: string | null };

const somma = (xs: RifornimentoSegnato[], k: "litri" | "importo") => Math.round(xs.reduce((a, x) => a + x[k], 0) * 100) / 100;
export const segnaliDi = (x: RifornimentoSegnato): Segnale[] => [...(x.ferma ? ["FERMA" as const] : []), ...(x.notte ? ["NOTTE" as const] : []), ...(x.nuovo ? ["NUOVO" as const] : [])];

/** Da guardare per prima: la station era ferma, o ci sono due segnali diversi sulla stessa tessera. */
export const eForte = (c: { segnali: Segnale[] }): boolean => c.segnali.includes("FERMA") || c.segnali.length > 1;

/**
 * Un caso = una tessera in un mese. La chiave porta l'ultimo rifornimento segnato: se dopo «gestito» ne arriva uno nuovo, il
 * caso si riapre e l'avviso riparte. Prima chi è forte (`eForte`), poi chi ha più segnali diversi, poi chi ha più rifornimenti.
 */
export function casiTessere(righe: RifornimentoSegnato[]): CasoTessera[] {
  const gruppi = new Map<string, RifornimentoSegnato[]>();
  for (const r of righe) { const k = `${r.carta}|${r.giorno.slice(0, 7)}`; gruppi.set(k, [...(gruppi.get(k) ?? []), r]); }
  return [...gruppi].flatMap(([k, tutte]): CasoTessera[] => {
    const sue = tutte.filter((x) => segnaliDi(x).length).sort((a, b) => (a.giorno + a.ora).localeCompare(b.giorno + b.ora));
    if (!sue.length) return [];
    const segnali = SEGNALI.filter((s) => sue.some((x) => segnaliDi(x).includes(s)));
    const u = sue.at(-1)!, [carta, mese] = [u.carta, u.giorno.slice(0, 7)];
    return [{ chiave: `${k}|${u.giorno} ${u.ora}`, carta, pan: [...new Set(sue.map((x) => x.pan ?? "").filter(Boolean))], station: u.station ?? "senza station", mese, segnali, righe: sue, litri: somma(sue, "litri"), importo: somma(sue, "importo"), solito: sue.find((x) => x.solito)?.solito ?? null }];
  }).sort((a, b) => b.mese.localeCompare(a.mese) || Number(eForte(b)) - Number(eForte(a)) || b.segnali.length - a.segnali.length || b.righe.length - a.righe.length || a.carta.localeCompare(b.carta));
}

/** «3 volte di notte, una volta di sera a un distributore mai usato prima» */
export function segnaliInParole(c: CasoTessera): string {
  const n = (f: (x: RifornimentoSegnato) => boolean) => c.righe.filter(f).length;
  const volte = (x: number) => (x === 1 ? "una volta" : `${x} volte`), nuovi = n((x) => x.nuovo);
  return c.segnali.map((s) => (s === "FERMA" ? `${volte(n((x) => x.ferma))} con la station ferma` : s === "NOTTE" ? `${volte(n((x) => x.notte))} di notte` : `${volte(nuovi)} di sera a un distributore mai usato prima`)).join(", ");
}
/** «PAN 7028…0014»: una punzonatura può passare da una carta all'altra, il PAN no. Vuoto se il file non lo aveva. */
export const panInParole = (c: Pick<CasoTessera, "pan">): string => (c.pan.length ? `PAN ${c.pan.join(" e ")}` : "");
export const titoloCaso = (c: CasoTessera): string => `${c.carta} (${[panInParole(c), c.station].filter(Boolean).join(", ")}), ${aMese(c.mese)}: ${segnaliInParole(c)}`;
/** Al posto delle ultime quattro cifre il PAN intero dell'anagrafica, quando punzonatura e cifre sono le stesse. Altrimenti resta «…0014». */
export function conPanInteri(casi: CasoTessera[], carte: { identificativo: string | null; pan: string }[]): CasoTessera[] {
  const intero = (carta: string, p: string) => carte.find((x) => x.identificativo === carta && p.startsWith("…") && x.pan.trim().endsWith(p.slice(1)))?.pan.trim() ?? p;
  return casi.map((c) => ({ ...c, pan: c.pan.map((p) => intero(c.carta, p)) }));
}

/** Il filtro della pagina (`?station=`, `?tipo=`): un valore che non c'è tra i casi non filtra niente. */
export const tipoScelto = (v?: string | null): Segnale | "" => SEGNALI.find((s) => s === v?.toUpperCase()) ?? "";
export const stationDeiCasi = (casi: CasoTessera[]): string[] => [...new Set(casi.map((c) => c.station))].sort();
export const filtraCasi = (casi: CasoTessera[], f: { station?: string; tipo?: Segnale | "" }): CasoTessera[] =>
  casi.filter((c) => (!f.station || c.station === f.station) && (!f.tipo || c.segnali.includes(f.tipo)));
