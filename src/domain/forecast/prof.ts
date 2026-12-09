import { text, type SheetGrid } from "@/domain/presenze/grid";

/** Colonne del foglio PROF del forecast di Amazon. */
const COLONNE = ["week", "ofd_date", "station", "cycle", "service_type_scheduling", "routes_output"];
export type RigaProf = { week: number; data: string; station: string; cycle: string; serviceType: string; routes: number; classe: string };

/** Righe del foglio PROF (classe vuota: la mette `classeForecast`). */
export function leggiProf(sheets: SheetGrid[]): RigaProf[] {
  const ws = sheets.find((s) => s.name.trim().toUpperCase() === "PROF");
  if (!ws) throw new Error('foglio "PROF" non trovato');
  const hdr = (ws.rows[0] ?? []).map((v) => text(v).trim());
  const i = Object.fromEntries(COLONNE.map((c) => [c, hdr.indexOf(c)]));
  const manca = COLONNE.filter((c) => i[c] < 0);
  if (manca.length) throw new Error(`nel foglio PROF mancano le colonne ${manca.join(", ")}`);
  const out: RigaProf[] = [];
  for (const r of ws.rows.slice(1)) {
    const d = r[i.ofd_date];
    const data = d instanceof Date ? d.toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}/.exec(text(d))?.[0];
    if (!data || !text(r[i.station])) continue;
    out.push({ week: Number(r[i.week]) || 0, data, station: text(r[i.station]).trim(), cycle: text(r[i.cycle]).trim(), serviceType: text(r[i.service_type_scheduling]).trim(), routes: Math.round(Number(r[i.routes_output]) || 0), classe: "" });
  }
  return out;
}
