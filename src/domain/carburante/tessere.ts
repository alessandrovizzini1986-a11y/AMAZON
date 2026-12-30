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
/**
 * Le regole che usano anche i fogli dei giri delle station (titolare 29/12/2026: «un sistema collaudato… occhio a non darmi
 * il rumore»). Provate sui mesi da settembre a dicembre 2026 prima di accenderle: `docs/carburante/PROMPT_antifrode_gasolio.md`.
 * Si cambiano solo rifacendo quella prova.
 */
export const REGOLE_GIRI = {
  /** tessera non uscita: quel giorno né la tessera né il suo ultimo furgone sono nel foglio, e la tessera non usciva da almeno tanti giorni */ fermoGiorni: 3,
  /** in quanti giorni del mese deve succedere per essere un caso, e per essere un segnale debole */ giorniForte: 5, giorniDebole: 2,
  /** più litri di quanti ne entrano nel serbatoio di un furgone (solo Amazon: GLS ha anche i camion) */ litriSerbatoio: 75,
  /** furgone che beve troppo: km dei giri ÷ litri sotto questa soglia, con almeno tanti giorni di uscita e tanti litri nel mese */ kmLitro: 4, giorniFurgone: 8, litriFurgone: 100,
  /** i km scritti alla pompa: sotto `kmMinimi` non sono km veri; `kmMargine` è quanto possono scostarsi da partenza e arrivo */ kmMinimi: 1000, kmMargine: 10,
  /** tra un giro e quello dopo, i km in più di così al giorno sono scritti male: sotto, sono giri veri che mancano dal foglio */ kmGiornoMax: 300,
  /** un giro con più km di così è un errore di battitura: non si conta */ kmGiroMax: 600,
} as const;

export type RifornimentoSegnato = {
  carta: string; /** il PAN come lo tiene il sito nei rifornimenti: «…0014» */ pan?: string | null; station: string | null; giorno: string; /** HH:MM:SS */ ora: string;
  litri: number; importo: number; citta: string | null; indirizzo: string | null; km: number | null;
  notte: boolean; nuovo: boolean; /** quel giorno la station non ha lavorato (se non si sa: false) */ ferma: boolean;
  /** la città dove quella tessera faceva gasolio più spesso prima di allora */ solito: string | null;
  /** dopo il giorno in cui la carta è stata bloccata */ bloccata?: boolean; /** più litri di un serbatoio */ serbatoio?: boolean;
  /** quel giorno né la tessera né il suo ultimo furgone sono nel foglio dei giri */ fuori?: boolean; /** l'ultimo giorno in cui la tessera era nel foglio */ ultimaUscita?: string | null;
};
export const SEGNALI = ["FERMA", "BLOCCATA", "FUORI", "CONSUMO", "SERBATOIO", "NOTTE", "NUOVO"] as const;
/** I segnali di prima: da soli mandano l'avviso. Quelli nuovi lo mandano solo quando sono due insieme (`daAvviso`). */
const DI_PRIMA: readonly Segnale[] = ["FERMA", "NOTTE", "NUOVO"];
export type Segnale = (typeof SEGNALI)[number];
export type CasoTessera = { /** solo segnali nuovi, visti poche volte: sta nella sezione chiusa */ debole?: boolean; /** km con un litro del suo furgone nel mese, se beve troppo */ consumo?: number; chiave: string; carta: string; /** i PAN usati con quella punzonatura nel mese: interi se l'anagrafica delle carte li ha, altrimenti le ultime quattro cifre */ pan: string[]; station: string; mese: string; segnali: Segnale[]; righe: RifornimentoSegnato[]; litri: number; importo: number; solito: string | null };

const somma = (xs: RifornimentoSegnato[], k: "litri" | "importo") => Math.round(xs.reduce((a, x) => a + x[k], 0) * 100) / 100;
/** I segnali di un rifornimento. «CONSUMO» non è di un rifornimento: è del furgone in un mese (`conConsumo`). */
export const segnaliDi = (x: RifornimentoSegnato): Segnale[] => SEGNALI.filter((s) => (s === "FERMA" ? x.ferma : s === "BLOCCATA" ? x.bloccata : s === "FUORI" ? x.fuori : s === "SERBATOIO" ? x.serbatoio : s === "NOTTE" ? x.notte : s === "NUOVO" ? x.nuovo : false));
const giorniFuori = (xs: RifornimentoSegnato[]) => new Set(xs.filter((x) => x.fuori).map((x) => x.giorno)).size;

/** Da guardare per prima: la station era ferma, la carta era bloccata, o ci sono due segnali diversi sulla stessa tessera. */
export const eForte = (c: { segnali: Segnale[] }): boolean => c.segnali.includes("FERMA") || c.segnali.includes("BLOCCATA") || c.segnali.length > 1;
/**
 * Un caso che manda l'avviso e conta nel semaforo: ha almeno uno dei segnali di prima, oppure è tra quelli da guardare per
 * primi (titolare 30/12/2026: «sì» all'avviso anche per le tessere trovate con i fogli dei giri). Un segnale nuovo da solo,
 * anche ripetuto, si vede in pagina e non avvisa.
 */
export const daAvviso = (c: { segnali: Segnale[] }): boolean => eForte(c) || c.segnali.some((s) => DI_PRIMA.includes(s));

