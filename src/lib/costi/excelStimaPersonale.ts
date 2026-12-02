/**
 * Foglio "AMZ_<MMM>_<AA>" con la stessa struttura di Stima_Costo_personale.xlsx (blocco di 5 colonne per
 * station da G, colonne A–F di totale), già compilato con i dati del sito: si sposta nel file di
 * Alessandro con "Sposta o copia foglio". Le formule sono quelle del modello, rese uguali per tutte
 * le station; tre correzioni rispetto al modello di ottobre 2026 (vedi NOTE_MODELLO).
 */
import ExcelJS from "exceljs";
import type { Bucket } from "@/domain/costi/sic";

export type OreBlocco = { standardTot: number; magg: number; strTot: number; str65: number; suppTot: number; supp65: number; trasfTot: number; trasfDom: number };
export type BloccoStation = {
  station: string;
  sic: (OreBlocco & { teste: Record<Bucket, number>; costoMedio: Record<Bucket, number> }) | null;
  /** altre: voci ADIT non da ore (festività, ferie godute, carenza, CTRB, altro, integrazione MOG) come nella stima del sito */
  std: (OreBlocco & { ft: number; pt: number; mog: number; altre: number }) | null;
};
export type InputStimaPersonale = {
  mese: string; blocchi: BloccoStation[]; cdlBase: number;
  tariffe: { trasf: number; trasfDom: number; STANDARD: number; STR30: number; SUPP18: number; MAGG50: number; STR65: number; SUPP65: number };
  fonte: string;
  /** blocchi del foglio (default le 7 DS Amazon); GLS: [{ codice: "GLS", etichetta: "GLS-CASTELMAGGIORE (BO)" }] */
  stazioni?: { codice: string; etichetta: string }[];
  /** nome del foglio (default AMZ_MMM_AA) */
  nome?: string;
  /** righe di nota al posto di quelle Amazon */
  note?: string[];
};

export const STATION_ORDINE = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];
export const NOTE_MODELLO = [
  "Riga 2: ogni station somma le proprie ore (nel modello da DER2 in poi sommava il blocco della station dopo).",
  "F6, F43, F45 e CORSO (C30, C31): DER2 inclusa (nel modello mancava).",
  "Straordinari STD: per tutte le station si inserisce il totale (riga 37) e il 65% (riga 39); il 30% è la differenza (in DER1 era il contrario).",
];

