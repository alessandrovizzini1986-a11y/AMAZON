import ExcelJS from "exceljs";
import { AREA_C, sommaVoci, type EsitoTelepass } from "@/domain/telepass/telepass";
import type { PermessoZtl } from "@/domain/costi/fo";
import { riepilogoRmpp, type RigaRmpp } from "@/domain/telepass/rmpp";
import { DS, ordinaStation, weeknumExcel } from "@/domain/telepass/comune";
import { L } from "@/lib/presenze/excelFineMese";

const f = (formula: string, result?: number | string) => ({ formula, result }) as ExcelJS.CellFormulaValue;
const bold = { bold: true };

const LARGHEZZE: Record<string, number> = { A: 16.3, B: 15, C: 48.9, D: 24.6, E: 9.3, F: 10.4, H: 10.3, I: 20.1, J: 22, K: 26.6, L: 9.7, M: 13.9, N: 16, P: 16, T: 10, X: 28, Y: 28 };

/**
 * MM_Telepass_<Mese>_<AAAA>.xlsx come l'atteso: tabella Toll (STATION valore,
 * WEEK formula), PVT a formule SUMIFS, ztlrimini con i permessi richiesti nel mese
 * (dal file TARGHE_ZTL salvato nel sito, importo su DER2), RMPP con i rapporti del file del mese
 * (IMPORTO DOVUTO per station nella colonna RMPP del PVT), Anomalie.
 * Le formule portano già il risultato calcolato, così il file si legge anche
 * prima del ricalcolo.
 */
