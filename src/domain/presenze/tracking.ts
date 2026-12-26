/**
 * Lettura dei file "tracking" (ore per driver e giorno) compilati dagli
 * Operations. Porta in TypeScript la parte comune di controllo_trasferte_v2.py
 * e controllo_zucchetti.py: foglio del mese, riga di intestazione con "Tipo",
 * colonne giorno (date o interi 1..31 con sconfinamento di mese), blocchi per
 * lavoratore che iniziano dalla riga "Standard".
 */
import { addDays, at, isoFromParts, isoOf, key, text, type Cell, type SheetGrid } from "./grid";

export type DayCol = { col: number; date: string };
/** Una data dell'intestazione scritta con il mese o l'anno sbagliato, e come è stata letta. */
export type CorrezioneGiorno = { col: number; scritto: string; letto: string };

export type TrackingSheet = {
  grid: SheetGrid;
  headerRow: number;
  tipoCol: number;
  /** colonne giorno (tutte, anche fuori mese: i controlli filtrano sul periodo) */
  dayCols: DayCol[];
  header: string[]; // intestazione in minuscolo
  /** date dell'intestazione corrette dal lettore (mese o anno scritto sbagliato): vanno dette a chi fa il controllo */
  correzioni?: CorrezioneGiorno[];
};

export type TrackingBlock = {
  /** righe del blocco (indici nel foglio), la prima è "Standard" */
  rows: number[];
};

const lower = (v: Cell) => text(v).trim().toLowerCase();

function findHeader(g: SheetGrid): { row: number; tipoCol: number } | null {
  for (let r = 0; r < Math.min(8, g.rows.length); r++) {
    const row = g.rows[r] ?? [];
    const c = row.findIndex((v) => lower(v) === "tipo");
    if (c >= 0) return { row: r, tipoCol: c };
  }
  return null;
}

/**
 * Colonne giorno dopo "Tipo". Date vere: si prendono tutte, le colonne
 * "totale" intercalate (DLO5/DVN1) si saltano. Interi 1..31: rollover di mese
 * (28-29-30-31 iniziali = mese precedente, dopo il 31 viene il mese successivo)
 * e stop al primo "Totale" (DER1/DER2/DLZ2 hanno subtotali dopo).
 */
/** Dopo la colonna c i giorni interi ripartono da un numero più basso (es. 27…31, 1…26: DLO2/DLO4 agosto 2026). */
function rollover(hdr: unknown[], c: number): boolean {
  let prev: number | null = null;
  for (let k = c; k < hdr.length; k++) {
    const s = text(hdr[k] as never).trim();
    if (s.toLowerCase().startsWith("tot")) return false;
    if (!/^\d{1,2}$/.test(s)) continue;
    const d = Number(s);
    if (prev !== null && d < prev) return true;
    prev = d;
  }
  return false;
}

/**
 * Date dell'intestazione scritte con il mese o l'anno sbagliato (titolare 21/12/2026: nel tracking dei somministrati di DVN1
 * la settimana 14–20 dicembre era scritta «14/11 … 20/11», e il controllo dava «0 ore a tracking» per tutti in quei giorni).
 * I giorni di un foglio sono in fila: un tratto che rompe la fila si corregge **solo** se il posto dice senza dubbio che giorni
 * sono (il tratto prima e quello dopo combaciano contando le sue colonne; in testa o in coda, se è più corto del tratto
 * accanto) **e** il numero del giorno scritto è quello atteso: cioè è sbagliato solo il mese o l'anno. Altrimenti resta com'è.
 */
