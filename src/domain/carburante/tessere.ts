import { aMese } from "@/lib/mesi";

/**
 * Tessere del gasolio da controllare (titolare 29/12/2026, dalla AMZ744 di DLO2 che faceva il pieno di notte). Quattro segnali.
 * Tre vengono dal solo file Q8; il quarto, station ferma, anche dai pacchi di Amazon e dai mandati di GLS (titolare, stesso
 * giorno: «ci sono transazioni anche in giorni in cui non abbiamo lavorato, stesso controllo per GLS»). Valgono ovunque. Sono segnali, non prove. Solo calcoli.
 */
export const REGOLE_TESSERE = {
  /** di notte: dalle 22 alle 5 */ notteDa: "22", notteA: "05",
  /** km tondi: multipli di mille, almeno tre volte nello stesso mese (una volta sola può essere un caso) */ kmMultiplo: 1000, kmVolte: 3,
  /** distributore mai usato prima da quella tessera: solo dalle 21 alle 5, e solo se la tessera ha una storia */ seraDa: "21", storiaMin: 20,
} as const;

export type RifornimentoSegnato = {
  carta: string; station: string | null; giorno: string; /** HH:MM:SS */ ora: string;
  litri: number; importo: number; citta: string | null; indirizzo: string | null; km: number | null;
  notte: boolean; tondo: boolean; nuovo: boolean; /** quel giorno la station non ha lavorato (se non si sa: false) */ ferma: boolean;
  /** la città dove quella tessera faceva gasolio più spesso prima di allora */ solito: string | null;
};
export type Segnale = "FERMA" | "NOTTE" | "KM" | "NUOVO";
export type CasoTessera = { chiave: string; carta: string; station: string; mese: string; segnali: Segnale[]; righe: RifornimentoSegnato[]; litri: number; importo: number; solito: string | null };

const somma = (xs: RifornimentoSegnato[], k: "litri" | "importo") => Math.round(xs.reduce((a, x) => a + x[k], 0) * 100) / 100;
export const segnaliDi = (x: RifornimentoSegnato, kmContano: boolean): Segnale[] => [...(x.ferma ? ["FERMA" as const] : []), ...(x.notte ? ["NOTTE" as const] : []), ...(x.tondo && kmContano ? ["KM" as const] : []), ...(x.nuovo ? ["NUOVO" as const] : [])];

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
    const kmContano = tutte.filter((x) => x.tondo).length >= REGOLE_TESSERE.kmVolte;
    const sue = tutte.filter((x) => segnaliDi(x, kmContano).length).sort((a, b) => (a.giorno + a.ora).localeCompare(b.giorno + b.ora));
    if (!sue.length) return [];
    const segnali = (["FERMA", "NOTTE", "KM", "NUOVO"] as const).filter((s) => sue.some((x) => segnaliDi(x, kmContano).includes(s)));
    const u = sue.at(-1)!, [carta, mese] = [u.carta, u.giorno.slice(0, 7)];
    return [{ chiave: `${k}|${u.giorno} ${u.ora}`, carta, station: u.station ?? "senza station", mese, segnali, righe: sue, litri: somma(sue, "litri"), importo: somma(sue, "importo"), solito: sue.find((x) => x.solito)?.solito ?? null }];
  }).sort((a, b) => b.mese.localeCompare(a.mese) || Number(eForte(b)) - Number(eForte(a)) || b.segnali.length - a.segnali.length || b.righe.length - a.righe.length || a.carta.localeCompare(b.carta));
}

/** «3 volte di notte, km tondi 5 volte, distributore mai usato prima» */
export function segnaliInParole(c: CasoTessera): string {
  const n = (f: (x: RifornimentoSegnato) => boolean) => c.righe.filter(f).length;
  const volte = (x: number) => (x === 1 ? "una volta" : `${x} volte`), nuovi = n((x) => x.nuovo);
  return c.segnali.map((s) => (s === "FERMA" ? `${volte(n((x) => x.ferma))} con la station ferma` : s === "NOTTE" ? `${volte(n((x) => x.notte))} di notte` : s === "KM" ? `km tondi ${volte(n((x) => x.tondo))}` : `${volte(nuovi)} di sera a un distributore mai usato prima`)).join(", ");
}
export const titoloCaso = (c: CasoTessera): string => `${c.carta} (${c.station}), ${aMese(c.mese)}: ${segnaliInParole(c)}`;
