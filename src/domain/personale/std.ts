/**
 * Somministrati (STD) dalla "Query STD-SL al <data>" dell'agenzia: il file contiene i lavoratori di tutti i clienti
 * dell'agenzia; si tengono solo Amazon (CDC 5569) e GLS delivery di Bologna (CDC 5565, progetto "distribuzione Bologna").
 * Si salvano solo i dati di lavoro: niente codice fiscale, indirizzo, email o cellulare.
 */

import type { TariffeStd } from "@/domain/costi/adit";

export type ContrattoStd = {
  contratto: string; matricola: string; cognome: string; nome: string;
  cliente: "AMAZON" | "GLS"; station: string | null; stationFile: string | null;
  mansione: string | null; qualifica: string | null; livello: string | null; ftPt: string | null; pctPt: number | null; oreSettimana: number | null;
  dataInizio: string | null; primaFine: string | null; fineProroga: string | null; dataRealeFine: string | null;
  numProroghe: number | null; numContratti: number | null; motivoCessazione: string | null; tipoContratto: string | null; ccnl: string | null;
  tariffa: number | null; costoOrario: number | null; retribuzioneOraria: number | null;
};
export type LetturaStd = { righe: ContrattoStd[]; scartate: number; mancano: string[] };

const STATIONS = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];
const norm = (s: unknown) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const testo = (v: unknown): string | null => { const s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).replace(/\s+/g, " ").trim(); return s && s !== "undefined" ? s : null; };

/** Numero all'italiana ("22,53", "1.234,5") o già numero. */
export function numero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : null;
}
/** Data come AAAA-MM-GG da Date, "30/11/2026", "30/11/26" o "2026-11-30". */
export function data(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s);
  if (m) { const a = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  return null;
}
/** Data del file dal nome: "1126_Query STD-SL al 30.11.26.xlsx" → 2026-11-30. */
export function dataDalNome(nome: string): string | null {
  const m = /al\s*(\d{1,2})[._-](\d{1,2})[._-](\d{2,4})/i.exec(nome);
  return m ? data(`${m[1]}/${m[2]}/${m[3]}`) : null;
}

const COLONNE = {
  contratto: "contratto", matricola: "matricola", cognome: "cognome", nome: "nome", cdc: "cdc", progettoOf: "progetto of", station: "station/plant/pv",
  mansione: "mansionespecifica", qualifica: "qualifica", livello: "livello", ftPt: "tipo contratto", pct: "percentuale", ore: "orario settimanale",
  inizio: "data inizio contratto", primaFine: "data prima fine contratto", proroga: "data fine proroga 1", realeFine: "datareale fine",
  numProroghe: "numproroga", numContratti: "numero contratti lavoratore presso il cliente", motivo: "motivo cessazione", tipo: "tipocontratto", ccnl: "ccnllettera",
  tariffa: "tariffa", costo: "costo", retribuzione: "retrib.di fatto",
} as const;

