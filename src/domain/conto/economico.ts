/**
 * Conto economico per cliente (Amazon CDC 5569, GLS CDC 5565) e mese, con quello che il sito sa:
 *  - ricavi Amazon = imponibile (AVERE) delle righe di fattura del mese; GLS = fattura open book stimata;
 *  - personale = consuntivo (ADIT / payroll riconciliati) se c'è, altrimenti la stima salvata;
 *  - mezzi = canoni dei mezzi nella station, pro-rata ai giorni (sostitutivi esclusi);
 *  - carburante e pedaggi = elaborazioni Q8 e Telepass del mese, o il consuntivo contabile se c'è;
 *  - parcheggi = Parametri PARCHEGGIO_<DS>.
 * Puro: i numeri arrivano già aggregati per mese e station.
 */
import { statoPeggiore, type Stato } from "@/domain/statoDato";

export const VOCI_COSTO = ["personale", "mezzi", "carburante", "pedaggi", "parcheggi", "altri"] as const;
export type VoceCosto = (typeof VOCI_COSTO)[number];
export type Fonte = { valore: number | null; fonte: string };
export type RigaConto = { chiave: string; ricavi: Fonte; costi: Record<VoceCosto, Fonte>; totaleCosti: number; margine: number | null; marginePct: number | null; completezza?: Completezza };
/**
 * Quanto è completo il mese di una riga (review del 15/12/2026): ricavi fatturati fino a che giorno, voci mancanti e voci
 * stimate. Un mese «parziale» o con voci «mancanti» ha un margine provvisorio: non si legge come mese pieno.
 */
export type Completezza = { stato: Stato; ricaviFinoAl: string | null; mancanti: string[]; stime: string[] };

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Stato del mese di una riga: mancante se manca una voce, parziale se i ricavi non coprono il mese, stima se ci sono stime. */
export function completezzaRiga(x: { ricaviFinoAl: string | null; ricaviCompleti: boolean; mancanti: string[]; stime: string[] }): Completezza {
  const stato: Stato = x.mancanti.length ? "mancante" : !x.ricaviCompleti ? "parziale" : x.stime.length ? "stima" : "definitivo";
  return { stato, ricaviFinoAl: x.ricaviCompleti ? null : x.ricaviFinoAl, mancanti: x.mancanti, stime: x.stime };
}
/** Completezza di più righe insieme (il totale Amazon): lo stato peggiore, i ricavi fino al giorno più indietro. */
export function completezzaInsieme(righe: { chiave: string; completezza?: Completezza }[]): Completezza | undefined {
  const c = righe.filter((r) => r.completezza);
  if (!c.length) return undefined;
  const fino = c.map((r) => r.completezza!.ricaviFinoAl).filter((d): d is string => !!d).sort();
  return {
    stato: statoPeggiore(c.map((r) => r.completezza!.stato)), ricaviFinoAl: fino[0] ?? null,
    mancanti: c.flatMap((r) => r.completezza!.mancanti.map((m) => `${r.chiave}: ${m}`)),
    stime: unisciStime(c.flatMap((r) => r.completezza!.stime)),
  };
}
/**
 * Il mese su cui si apre il Conto economico quando nessuno ne ha scelto uno: l'ultimo, fino a `fino`, in cui il margine di quella
 * riga si legge davvero (ricavi di tutto il mese e nessuna voce mancante). Aprire sul mese prima di oggi mostrava, a inizio mese,
 * una perdita finta: costi di tutto il mese contro ricavi a metà. null = nessun mese così.
 */
export function ultimoMeseIntero(conti: { mese: string; riga: RigaConto | undefined }[], fino: string): string | null {
  return conti.filter((c) => c.mese <= fino && c.riga && c.riga.margine !== null && c.riga.completezza && !margineProvvisorio(c.riga)).map((c) => c.mese).sort().at(-1) ?? null;
}

/** Il margine di una riga si legge come definitivo solo se il mese è completo (definitivo o con sole stime). */
export const margineProvvisorio = (r: RigaConto) => !!r.completezza && (r.completezza.stato === "parziale" || r.completezza.stato === "mancante");

export function rigaConto(chiave: string, ricavi: Fonte, costi: Record<VoceCosto, Fonte>): RigaConto {
  const totaleCosti = r2(VOCI_COSTO.reduce((a, v) => a + (costi[v].valore ?? 0), 0));
  const margine = ricavi.valore === null ? null : r2(ricavi.valore - totaleCosti);
  return { chiave, ricavi, costi, totaleCosti, margine, marginePct: margine === null || !ricavi.valore ? null : Math.round((margine / ricavi.valore) * 1000) / 10 };
}