const MESI = ["GEN", "FEB", "MAR", "APR", "MAG", "GIU", "LUG", "AGO", "SET", "OTT", "NOV", "DIC"];
const MESI_LUNGHI = ["GENNAIO", "FEBBRAIO", "MARZO", "APRILE", "MAGGIO", "GIUGNO", "LUGLIO", "AGOSTO", "SETTEMBRE", "OTTOBRE", "NOVEMBRE", "DICEMBRE"];
const L = (n: number) => { let s = ""; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const BUCKET_RIGA: [Bucket, number][] = [["CTI FT", 8], ["CTI PT", 9], ["CTI PT 32h", 10], ["DISPATCHER", 11]];
const r2 = (x: number) => Math.round(x * 100) / 100;

export const nomeFoglio = (mese: string) => `AMZ_${MESI[Number(mese.slice(5, 7)) - 1]}_${mese.slice(2, 4)}`;

export function foglioStimaPersonale(x: InputStimaPersonale): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FleetDSP";
  wb.calcProperties.fullCalcOnLoad = true; // Excel ricalcola tutto all'apertura
  const ws = wb.addWorksheet(x.nome ?? nomeFoglio(x.mese));
  const ST = x.stazioni ?? STATION_ORDINE.map((codice) => ({ codice, etichetta: codice }));
  const set = (ref: string, v: ExcelJS.CellValue, fmt?: string) => { const c = ws.getCell(ref); c.value = v; if (fmt) c.numFmt = fmt; };
  const f = (formula: string) => ({ formula: formula.replace(/^=/, "") });
  const giallo: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
  const input = (ref: string, v: number | null, fmt = "#,##0.##") => { set(ref, v === null ? null : r2(v), fmt); ws.getCell(ref).fill = giallo; };

  // colonne di ogni blocco: c0 etichetta, c1 SIC / teste, c2 STD / costo, c3 importo, c4 totale
  const base = (i: number) => 7 + 5 * i; // G = 7
  const col = (i: number, o: number) => L(base(i) + o);
  const tutte = (r: number, o = 1) => ST.map((_, i) => `${col(i, o)}${r}`).join("+");

  // ── colonne A–F
  set("A1", MESI_LUNGHI[Number(x.mese.slice(5, 7)) - 1]);
  set("B2", "ORE TOT"); set("E2", "costo sic (ERIKA) cdl base"); input("F2", x.cdlBase, "#,##0.00");
  set("A3", "TOTALE STATION");
  set("A4", "TOT. COSTO SIC"); set("B4", f("=+F8+F12+F14"));
  set("A5", "TOT. COSTO STD"); set("B5", f("=+F22+F28+F32"));
  set("A6", "ROTTE"); set("F6", f(`=${ST.map((_, i) => `${col(i, 4)}6`).join("+")}`));
  set("C7", "#teste/ore"); set("D7", "Costo");
  const t = x.tariffe;
  const sicRighe: [number, string, number][] = [[12, "TRASFERTE", t.trasf], [13, "TRASFERTE DOM.", t.trasfDom], [14, "STR 30%", t.STR30], [15, "SUPP 18%", t.SUPP18], [16, "MAGG 50%", t.MAGG50], [17, "STR 65%", t.STR65], [18, "SUPP 65%", t.SUPP65]];
  set("A8", "SIC");
  for (const [b, r] of BUCKET_RIGA) {
    set(`B${r}`, b); set(`C${r}`, f(`=+${tutte(r)}`)); set(`D${r}`, f(`=IFERROR(E${r}/C${r},0)`), "#,##0.00"); set(`E${r}`, f(`=${tutte(r, 3)}`), "#,##0.00");
  }
  set("F8", f("=+SUM(E8:E11)"), "#,##0.00");
  for (const [r, lab, v] of sicRighe) { set(`B${r}`, lab); set(`C${r}`, f(`=+${tutte(r)}`)); input(`D${r}`, v, "0.00"); set(`E${r}`, f(`=+C${r}*D${r}`), "#,##0.00"); }
  set("F12", f("=SUM(E12:E13)"), "#,##0.00"); set("F14", f("=SUM(E14:E18)"), "#,##0.00");
  const stdRighe: [number, string, number][] = [[22, "Standard STD", t.STANDARD], [23, "STR STD 30%", t.STR30], [24, "SUPP STD 18%", t.SUPP18], [25, "MAGG STD 50%", t.MAGG50], [26, "STR STD 65%", t.STR65], [27, "SUPP 65%", t.SUPP65], [28, "TRASFERTA ", t.trasf], [29, "TRASFERTA DOM", t.trasfDom], [30, "CORSO", 18.21], [31, "CORSO SUP", 16]];
  set("A22", "STD");
  for (const [r, lab, v] of stdRighe) { set(`B${r}`, lab); set(`C${r}`, f(`=+${tutte(r)}`)); input(`D${r}`, v, "0.00"); if (r <= 29) set(`E${r}`, f(`=+D${r}*C${r}`), "#,##0.00"); }
  set("F22", f("=SUM(E22:E27)"), "#,##0.00"); set("F28", f("=SUM(E28:E29)"), "#,##0.00");
  set("B32", "ALTRE VOCI ADIT"); set("E32", f(`=${tutte(32, 3)}`), "#,##0.00"); set("F32", f("=+E32"), "#,##0.00");
  set("E33", "SIC"); set("E34", "Strao"); set("F34", f("=+E14+E17"), "#,##0.00"); set("E35", "supp"); set("F35", f("=+E15+E18"), "#,##0.00"); set("E36", "magg"); set("F36", f("=+E16"), "#,##0.00");
  set("D43", "Trasf SIC"); set("F43", f(`=${tutte(43)}`)); set("D45", "Trasf tot"); set("F45", f(`=${ST.map((_, i) => `${col(i, 4)}45`).join("+")}`));

  // ── blocchi station
  ST.forEach(({ codice: st, etichetta }, i) => {
    const c = (o: number) => col(i, o);
    const b = x.blocchi.find((y) => y.station === st);
    set(`${c(0)}2`, f(`=SUM(${c(1)}37:${c(2)}37,${c(1)}34:${c(2)}34,${c(1)}40:${c(2)}40)`), "#,##0.0");
    set(`${c(0)}3`, etichetta); ws.getCell(`${c(0)}3`).font = { name: "Calibri", size: 11, bold: true };
    set(`${c(0)}4`, f(`=+${c(4)}8+${c(4)}12+${c(4)}14`), "#,##0.00");
    set(`${c(0)}5`, f(`=+${c(4)}22+${c(4)}28+${c(4)}32`), "#,##0.00");
    set(`${c(1)}7`, "#teste/ore"); set(`${c(2)}7`, "Costo");
    for (const [bk, r] of BUCKET_RIGA) {
      set(`${c(0)}${r}`, bk);
      input(`${c(1)}${r}`, b?.sic?.teste[bk] ?? 0, "0"); input(`${c(2)}${r}`, b?.sic?.costoMedio[bk] ?? 0, "#,##0.00");
      set(`${c(3)}${r}`, f(`=+${c(1)}${r}*${c(2)}${r}`), "#,##0.00");
    }
    set(`${c(4)}8`, f(`=+SUM(${c(3)}8:${c(3)}11)`), "#,##0.00");
    const sicDa: [number, string, number][] = [[12, "TRASFERTE", 44], [13, "TRASFERTE DOM.", 45], [14, "STR 30%", 38], [15, "SUPP 18%", 41], [16, "MAGG 50%", 36], [17, "STR 65%", 39], [18, "SUPP 65%", 42]];
    for (const [r, lab, da] of sicDa) {
      set(`${c(0)}${r}`, lab); set(`${c(1)}${r}`, f(`=+${c(1)}${da}`)); set(`${c(2)}${r}`, f(`=$D${r}`), "0.00"); set(`${c(3)}${r}`, f(`=+${c(1)}${r}*${c(2)}${r}`), "#,##0.00");
    }
    set(`${c(4)}12`, f(`=SUM(${c(3)}12:${c(3)}13)`), "#,##0.00"); set(`${c(4)}14`, f(`=SUM(${c(3)}14:${c(3)}18)`), "#,##0.00");
    set(`${c(0)}19`, "STD FT"); input(`${c(1)}19`, b?.std?.ft ?? 0, "0");
    set(`${c(0)}20`, "STD PT"); input(`${c(1)}20`, b?.std?.pt ?? 0, "0");
    set(`${c(0)}21`, "MOG"); input(`${c(1)}21`, b?.std?.mog ?? 0, "0");
    const stdDa: [number, string, number][] = [[22, "Standard STD", 35], [23, "STR STD 30%", 38], [24, "SUPP STD 18%", 41], [25, "MAGG STD 50%", 36], [26, "STR STD 65%", 39], [27, "SUPP 65%", 42], [28, "TRASFERTA ", 44], [29, "TRASFERTA DOM", 45]];
    for (const [r, lab, da] of stdDa) {
      set(`${c(0)}${r}`, lab); set(`${c(1)}${r}`, f(`=+${c(2)}${da}`)); set(`${c(2)}${r}`, f(`=$D${r}`), "0.00"); set(`${c(3)}${r}`, f(`=+${c(2)}${r}*${c(1)}${r}`), "#,##0.00");
    }
    set(`${c(4)}22`, f(`=SUM(${c(3)}22:${c(3)}27)`), "#,##0.00"); set(`${c(4)}28`, f(`=SUM(${c(3)}28:${c(3)}29)`), "#,##0.00");
    set(`${c(0)}32`, "ALTRE VOCI ADIT"); input(`${c(3)}32`, b?.std?.altre ?? 0, "#,##0.00"); set(`${c(4)}32`, f(`=+${c(3)}32`), "#,##0.00");
    set(`${c(0)}30`, "CORSO"); set(`${c(2)}30`, f("=$D30")); set(`${c(0)}31`, "CORSO SUP"); set(`${c(2)}31`, f("=$D31"));
    // tabella ore: SIC (c1) e STD (c2)
    set(`${c(1)}33`, "SIC"); set(`${c(2)}33`, "STD"); set(`${c(3)}33`, "SIC");
    const ore = (r: number, lab: string, k: keyof OreBlocco | null, formula?: (cc: string) => string) => {
      set(`${c(0)}${r}`, lab);
      for (const [o, pop] of [[1, b?.sic], [2, b?.std]] as const) {
        if (formula) set(`${c(o)}${r}`, f(formula(c(o))), "#,##0.0");
        else input(`${c(o)}${r}`, pop ? pop[k!] : 0, "#,##0.0");
      }
    };
    ore(34, "Standard tot", "standardTot");
    ore(35, "Ordin", null, (cc) => `=+${cc}34-${cc}36`);
    ore(36, "magg 50%", "magg");
    ore(37, "Strao tot", "strTot");
    ore(38, "STR 30%", null, (cc) => `=+${cc}37-${cc}39`);
    ore(39, "STR 65%", "str65");
    ore(40, "Supp tot", "suppTot");
    ore(41, "SUPP 18%", null, (cc) => `=+${cc}40-${cc}42`);
    ore(42, "SUPP 65%", "supp65");
    ore(43, "Trasf. TOT", "trasfTot");
    ore(44, "TRASFERTE", null, (cc) => `=+${cc}43-${cc}45`);
    ore(45, "TRASFERTE DOM.", "trasfDom");
    set(`${c(3)}34`, "Strao"); set(`${c(4)}34`, f(`=+${c(3)}14+${c(3)}17`), "#,##0.00");
    set(`${c(3)}35`, "supp"); set(`${c(4)}35`, f(`=+${c(3)}15+${c(3)}18`), "#,##0.00");
    set(`${c(3)}36`, "magg"); set(`${c(4)}36`, f(`=+${c(3)}16`), "#,##0.00");
    set(`${c(3)}37`, "Strao tot"); set(`${c(4)}37`, f(`=SUM(${c(4)}34:${c(4)}36)`), "#,##0.00");
    set(`${c(3)}45`, "trasf tot"); set(`${c(4)}45`, f(`=+${c(1)}43+${c(2)}43`), "0");
  });

  // note sotto la tabella
  let r = 51;
  set(`A${r++}`, `Compilato da FleetDSP (Costi a fine mese): ${x.fonte}. Dati dal sito: teste e costi medi (celle crema), tariffe (colonna D), ALTRE VOCI ADIT (riga 32) e ore delle righe Standard tot, magg 50%, Strao tot, STR 65%, Supp tot, SUPP 65%, Trasf. TOT e TRASFERTE DOM.; le altre sono formule.`);
  if (x.note) for (const n of x.note) set(`A${r++}`, n);
  else {
    set(`A${r++}`, "SIC: teste e costo medio per contratto dall'anagrafica CDL; ore e trasferte dal tracking SIC. STD: ore e trasferte dal tracking STD (Standard tot = ordinarie + domeniche/festivi).");
    set(`A${r++}`, "Riga 32 ALTRE VOCI ADIT = festività, ferie/ROL/ExF godute, carenza, CTRB Decr. Dignità (tariffa ADIT), altro e integrazione MOG fatturata nell'ADIT: con questa riga TOT. COSTO STD (B5) = stima STD del sito = P61 del foglio Costi F.O.");
    set(`A${r++}`, "Rotte (riga 6) non compilate.");
    for (const n of NOTE_MODELLO) set(`A${r++}`, `Correzione rispetto al modello: ${n}`);
  }
  vesti(ws, ST.length, base);
  ws.views = [{ state: "frozen", xSplit: 6, ySplit: 3 }];
  return wb;
}

