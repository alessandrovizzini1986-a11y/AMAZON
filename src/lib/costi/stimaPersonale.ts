/**
 * Parti della stima del costo del personale che non creano file Excel: nomi dei fogli, ordine delle station,
 * blocchi di ore e teste. Stanno qui perché le pagine le usano subito, senza scaricare la libreria Excel (250 kB).
 */
import type { Bucket } from "@/domain/costi/sic";

export type OreBlocco = { standardTot: number; magg: number; strTot: number; str65: number; suppTot: number; supp65: number; trasfTot: number; trasfDom: number };
export type BloccoStation = {
  station: string;
  sic: (OreBlocco & { teste: Record<Bucket, number>; costoMedio: Record<Bucket, number> }) | null;
  /** altre: voci ADIT non da ore (festività, ferie godute, carenza, CTRB, altro, integrazione MOG) come nella stima del sito */
  std: (OreBlocco & { ft: number; pt: number; mog: number; altre: number }) | null;
};

export const STATION_ORDINE = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];
export const BUCKET_RIGA: [Bucket, number][] = [["CTI FT", 8], ["CTI PT", 9], ["CTI PT 32h", 10], ["DISPATCHER", 11]];
const r2 = (x: number) => Math.round(x * 100) / 100;

const MESI = ["GEN", "FEB", "MAR", "APR", "MAG", "GIU", "LUG", "AGO", "SET", "OTT", "NOV", "DIC"];
/** Foglio "AMZ_<MMM>_<AA>" del file Stima_Costo_personale. */
export const nomeFoglio = (mese: string) => `AMZ_${MESI[Number(mese.slice(5, 7)) - 1]}_${mese.slice(2, 4)}`;
const MESI_META = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Sett", "Ott", "Nov", "Dic"];
/** Foglio della stima di metà mese: "Nov_26". */
export const nomeFoglioMeta = (mese: string) => `${MESI_META[Number(mese.slice(5, 7)) - 1]}_${mese.slice(2, 4)}`;
/** Foglio GLS del file Costi F.O.: "11_26" (luglio–settembre 2026 con uno spazio in fondo, come nel file). */
const CON_SPAZIO_FO = new Set(["2026-07", "2026-08", "2026-09"]);
export const foglioFOGls = (mese: string) => `${mese.slice(5, 7)}_${mese.slice(2, 4)}${CON_SPAZIO_FO.has(mese) ? " " : ""}`;

/** Ore di un blocco da somme già fatte (SIC: per lavoratore; STD: per station). */
export const bloccoOre = (o: { standard: number; standardDF: number; straord: number; straordDom: number; suppl: number; supplDom: number; trasfGg: number; trasfDom: number }): OreBlocco => ({
  standardTot: r2(o.standard), magg: r2(o.standardDF), strTot: r2(o.straord), str65: r2(o.straordDom), suppTot: r2(o.suppl), supp65: r2(o.supplDom), trasfTot: o.trasfGg, trasfDom: o.trasfDom,
});

/** STD: MOG se il contratto lo dice, altrimenti PT se c'è "PT", altrimenti FT. */
export const tipoStd = (contratto: string): "ft" | "pt" | "mog" => { const c = contratto.toUpperCase(); return c.includes("MOG") ? "mog" : /\bPT\b|PART/.test(c) ? "pt" : "ft"; };

/** Blocchi per station dai risultati di "Calcola costi" (SIC per lavoratore, STD per station + teste per tipo). */
export function blocchiDaCalcolo(x: {
  sic: { station: string; bucket: Bucket; cdl: number; standard: number; standardDF: number; straord: number; straordDom: number; suppl: number; supplDom: number; trasfGg: number; trasfDom: number }[];
  std: { station: string; standard: number; standardDF: number; straord: number; straordDom: number; suppl: number; supplDom: number; trasfGg: number; trasfDom: number }[];
  testeStd: Record<string, { ft: number; pt: number; mog: number }>;
  /** € voci ADIT non da ore per station (stima STD: nonTracking) */
  altreStd?: Record<string, number>;
}): BloccoStation[] {
  return STATION_ORDINE.map((station) => {
    const l = x.sic.filter((y) => y.station === station);
    const somma = (k: "standard" | "standardDF" | "straord" | "straordDom" | "suppl" | "supplDom" | "trasfGg" | "trasfDom") => l.reduce((a, y) => a + y[k], 0);
    const teste = Object.fromEntries(BUCKET_RIGA.map(([b]) => [b, l.filter((y) => y.bucket === b).length])) as Record<Bucket, number>;
    const costoMedio = Object.fromEntries(BUCKET_RIGA.map(([b]) => { const g = l.filter((y) => y.bucket === b); return [b, g.length ? g.reduce((a, y) => a + y.cdl, 0) / g.length : 0]; })) as Record<Bucket, number>;
    const sic = l.length ? { ...bloccoOre({ standard: somma("standard"), standardDF: somma("standardDF"), straord: somma("straord"), straordDom: somma("straordDom"), suppl: somma("suppl"), supplDom: somma("supplDom"), trasfGg: somma("trasfGg"), trasfDom: somma("trasfDom") }), teste, costoMedio } : null;
    const o = x.std.find((y) => y.station === station);
    const std = o ? { ...bloccoOre(o), ...(x.testeStd[station] ?? { ft: 0, pt: 0, mog: 0 }), altre: x.altreStd?.[station] ?? 0 } : null;
    return { station, sic, std };
  });
}