export function riparaDate(cols: DayCol[]): { cols: DayCol[]; correzioni: CorrezioneGiorno[] } {
  const tratti: number[][] = [];
  cols.forEach((c, i) => { if (i && c.date === addDays(cols[i - 1].date, 1)) tratti[tratti.length - 1].push(i); else tratti.push([i]); });
  if (tratti.length < 2) return { cols, correzioni: [] };
  const out = cols.map((c) => ({ ...c }));
  const correzioni: CorrezioneGiorno[] = [];
  for (let t = 0; t < tratti.length; t++) {
    const R = tratti[t], A = tratti[t - 1], B = tratti[t + 1];
    let attesa: ((k: number) => string) | null = null;
    if (A && B) { const fine = out[A[A.length - 1]].date; if (addDays(fine, R.length + 1) === cols[B[0]].date) attesa = (k) => addDays(fine, k + 1); }
    else if (A && R.length < A.length) { const fine = out[A[A.length - 1]].date; attesa = (k) => addDays(fine, k + 1); }
    else if (B && R.length < B.length) { const inizio = cols[B[0]].date; attesa = (k) => addDays(inizio, k - R.length); }
    if (!attesa) continue;
    const nuove = R.map((_, k) => attesa!(k));
    if (!R.every((i, k) => cols[i].date.slice(8) === nuove[k].slice(8))) continue;
    R.forEach((i, k) => { correzioni.push({ col: cols[i].col, scritto: cols[i].date, letto: nuove[k] }); out[i].date = nuove[k]; });
  }
  return { cols: out, correzioni };
}

const gm = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const gma = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * Cosa dire a chi fa il controllo sull'intestazione dei giorni del foglio letto per quel mese: le date corrette dal lettore
 * (da sistemare nel file) e i giorni del mese che nell'intestazione non ci sono (lì le ore non si possono leggere).
 * Frasi da mettere dopo «<station> <tipo>: nel file <nome> ».
 */
export function avvisiIntestazione(ts: TrackingSheet, anno: number, mese: number): string[] {
  const prefix = `${anno}-${String(mese).padStart(2, "0")}-`;
  const out: string[] = [];
  const foglio = ts.grid.name;
  const sue = (ts.correzioni ?? []).filter((c) => c.letto.startsWith(prefix) || c.scritto.startsWith(prefix));
  // tratti di correzioni di fila: una frase per tratto
  for (let i = 0; i < sue.length; ) {
    let j = i;
    while (j + 1 < sue.length && sue[j + 1].letto === addDays(sue[j].letto, 1)) j++;
    const a = sue[i], b = sue[j], annoDiverso = a.scritto.slice(0, 4) !== a.letto.slice(0, 4);
    const f = annoDiverso ? gma : gm;
    out.push(i === j
      ? `il foglio "${foglio}" ha un giorno scritto ${f(a.scritto)} al posto di ${f(a.letto)}: l'ho letto come ${f(a.letto)}. Correggi la data nell'intestazione del file.`
      : `il foglio "${foglio}" ha i giorni dal ${f(a.letto)} al ${f(b.letto)} scritti come ${f(a.scritto)}–${f(b.scritto)} (${annoDiverso ? "anno" : "mese"} sbagliato nell'intestazione): li ho letti come ${f(a.letto)}–${f(b.letto)}. Correggi le date nell'intestazione del file.`);
    i = j + 1;
  }
  // giorni del mese che l'intestazione non ha (solo fogli con le date: con i numeri 1..31 il mese non è scritto)
  const conDate = (ts.grid.rows[ts.headerRow] ?? []).some((v) => v instanceof Date);
  const presenti = new Set(ts.dayCols.filter((d) => d.date.startsWith(prefix)).map((d) => Number(d.date.slice(8))));
  if (conDate && presenti.size >= 15) {
    const ultimo = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
    const mancano = Array.from({ length: ultimo }, (_, k) => k + 1).filter((g) => !presenti.has(g));
    if (mancano.length) out.push(`nel foglio "${foglio}" non trovo ${mancano.length === 1 ? "il giorno" : "i giorni"} ${mancano.join(", ")} di ${String(mese).padStart(2, "0")}/${anno}: per quei giorni le ore non si leggono. Controlla le date dell'intestazione.`);
  }
  return out;
}