/** Legge le righe del foglio (prima riga = intestazione) e tiene solo Amazon 5569 e GLS delivery Bologna 5565. */
export function leggiQueryStd(rows: unknown[][]): LetturaStd {
  const iTesta = rows.findIndex((r) => r.some((c) => norm(c) === "cdc") && r.some((c) => norm(c) === "matricola"));
  if (iTesta < 0) return { righe: [], scartate: rows.length, mancano: ["intestazione con CDC e Matricola"] };
  const h = rows[iTesta].map(norm);
  const idx = Object.fromEntries(Object.entries(COLONNE).map(([k, nomeCol]) => [k, h.indexOf(nomeCol)])) as Record<keyof typeof COLONNE, number>;
  const mancano = (["contratto", "matricola", "cognome", "nome", "cdc", "progettoOf", "station", "realeFine"] as const).filter((k) => idx[k] < 0).map((k) => COLONNE[k]);
  if (mancano.length) return { righe: [], scartate: rows.length - iTesta - 1, mancano };
  const v = (r: unknown[], k: keyof typeof COLONNE) => (idx[k] >= 0 ? r[idx[k]] : null);
  const righe: ContrattoStd[] = [];
  let scartate = 0;
  for (const r of rows.slice(iTesta + 1)) {
    if (!r || r.every((c) => testo(c) === null)) continue;
    const cdc = testo(v(r, "cdc"));
    const gls = cdc === "5565" && /gls.*distribuzione bologna/i.test(String(v(r, "progettoOf") ?? ""));
    if (cdc !== "5569" && !gls) { scartate++; continue; }
    const stFile = testo(v(r, "station"));
    const station = gls ? "GLS" : stFile && STATIONS.includes(stFile.toUpperCase()) ? stFile.toUpperCase() : stFile && stFile.includes("/") ? "PIU_STATION" : null;
    const intero = (x: unknown) => { const n = numero(x); return n === null ? null : Math.round(n); };
    righe.push({
      contratto: testo(v(r, "contratto")) ?? `${testo(v(r, "matricola"))}-${data(v(r, "inizio"))}`, matricola: testo(v(r, "matricola")) ?? "",
      cognome: testo(v(r, "cognome")) ?? "", nome: testo(v(r, "nome")) ?? "", cliente: gls ? "GLS" : "AMAZON", station, stationFile: stFile,
      mansione: testo(v(r, "mansione")), qualifica: testo(v(r, "qualifica")), livello: testo(v(r, "livello")), ftPt: testo(v(r, "ftPt")), pctPt: numero(v(r, "pct")), oreSettimana: numero(v(r, "ore")),
      dataInizio: data(v(r, "inizio")), primaFine: data(v(r, "primaFine")), fineProroga: data(v(r, "proroga")), dataRealeFine: data(v(r, "realeFine")),
      numProroghe: intero(v(r, "numProroghe")), numContratti: intero(v(r, "numContratti")), motivoCessazione: testo(v(r, "motivo")), tipoContratto: testo(v(r, "tipo")), ccnl: testo(v(r, "ccnl")),
      tariffa: numero(v(r, "tariffa")), costoOrario: numero(v(r, "costo")), retribuzioneOraria: numero(v(r, "retribuzione")),
    });
  }
  return { righe, scartate, mancano: [] };
}

/** Un contratto è cessato se ha un motivo di cessazione o la data reale di fine è già passata alla data del file. */
export const cessato = (c: Pick<ContrattoStd, "motivoCessazione" | "dataRealeFine">, alGiorno: string) => !!c.motivoCessazione || (!!c.dataRealeFine && c.dataRealeFine < alGiorno);

/** Contratti non cessati che finiscono nel mese di `oggi` (AAAA-MM-GG), dal primo all'ultimo giorno: da prorogare o lasciar scadere. */
export function inScadenzaNelMese<T extends Pick<ContrattoStd, "motivoCessazione" | "dataRealeFine">>(cs: T[], oggi: string): T[] {
  const [a, m] = oggi.split("-").map(Number);
  const inizio = `${oggi.slice(0, 7)}-01`, fine = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  return cs.filter((c) => !c.motivoCessazione && c.dataRealeFine && c.dataRealeFine >= inizio && c.dataRealeFine <= fine);
}

