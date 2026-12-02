/**
 * RMPP (rapporti di mancato pagamento pedaggio): file mensile RMPP_<MESE>_<AA>.xlsx compilato a mano.
 * Il costo va nel mese del file, non nella data del passaggio (i rapporti arrivano mesi dopo).
 * L'importo è IMPORTO DOVUTO; se la cella è vuota si ricava da IMPORTO + spese − versato.
 */
import { DS, GLS_CM } from "./comune";

export type RigaRmpp = {
  data: string | null; rapporto: string; targa: string; dsFile: string; station: string | null; classe: string;
  entrata: string; oraEntrata: string; uscita: string; oraUscita: string;
  importo: number; versato: number; speseFisse: number; speseVisura: number; dovuto: number; progressivo: string;
};

const MESI = ["GENNAIO", "FEBBRAIO", "MARZO", "APRILE", "MAGGIO", "GIUGNO", "LUGLIO", "AGOSTO", "SETTEMBRE", "OTTOBRE", "NOVEMBRE", "DICEMBRE"];
const r2 = (x: number) => Math.round(x * 100) / 100;
const t = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : /^-?\d+([.,]\d+)?$/.test(t(v)) ? Number(t(v).replace(",", ".")) : 0);

/** Mese del file dal nome del file o del foglio: "RMPP_NOVEMBRE_26.xlsx", "novembre_2026" → "2026-11". */
export function meseRmpp(...nomi: string[]): string | null {
  for (const nome of nomi) {
    const m = new RegExp(`(${MESI.join("|")})[ _-]*(20\\d{2}|\\d{2})(?!\\d)`).exec(nome.toUpperCase());
    if (m) return `${m[2].length === 2 ? "20" + m[2] : m[2]}-${String(MESI.indexOf(m[1]) + 1).padStart(2, "0")}`;
  }
  return null;
}

/** Station dalla colonna DS: "DER1 - VALSAMOGGIA" → DER1, "DL02" → DLO2, "GLS" → GLS - CASTEL MAGGIORE; null se non si capisce (#N/A, 0, station non nostra). */
export function stationRmpp(ds: string): string | null {
  const s = ds.toUpperCase().trim();
  if (s.startsWith("GLS")) return GLS_CM;
  const c = s.slice(0, 4).replace(/^(D[A-Z])0/, "$1O"); // zero al posto della O
  return DS.includes(c) ? c : null;
}

const dataIso = (v: unknown): string | null => {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t(v));
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};
const ora = (v: unknown): string => {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(11, 16);
  if (typeof v === "number" && v >= 0 && v < 1) { const min = Math.round(v * 1440); return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`; }
  const m = /^(\d{1,2})[:.](\d{2})/.exec(t(v));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
};

/** Legge il foglio dei rapporti (quello con l'intestazione N. RAPPORTO e più righe). Le righe senza targa si saltano. */
export function leggiRmpp(fogli: { name: string; rows: unknown[][] }[]): { foglio: string; righe: RigaRmpp[] } | null {
  let meglio: { foglio: string; righe: RigaRmpp[] } | null = null;
  for (const f of fogli) {
    const hi = f.rows.findIndex((r) => (r ?? []).some((c) => t(c).toUpperCase() === "N. RAPPORTO") && (r ?? []).some((c) => t(c).toUpperCase() === "TARGA"));
    if (hi < 0) continue;
    const h = (f.rows[hi] ?? []).map((c) => t(c).toUpperCase());
    const col = (nome: string) => h.findIndex((x) => x === nome || x.startsWith(nome));
    const c = { data: col("DATA"), rap: col("N. RAPPORTO"), targa: col("TARGA"), ds: col("DS"), cl: col("CL"), ent: h.indexOf("ENTRATA"), oraE: col("ORA ENTRATA"), usc: h.indexOf("USCITA"), oraU: col("ORA USCITA"), imp: h.indexOf("IMPORTO"), ver: col("IMPORTO VERSATO"), fisse: col("SPESE FISSE"), vis: col("SPESE VISURA"), dov: col("IMPORTO DOVUTO"), prog: col("EVENTUALE") };
    const righe: RigaRmpp[] = [];
    for (const r of f.rows.slice(hi + 1)) {
      if (!r || !t(r[c.targa])) continue;
      const importo = n(r[c.imp]), versato = n(r[c.ver]), speseFisse = n(r[c.fisse]), speseVisura = n(r[c.vis]);
      const dov = c.dov >= 0 && typeof r[c.dov] === "number" ? (r[c.dov] as number) : null;
      const dsFile = c.ds >= 0 ? t(r[c.ds]) : "";
      righe.push({
        data: dataIso(r[c.data]), rapporto: t(r[c.rap]), targa: t(r[c.targa]).toUpperCase().replace(/\s+/g, ""), dsFile, station: stationRmpp(dsFile), classe: c.cl >= 0 ? t(r[c.cl]) : "",
        entrata: c.ent >= 0 ? t(r[c.ent]) : "", oraEntrata: c.oraE >= 0 ? ora(r[c.oraE]) : "", uscita: c.usc >= 0 ? t(r[c.usc]) : "", oraUscita: c.oraU >= 0 ? ora(r[c.oraU]) : "",
        importo: r2(importo), versato: r2(versato), speseFisse: r2(speseFisse), speseVisura: r2(speseVisura),
        dovuto: r2(dov ?? importo + speseFisse + speseVisura - versato), progressivo: c.prog >= 0 ? t(r[c.prog]) : "",
      });
    }
    if (!meglio || righe.length > meglio.righe.length) meglio = { foglio: f.name, righe };
  }
  return meglio;
}

/** Totale dovuto per station, rapporti doppi e righe senza station. */
export function riepilogoRmpp(righe: RigaRmpp[]) {
  const perStation: Record<string, number> = {};
  for (const r of righe) if (r.station) perStation[r.station] = r2((perStation[r.station] ?? 0) + r.dovuto);
  const visti = new Set<string>(), doppi = new Set<string>();
  for (const r of righe) if (r.rapporto) { if (visti.has(r.rapporto)) doppi.add(r.rapporto); visti.add(r.rapporto); }
  const senzaStation = righe.filter((r) => !r.station);
  return { perStation, totale: r2(righe.reduce((a, r) => a + r.dovuto, 0)), doppi: [...doppi], senzaStation };
}