export function excelTelepass(e: EsitoTelepass, ztl: PermessoZtl[] = [], rmpp: RigaRmpp[] = []): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FleetDSP";
  const ws = wb.addWorksheet(e.foglio);
  const nc = e.intestazione.length;
  const week = (d: unknown) => (d instanceof Date ? weeknumExcel(d) : undefined);
  ws.addTable({
    name: "Toll",
    ref: "A1",
    headerRow: true,
    style: { theme: "TableStyleMedium2", showRowStripes: true, showColumnStripes: false, showFirstColumn: false, showLastColumn: false },
    columns: e.intestazione.map((name) => ({ name, filterButton: true })),
    rows: (e.righe.length ? e.righe : [Array(nc - 1).fill(null)]).map((r) => [...Array.from({ length: nc - 1 }, (_, j) => r[j] ?? null), f("WEEKNUM(Toll[[#This Row],[Data]])", week(r[e.iData]))]),
  });
  for (let r = 2; r <= e.righe.length + 1; r++) {
    ws.getCell(r, e.iData + 1).numFmt = "mm-dd-yy";
    ws.getCell(r, e.iOra + 1).numFmt = "h:mm:ss";
  }
  for (const [c, w] of Object.entries(LARGHEZZE)) ws.getColumn(c).width = w;

  // PVT: STATION × WEEK di Importo (equivalente della pivot "Somma di Importo")
  const pv = wb.addWorksheet("PVT");
  pv.getCell("K1").value = "oggetto";
  pv.getCell("L1").value = `Transazioni Telepass ${e.anno}`;
  pv.getCell("A3").value = "Somma di Importo";
  pv.getCell("B3").value = "Etichette di colonna";
  pv.getCell("A4").value = "Etichette di riga";
  e.settimane.forEach((w, j) => (pv.getCell(4, 2 + j).value = w));
  const cT = 2 + e.settimane.length;
  pv.getCell(4, cT).value = "Totale complessivo";
  pv.getCell(4, cT + 2).value = "RMPP";
  pv.getCell(4, cT + 3).value = "ZTL";
  pv.getCell(4, cT + 4).value = "TOTALE";
  let r = 5;
  const totZtl = r2(ztl.reduce((a, p) => a + (p.importo ?? 0), 0));
  const ztlInPvt = e.stazioni.includes("DER2") ? totZtl : 0;
  const rmppSt: Record<string, number> = {};
  for (const x of rmpp) if (x.station) rmppSt[x.station] = r2((rmppSt[x.station] ?? 0) + x.dovuto);
  const rmppInPvt = r2(e.stazioni.reduce((a, st) => a + (rmppSt[st] ?? 0), 0));
  const tot = (st: string) => e.perStation[st] ?? 0;
  for (const st of e.stazioni) {
    pv.getCell(r, 1).value = st;
    e.settimane.forEach((w, j) => (pv.getCell(r, 2 + j).value = f(`SUMIFS(Toll[Importo],Toll[STATION],$A${r},Toll[WEEK],${L(2 + j)}$4)`, e.totali[st]?.[w] ?? 0)));
    pv.getCell(r, cT).value = f(`SUM(B${r}:${L(cT - 1)}${r})`, r2(tot(st)));
    // RMPP: somma di IMPORTO DOVUTO del foglio RMPP per la station della riga
    const m = rmppSt[st] ?? 0;
    if (rmpp.length) pv.getCell(r, cT + 2).value = f(`SUMIFS(RMPP!$O$2:$O$${rmpp.length + 1},RMPP!$E$2:$E$${rmpp.length + 1},$A${r})`, m);
    // ZTL Rimini/Cesena: tutta su DER2, somma della colonna NOTE del foglio ztlrimini
    const z = st === "DER2" && ztl.length ? totZtl : 0;
    if (z) pv.getCell(r, cT + 3).value = f(`SUM(ztlrimini!F2:F${ztl.length + 1})`, z);
    pv.getCell(r, cT + 4).value = f(`-${L(cT)}${r}+${L(cT + 2)}${r}+${L(cT + 3)}${r}`, r2(-tot(st) + z + m));
    r++;
  }
  pv.getCell(r, 1).value = "Totale complessivo";
  for (let c = 2; c <= cT; c++) {
    const w = e.settimane[c - 2];
    const v = c < cT ? e.stazioni.reduce((s, st) => s + (e.totali[st]?.[w] ?? 0), 0) : e.totale;
    pv.getCell(r, c).value = f(`SUM(${L(c)}5:${L(c)}${r - 1})`, r2(v));
  }
  pv.getCell(r, cT + 2).value = f(`SUM(${L(cT + 2)}5:${L(cT + 2)}${r - 1})`, rmppInPvt);
  pv.getCell(r, cT + 3).value = f(`SUM(${L(cT + 3)}5:${L(cT + 3)}${r - 1})`, ztlInPvt);
  pv.getCell(r, cT + 4).value = f(`-${L(cT)}${r}+${L(cT + 2)}${r}+${L(cT + 3)}${r}`, r2(-e.totale + ztlInPvt + rmppInPvt));
  for (let c = 1; c <= cT + 4; c++) pv.getCell(4, c).font = bold;
  pv.getCell(r, 1).font = bold;
  pv.getColumn(1).width = 24;
  // riga di raccordo per station (come nel file di esempio)
  const r2r = r + 4;
  DS.forEach((st, j) => { const c = pv.getCell(r2r, 5 + j); c.value = st; c.font = bold; });
  pv.getCell(r2r, 12).value = "TOTALE";
  pv.getCell(r2r, 12).font = bold;
  let somma = 0;
  DS.forEach((st, j) => {
    const v = e.stazioni.includes(st) ? r2(-tot(st) + (st === "DER2" ? ztlInPvt : 0) + (rmppSt[st] ?? 0)) : 0;
    somma += v;
    pv.getCell(r2r + 1, 5 + j).value = f(`IFERROR(INDEX(${L(cT + 4)}5:${L(cT + 4)}${r - 1},MATCH("${st}",A5:A${r - 1},0)),0)`, v);
  });
  pv.getCell(r2r + 1, 12).value = f(`SUM(E${r2r + 1}:K${r2r + 1})`, r2(somma));

  // ztlrimini: permessi con data di richiesta nel mese (NOTE = importo); RMPP resta vuoto, lo compila Alessandro
  const zt = wb.addWorksheet("ztlrimini");
  zt.addRow(["ZTL", "TARGA", "DATA RICHIESTA ATTIVAZIONE", "DAL", "AL", "NOTE", "WEEK"]);
  const giorno = (iso: string | null) => (iso ? new Date(iso + "T00:00:00Z") : null);
  ztl.forEach((p, i) => {
    const d = giorno(p.richiesta);
    zt.addRow([p.ztl, p.targa, d, giorno(p.dal), giorno(p.al), p.importo, d ? f(`WEEKNUM(C${i + 2})`, weeknumExcel(d)) : null]);
    for (const c of [3, 4, 5]) zt.getCell(i + 2, c).numFmt = "dd/mm/yyyy";
  });
  zt.getRow(1).font = bold;
  [22, 12, 28, 12, 12, 10, 8].forEach((w, i) => (zt.getColumn(i + 1).width = w));
  const rm = wb.addWorksheet("RMPP");
  rm.addRow(["CODICE SOCIETA'", "DATA", "N. RAPPORTO", "TARGA", "DS", "CL.", "ENTRATA ", "ORA ENTRATA", "USCITA", "ORA USCITA", "IMPORTO", "IMPORTO VERSATO", "SPESE FISSE", "SPESE VISURA", "IMPORTO DOVUTO", "EVENTUALE NUMERO PROGRESSIVO"]);
  rmpp.forEach((x, i) => {
    // DS = station ricondotta (quella che il PVT somma); se non si è capita resta il testo del file
    rm.addRow(["06", giorno(x.data), x.rapporto, x.targa, x.station ?? x.dsFile, x.classe, x.entrata, x.oraEntrata || null, x.uscita, x.oraUscita || null, x.importo, x.versato || null, x.speseFisse || null, x.speseVisura || null, x.dovuto, x.progressivo || null]);
    rm.getCell(i + 2, 2).numFmt = "dd/mm/yyyy";
    for (const c of [11, 12, 13, 14, 15]) rm.getCell(i + 2, c).numFmt = "#,##0.00";
  });
  rm.getRow(1).font = bold;
  [10, 12, 14, 11, 22, 5, 20, 9, 20, 9, 10, 10, 10, 10, 12, 16].forEach((w, i) => (rm.getColumn(i + 1).width = w));
  // Voci: il totale di ogni station diviso in pedaggi (con gli RMPP), Area C e altro; Area C: gli accessi del mese, senza nomi
  const rie = rmpp.length ? riepilogoRmpp(rmpp).perStation : {};
  const vo = wb.addWorksheet("Voci");
  vo.addRow(["STATION", "PEDAGGI", "AREA C", "ALTRO", "TOTALE"]);
  const stVoci = [...new Set([...Object.keys(e.voci), ...Object.keys(rie)])].sort(ordinaStation);
  stVoci.forEach((st, i) => {
    const v = sommaVoci([e.voci[st] ?? { pedaggi: 0, areaC: 0, altro: 0 }, { pedaggi: -(rie[st] ?? 0), areaC: 0, altro: 0 }]);
    vo.addRow([st, v.pedaggi, v.areaC, v.altro, f(`SUM(B${i + 2}:D${i + 2})`, r2(v.pedaggi + v.areaC + v.altro))]);
  });
  const fine = stVoci.length + 1;
  vo.addRow(["TOTALE", ...["B", "C", "D", "E"].map((c) => f(`SUM(${c}2:${c}${fine})`))]);
  vo.getRow(1).font = bold; vo.getRow(fine + 1).font = bold;
  for (const c of [2, 3, 4, 5]) vo.getColumn(c).numFmt = "#,##0.00";
  [26, 12, 12, 12, 12].forEach((w, i) => (vo.getColumn(i + 1).width = w));
  const ac = wb.addWorksheet("Area C");
  ac.addRow(["ID TRANSAZIONE", "DATA", "ORA", "TARGA", "STATION", "IMPORTO", "IMPORTO NEL FILE"]);
  e.accessiAreaC.forEach((a, i) => {
    ac.addRow([a.id, a.data ? new Date(a.data + "T00:00:00Z") : null, a.ora, a.targa, AREA_C.station, Math.abs(AREA_C.importo), a.importoFile]);
    ac.getCell(i + 2, 2).numFmt = "dd/mm/yyyy";
  });
  ac.getRow(1).font = bold;
  for (const c of [6, 7]) ac.getColumn(c).numFmt = "#,##0.00";
  [18, 12, 8, 12, 10, 10, 16].forEach((w, i) => (ac.getColumn(i + 1).width = w));
  const an = wb.addWorksheet("Anomalie");
  an.addRow(["Tipo", "Chiave", "N. transazioni", "Nota"]);
  for (const a of e.anomalie) an.addRow([a.tipo, a.chiave === "" ? null : a.chiave, a.n, a.nota]);
  return wb;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