/** Somma più righe (es. le DS di Amazon) in una. */
export function sommaRighe(chiave: string, righe: RigaConto[]): RigaConto {
  const s = (f: Fonte[]) => ({ valore: f.every((x) => x.valore === null) ? null : r2(f.reduce((a, x) => a + (x.valore ?? 0), 0)), fonte: [...new Set(f.map((x) => x.fonte).filter(Boolean))].join("; ") });
  const costi = Object.fromEntries(VOCI_COSTO.map((v) => [v, s(righe.map((r) => r.costi[v]))])) as Record<VoceCosto, Fonte>;
  return rigaConto(chiave, s(righe.map((r) => r.ricavi)), costi);
}

/** Giorni del mese AAAA-MM in cui un intervallo [da, a] (a = null: aperto) è dentro il mese. */
export function giorniNelMese(mese: string, da: string, a: string | null): number {
  const [y, m] = mese.split("-").map(Number);
  const inizio = Date.UTC(y, m - 1, 1), fine = Date.UTC(y, m, 0);
  const d1 = Math.max(inizio, Date.parse(`${da.slice(0, 10)}T00:00:00Z`)), d2 = Math.min(fine, a ? Date.parse(`${a.slice(0, 10)}T00:00:00Z`) : fine);
  return d2 < d1 ? 0 : Math.round((d2 - d1) / 86400000) + 1;
}

export type PeriodoMezzo = { station: string; da: string; a: string | null; canone: number; sostitutivo: boolean; /** società di noleggio: serve a sostituire i canoni con la fattura del mese */ compagnia?: string | null };
/** Canoni del mese per station, pro-rata ai giorni passati in quella station. */
export function canoniMese(mese: string, periodi: PeriodoMezzo[]): Record<string, number> {
  const [y, m] = mese.split("-").map(Number);
  const gg = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const out: Record<string, number> = {};
  for (const p of periodi) {
    if (p.sostitutivo || !(p.canone > 0)) continue;
    const g = giorniNelMese(mese, p.da, p.a);
    if (g > 0) out[p.station] = r2((out[p.station] ?? 0) + (p.canone * g) / gg);
  }
  return out;
}

/** Costi GLS salvati dalla pagina Costi GLS (popolazione "GLS"). */
export type CostiGlsMese = { bustaSic: number; accStraord: number; accFerie: number; std: number; teste: number; danni: number; altri: number };
export const VOCI_GLS = { bustaSic: "BUSTA_SIC", accStraord: "ACC_STRAORD", accFerie: "ACC_FERIE", std: "STD", teste: "TESTE", danni: "DANNI", altri: "ALTRI" } as const;

/** Costo del lavoro GLS di competenza (P60 + P61 del F.O.): busta − accantonamenti del mese prima + accantonamenti del mese + STD. */
export function lavoroGls(m: CostiGlsMese, prec: CostiGlsMese | null) {
  return r2(m.bustaSic - (prec ? prec.accStraord + prec.accFerie : 0) + m.accStraord + m.accFerie + m.std);
}

export const OPEN_BOOK = { accessoriPerTesta: 129.25, attrezzaturePerTesta: 37.42, struttura: 0.07, margine: 0.065 };

/**
 * Fattura open book GLS del mese M (foglio MMAA_ft): lavoro, mezzi e carburante del mese prima, pedaggi di due mesi prima,
 * + teste attive del mese × (129,25 + 37,42), + 7 % di struttura, + 6,5 % di margine. null se manca il costo del lavoro.
 */
export function fatturaOpenBook(x: { lavoroPrec: number | null; mezziPrec: number; carburantePrec: number; pedaggiPrec2: number; teste: number }) {
  if (x.lavoroPrec === null) return null;
  const base = x.lavoroPrec + x.mezziPrec + x.carburantePrec + x.pedaggiPrec2 + x.teste * (OPEN_BOOK.accessoriPerTesta + OPEN_BOOK.attrezzaturePerTesta);
  const conStruttura = base * (1 + OPEN_BOOK.struttura);
  return r2(conStruttura * (1 + OPEN_BOOK.margine));
}

/** Le voci stimate di più station in un elenco solo: la stessa voce una volta, con gli euro sommati se ogni station ha i suoi. */
export function unisciStime(stime: string[]): string[] {
  const m = new Map<string, number | null>();
  for (const x of stime) {
    const e = /^(.*) \(([\d.]+) €\)$/.exec(x);
    const nome = e ? e[1] : x;
    if (e) m.set(nome, (m.get(nome) ?? 0) + Number(e[2].replace(/\./g, "")));
    else if (!m.has(nome)) m.set(nome, null);
  }
  return [...m].map(([nome, euro]) => (euro === null ? nome : `${nome} (${euro.toLocaleString("it-IT", { useGrouping: "always" })} €)`));
}