export const NOME_STATION_STD: Record<string, string> = { GLS: "GLS Bologna", PIU_STATION: "Più station" };
export type RiepilogoStd = { station: string; attivi: number; tempoPieno: number; indeterminato: number; prorogati: number; cessati: number; scadono: number };
/** Per station: attivi (di cui tempo pieno e a tempo indeterminato con l'agenzia), con almeno una proroga, cessati nel file, in scadenza nel mese di `oggi`. */
export function riepilogoStd(cs: ContrattoStd[], alGiorno: string, oggi: string): RiepilogoStd[] {
  const scad = new Set(inScadenzaNelMese(cs, oggi));
  const per = new Map<string, RiepilogoStd>();
  for (const c of cs) {
    const k = c.station ?? "?";
    const r = per.get(k) ?? { station: k, attivi: 0, tempoPieno: 0, indeterminato: 0, prorogati: 0, cessati: 0, scadono: 0 };
    if (cessato(c, alGiorno)) r.cessati++;
    else { r.attivi++; if (c.ftPt === "FT") r.tempoPieno++; if (/indeterminato/i.test(c.tipoContratto ?? "")) r.indeterminato++; if ((c.numProroghe ?? 0) > 0) r.prorogati++; }
    if (scad.has(c)) r.scadono++;
    per.set(k, r);
  }
  const peso = (s: string) => (s === "GLS" ? 2 : s === "PIU_STATION" || s === "?" ? 1 : 0);
  return [...per.values()].sort((x, y) => peso(x.station) - peso(y.station) || x.station.localeCompare(y.station));
}

/** Tariffa e costo orari medi pesati sulle ore settimanali (solo contratti attivi), raggruppati per cliente o per un'altra chiave. */
export function tariffeMedie(cs: ContrattoStd[], alGiorno: string, chiave: (c: ContrattoStd) => string = (c) => c.cliente): { cliente: string; contratti: number; tariffa: number | null; costo: number | null }[] {
  const gruppi = new Map<string, ContrattoStd[]>();
  for (const c of cs) if (!cessato(c, alGiorno)) gruppi.set(chiave(c), [...(gruppi.get(chiave(c)) ?? []), c]);
  return [...gruppi].sort(([a], [b]) => a.localeCompare(b)).map(([k, xs]) => {
    const media = (f: "tariffa" | "costoOrario") => { let s = 0, p = 0; for (const c of xs) { if (c[f] === null) continue; const w = c.oreSettimana ?? 1; s += c[f]! * w; p += w; } return p ? Math.round((s / p) * 100) / 100 : null; };
    return { cliente: k, contratti: xs.length, tariffa: media("tariffa"), costo: media("costoOrario") };
  });
}

/** Costo orario più diffuso tra i contratti attivi di un cliente, pesato sulle ore settimanali (è il prezzo dell'ora ordinaria degli autisti). */
export function costoPiuComune(cs: ContrattoStd[], alGiorno: string, cliente: ContrattoStd["cliente"] = "AMAZON"): number | null {
  const peso = new Map<number, number>();
  for (const c of cs) if (c.cliente === cliente && c.costoOrario !== null && !cessato(c, alGiorno)) peso.set(c.costoOrario, (peso.get(c.costoOrario) ?? 0) + (c.oreSettimana ?? 1));
  return [...peso].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Voci a ore dell'ADIT che seguono il prezzo dell'ora: carenza (percentuale) e contributo Decreto Dignità restano come sono. */
const VOCI_A_ORE = ["STANDARD", "MAGG50", "SUPP18", "STR30", "STR65", "SUPP65", "FESTIVITA", "FERIE_PERM_GOD"] as const;
export const SOGLIA_ADEGUAMENTO = 0.01;
/**
 * Se il costo orario del file dell'agenzia si scosta dall'ora ordinaria dell'ADIT più della soglia (per esempio un aumento
 * del contratto), le tariffe a ore si spostano tutte nella stessa proporzione. Sotto la soglia restano quelle dell'ADIT (fattore null).
 */
export function adeguaTariffe<T extends TariffeStd>(t: T, costoFile: number | null, soglia = SOGLIA_ADEGUAMENTO): { tariffe: T; fattore: number | null } {
  if (!costoFile || !t.STANDARD) return { tariffe: t, fattore: null };
  const f = costoFile / t.STANDARD;
  if (Math.abs(f - 1) <= soglia) return { tariffe: t, fattore: null };
  const out = { ...t };
  for (const v of VOCI_A_ORE) out[v] = Math.round(t[v] * f * 1000) / 1000;
  return { tariffe: out, fattore: f };
}