// ── aspetto: stessi colori, bordi e celle unite dei fogli AMZ_/GLS_ di Stima Costo personale.xlsx
const CREMA = "FFFFF2CC", GIALLO = "FFFFFF00", AZZURRO = "FFBDD7EE", LILLA = "FFD9E1F2", GRIGIO = "FFD9D9D9", GRIGIO_CHIARO = "FFF2F2F2", GRIGIO_SCURO = "FFBFBFBF", BLU = "FF0070C0";
const tinta = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
type Lato = "top" | "bottom" | "left" | "right";

function vesti(ws: ExcelJS.Worksheet, nStation: number, base: (i: number) => number) {
  const ultima = base(nStation - 1) + 4;
  const cella = (r: number, c: number) => ws.getCell(r, c);
  const zona = (r1: number, c1: number, r2: number, c2: number, fa: (c: ExcelJS.Cell, r: number, k: number) => void) => { for (let r = r1; r <= r2; r++) for (let k = c1; k <= c2; k++) fa(cella(r, k), r, k); };
  const lato = (c: ExcelJS.Cell, l: Lato, style: ExcelJS.BorderStyle, argb = "FF000000") => { c.border = { ...c.border, [l]: { style, color: { argb } } }; };
  // blocchi di colonne: A–F e poi 5 per station
  const gruppi: [number, number][] = [[1, 6], ...Array.from({ length: nStation }, (_, i) => [base(i), base(i) + 4] as [number, number])];

  // fondi
  zona(4, 1, 5, ultima, (c) => { c.fill = tinta(GRIGIO_CHIARO); c.font = { name: "Calibri", size: 11, bold: true }; c.numFmt = "#,##0.00"; });
  zona(6, 1, 6, ultima, (c) => { c.fill = tinta(GRIGIO_SCURO); c.font = { name: "Calibri", size: 11, bold: true }; });
  zona(7, 1, 7, ultima, (c) => { c.font = { name: "Calibri", size: 11, bold: true }; c.alignment = { horizontal: "center" }; });
  ws.getCell("F2").fill = tinta(LILLA); ws.getCell("F2").font = { name: "Calibri", size: 11, bold: true };
  ws.getCell("A1").font = { name: "Calibri", size: 16 };
  for (const [da, a] of gruppi) {
    const stazione = da > 1;
    // righe 19–21 (teste STD) e blocco STD 22–31 in azzurro; le teste restano crema
    zona(19, da, 31, a, (c, r, k) => { if (!(stazione && r <= 21 && k === da + 1)) c.fill = tinta(AZZURRO); });
    // costo medio per contratto: senza colore, come nel modello (crema solo le teste)
    if (stazione) zona(8, da + 2, 11, da + 2, (c) => { c.fill = { type: "pattern", pattern: "none" }; });
    // tariffe: gialle nei blocchi station, crema nel totale
    zona(12, stazione ? da + 2 : 4, 18, stazione ? da + 2 : 4, (c) => { c.fill = tinta(stazione ? GIALLO : CREMA); });
    // riepilogo ore in grigio, con le etichette dei totali in azzurro
    zona(32, da, 45, a, (c) => { c.fill = tinta(GRIGIO); });
    if (stazione) for (const r of [34, 37, 40, 43]) { const c = cella(r, da); c.fill = tinta(AZZURRO); c.border = { top: { style: "thin", color: { argb: BLU } }, bottom: { style: "thin", color: { argb: BLU } }, left: { style: "thin", color: { argb: BLU } }, right: { style: "thin", color: { argb: BLU } } }; }
    if (stazione) { const c = cella(37, da + 3); c.fill = tinta(AZZURRO); c.border = cella(37, da).border; }
    // griglia: sottile nel SIC, puntinata nello STD
    zona(8, da, 18, a, (c) => { c.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }; });
    zona(19, da, 31, a, (c) => { c.border = { top: { style: "dotted" }, bottom: { style: "dotted" }, left: { style: "dotted" }, right: { style: "dotted" } }; });
    // celle unite: titolo, totali di gruppo, etichette SIC/STD
    const unisci = (r1: number, c1: number, r2: number, c2: number, al: Partial<ExcelJS.Alignment>) => { ws.mergeCells(r1, c1, r2, c2); cella(r1, c1).alignment = { vertical: "middle", ...al }; };
    unisci(3, da, 3, a, { horizontal: "center" }); cella(3, da).font = { name: "Calibri", size: 11, bold: true };
    if (stazione) { unisci(4, da, 4, a, { horizontal: "center" }); unisci(5, da, 5, a, { horizontal: "center" }); }
    else { unisci(4, 2, 4, 6, { horizontal: "right" }); unisci(5, 2, 5, 6, { horizontal: "right" }); unisci(8, 1, 18, 1, { horizontal: "center" }); unisci(22, 1, 31, 1, { horizontal: "center" }); }
    for (const [r1, r2] of [[8, 11], [12, 13], [14, 18], [22, 27], [28, 29]]) unisci(r1, a, r2, a, { horizontal: "right" });
    // cornice blu del blocco (righe 3–31) e righe di separazione
    for (let r = 3; r <= 31; r++) { lato(cella(r, da), "left", "medium", BLU); lato(cella(r, a), "right", "medium", BLU); }
    for (let k = da; k <= a; k++) {
      lato(cella(3, k), "top", "medium", BLU); lato(cella(3, k), "bottom", "medium", BLU);
      lato(cella(18, k), "bottom", "medium", BLU); lato(cella(21, k), "bottom", "medium", BLU); lato(cella(31, k), "bottom", "medium", BLU);
    }
  }
  ws.getColumn(1).width = 16; ws.getColumn(2).width = 17;
  for (let i = 3; i <= ultima; i++) ws.getColumn(i).width = 12;
  for (let i = 0; i < nStation; i++) ws.getColumn(base(i)).width = 16;
  ws.getColumn(6).width = 14;
}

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