function dayColumns(g: SheetGrid, headerRow: number, tipoCol: number, anno: number, mese: number): { cols: DayCol[]; correzioni: CorrezioneGiorno[] } {
  const hdr = g.rows[headerRow] ?? [];
  const out: DayCol[] = [];
  let m: number | null = null;
  let prev: number | null = null;
  let intmode = false;
  for (let c = tipoCol + 1; c < hdr.length; c++) {
    const h = hdr[c];
    if (h === null || h === undefined || h === "") continue;
    if (h instanceof Date) {
      out.push({ col: c, date: isoOf(h) });
      continue;
    }
    const s = text(h).trim();
    const sl = s.toLowerCase();
    if (sl.startsWith("tot") || sl.startsWith("somma")) {
      if (intmode) break;
      continue;
    }
    if (/^\d{1,2}$/.test(s) && Number(s) >= 1 && Number(s) <= 31) {
      const d = Number(s);
      intmode = true;
      if (m === null) m = d >= 28 || (d > 15 && rollover(hdr, c)) ? mese - 1 : mese;
      else if (prev !== null && d < prev) m += 1;
      prev = d;
      let y = anno;
      let mm = m;
      if (mm < 1) { mm = 12; y = anno - 1; }
      else if (mm > 12) { mm = 1; y = anno + 1; }
      const iso = isoFromParts(y, mm, d);
      if (iso) out.push({ col: c, date: iso });
    }
  }
  // solo i fogli con le date vere: con i numeri 1..31 il mese lo decide chi legge, non c'è niente da riparare
  return intmode ? { cols: out, correzioni: [] } : riparaDate(out);
}

/**
 * Sceglie il foglio le cui colonne-giorno coprono più giorni del mese
 * richiesto (il nome del foglio può essere "10.26", "Ottobre", "Settembre2026"
 * o perfino il mese sbagliato: conta il contenuto).
 */
export function findTrackingSheet(sheets: SheetGrid[], anno: number, mese: number): TrackingSheet {
  const prefix = `${anno}-${String(mese).padStart(2, "0")}-`;
  let best: { n: number; ts: TrackingSheet } | null = null;
  let headerFound = false;
  for (const g of sheets) {
    const h = findHeader(g);
    if (!h) continue;
    headerFound = true;
    const { cols: dayCols, correzioni } = dayColumns(g, h.row, h.tipoCol, anno, mese);
    const n = dayCols.filter((d) => d.date.startsWith(prefix)).length;
    if (n > 0 && (!best || n > best.n)) {
      best = {
        n,
        ts: { grid: g, headerRow: h.row, tipoCol: h.tipoCol, dayCols, header: (g.rows[h.row] ?? []).map(lower), correzioni },
      };
    }
  }
  if (!best) {
    throw new Error(
      headerFound
        ? `non trovo il foglio con i giorni di ${String(mese).padStart(2, "0")}/${anno}`
        : "non trovo la riga dei titoli con la colonna «Tipo»",
    );
  }
  return best.ts;
}

/** Blocchi per lavoratore: dalla riga "Standard" fino alla successiva. */
export function trackingBlocks(ts: TrackingSheet): TrackingBlock[] {
  const blocks: TrackingBlock[] = [];
  for (let r = ts.headerRow + 1; r < ts.grid.rows.length; r++) {
    const t = at(ts.grid, r, ts.tipoCol);
    if (t === null || t === undefined) continue;
    if (lower(t) === "standard") blocks.push({ rows: [r] });
    else if (blocks.length) blocks[blocks.length - 1].rows.push(r);
  }
  return blocks;
}

/** Colonna la cui intestazione inizia con una delle opzioni (in ordine di preferenza). */
export function headerCol(ts: TrackingSheet, opts: string[], maxCol = Infinity): number | null {
  for (const o of opts) {
    const i = ts.header.findIndex((v, j) => j < maxCol && v.startsWith(o));
    if (i >= 0) return i;
  }
  return null;
}

export const cellNote = (ts: TrackingSheet, r: number, c: number) => ts.grid.notes.get(key(r, c)) ?? null;
export const isFormula = (ts: TrackingSheet, r: number, c: number) => ts.grid.formulas.has(key(r, c));

/** Popolazione dal nome file: "Sic"/"SIC" → SIC, "std"/"STD" → STD. */
export function tipoFromName(fileName: string): "SIC" | "STD" | null {
  const up = fileName.toUpperCase();
  if (/(^|[^A-Z])SIC([^A-Z]|$)/.test(up) || up.includes("_SIC_")) return "SIC";
  if (/(^|[^A-Z])STD([^A-Z]|$)/.test(up) || up.includes("_STD_")) return "STD";
  return up.includes("SIC") ? "SIC" : up.includes("STD") ? "STD" : null;
}