/**
 * Un caso = una tessera in un mese. La chiave porta l'ultimo rifornimento segnato: se dopo «gestito» ne arriva uno nuovo, il
 * caso si riapre e l'avviso riparte. Prima chi è forte (`eForte`), poi chi ha più segnali diversi, poi chi ha più rifornimenti.
 */
export function casiTessere(righe: RifornimentoSegnato[]): CasoTessera[] {
  const gruppi = new Map<string, RifornimentoSegnato[]>();
  for (const r of righe) { const k = `${r.carta}|${r.giorno.slice(0, 7)}`; gruppi.set(k, [...(gruppi.get(k) ?? []), r]); }
  return [...gruppi].flatMap(([k, tutte]): CasoTessera[] => {
    // la tessera non uscita in un giorno solo del mese è rumore (il foglio dei giri è scritto a mano): non è un segnale
    const gf = giorniFuori(tutte), viste = gf >= REGOLE_GIRI.giorniDebole ? tutte : tutte.map((x) => (x.fuori ? { ...x, fuori: false } : x));
    const sue = viste.filter((x) => segnaliDi(x).length).sort((a, b) => (a.giorno + a.ora).localeCompare(b.giorno + b.ora));
    if (!sue.length) return [];
    const segnali = SEGNALI.filter((s) => sue.some((x) => segnaliDi(x).includes(s)));
    // la chiave resta sull'ultimo rifornimento con un segnale di prima: un segnale nuovo non riapre un caso già guardato
    const u = sue.findLast((x) => segnaliDi(x).some((s) => DI_PRIMA.includes(s))) ?? sue.at(-1)!, [carta, mese] = [u.carta, u.giorno.slice(0, 7)];
    const debole = !segnali.some((s) => DI_PRIMA.includes(s) || s === "BLOCCATA") && gf < REGOLE_GIRI.giorniForte && sue.filter((x) => x.serbatoio).length < 2;
    return [{ debole, chiave: `${k}|${u.giorno} ${u.ora}`, carta, pan: [...new Set(sue.map((x) => x.pan ?? "").filter(Boolean))], station: u.station ?? "senza station", mese, segnali, righe: sue, litri: somma(sue, "litri"), importo: somma(sue, "importo"), solito: sue.find((x) => x.solito)?.solito ?? null }];
  }).sort(ordine);
}
const ordine = (a: CasoTessera, b: CasoTessera) => b.mese.localeCompare(a.mese) || Number(eForte(b)) - Number(eForte(a)) || b.segnali.length - a.segnali.length || b.righe.length - a.righe.length || a.carta.localeCompare(b.carta);

/** «3 volte di notte, una volta di sera a un distributore mai usato prima» */
export function segnaliInParole(c: CasoTessera): string {
  const n = (f: (x: RifornimentoSegnato) => boolean) => c.righe.filter(f).length;
  const volte = (x: number) => (x === 1 ? "una volta" : `${x} volte`), nuovi = n((x) => x.nuovo);
  const gf = giorniFuori(c.righe);
  return c.segnali.map((s) => (s === "FERMA" ? `${volte(n((x) => x.ferma))} con la station ferma` : s === "NOTTE" ? `${volte(n((x) => x.notte))} di notte`
    : s === "BLOCCATA" ? `${volte(n((x) => !!x.bloccata))} dopo il blocco della carta` : s === "FUORI" ? `${gf === 1 ? "un giorno" : `${gf} giorni`} in cui la tessera non è uscita ma ha fatto gasolio`
    : s === "CONSUMO" ? `il suo furgone ha fatto ${String(c.consumo ?? "pochi").replace(".", ",")} km con un litro`
    : s === "SERBATOIO" ? `${volte(n((x) => !!x.serbatoio))} più litri di un serbatoio` : `${volte(nuovi)} di sera a un distributore mai usato prima`)).join(", ");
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

/** Un furgone che in un mese ha fatto pochi km per i litri messi dalle sue tessere (`REGOLE_GIRI.kmLitro`). */
export type FurgoneAssetato = { station: string; targa: string; mese: string; litri: number; /** i litri in cui i km scritti alla pompa sono proprio i suoi */ provati: number; km: number; giorni: number; tessere: { carta: string; pan: string | null }[] };
export const kmPerLitro = (f: Pick<FurgoneAssetato, "km" | "litri">): number | null => (f.litri > 0 ? Math.round((f.km / f.litri) * 10) / 10 : null);
/**
 * Una tessera che ha già un segnale, e il cui furgone quel mese beve troppo, ha un segnale in più: due conti diversi che
 * dicono la stessa cosa. Non è più debole. Una tessera senza altri segnali resta solo nell'elenco dei furgoni.
 */
export function conConsumo(casi: CasoTessera[], furgoni: FurgoneAssetato[]): CasoTessera[] {
  return casi.map((c) => {
    const f = furgoni.filter((x) => x.mese === c.mese && x.tessere.some((t) => t.carta === c.carta)).sort((a, b) => (kmPerLitro(a) ?? 0) - (kmPerLitro(b) ?? 0))[0];
    return f ? { ...c, debole: false, consumo: kmPerLitro(f) ?? undefined, segnali: SEGNALI.filter((s) => s === "CONSUMO" || c.segnali.includes(s)) } : c;
  }).sort(ordine);
}
