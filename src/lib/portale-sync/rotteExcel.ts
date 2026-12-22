// Excel di «Rotte contro forecast»: gli stessi numeri della pagina Dati Amazon, giorno per giorno e DS per DS.
// Il foglio «Giorno per giorno» ha i dati; il foglio «Recap» li somma con formule (SOMMA.PIÙ.SE), così chi lo apre
// può rifare il conto e i totali tornano sempre con il dettaglio. Niente note sulle celle (Excel le legge male da exceljs).
import ExcelJS from "exceljs";
import { xlsxPerExcel } from "@/lib/incentivi-peak/xlsx";
import { aggiungiGraficoColonne, type GraficoColonne } from "@/lib/xlsxGrafico";
import { CATEGORIE, NOMI_CATEGORIA, oggiDi, type Categoria, type ConfrontoStazione, type GiornoConfronto, type OggiProvvisorio, type SettimanaVsForecast } from "./rotte-vs-forecast";

const D = "'Giorno per giorno'";
/** colonne del foglio di dettaglio con rotte e forecast di ogni tipo */
const COL: Record<Categoria, [string, string]> = { next: ["E", "F"], same: ["G", "H"], mfn: ["I", "J"] };
const GIORNI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
const giornoSett = (d: string) => GIORNI[new Date(`${d}T12:00:00Z`).getUTCDay()];
const dataIt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const comeData = (d: string) => new Date(`${d}T00:00:00Z`);
const FONTE = { harmony: "Harmony (pagate)", giro: "giro (eseguite)", misto: "Harmony e giro" } as const;
const lettera = (n: number) => String.fromCharCode(64 + n);
const pctDi = (r: number, f: number) => (f ? (r - f) / f : null);
const tot = (x: Record<Categoria, number>) => x.next + x.same + x.mfn;

const ROSSO = "FFB42318", VERDE = "FF067647", GRIGIO = "FFF2F4F7", BLU = "FF1D3A6B";
function intesta(riga: ExcelJS.Row) {
  riga.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BLU } }; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; });
}
function coloraPct(c: ExcelJS.Cell, p: number | null) {
  c.numFmt = "+0.0%;-0.0%;0.0%";
  if (p !== null && p <= -0.05) c.font = { ...(c.font ?? {}), color: { argb: ROSSO } };
  if (p !== null && p >= 0.05) c.font = { ...(c.font ?? {}), color: { argb: VERDE } };
}

export type DatiExcelRotte = Pick<SettimanaVsForecast, "settimana" | "da" | "a" | "stazioni" | "totale" | "oggi"> & { soglia: number; scaricatoIl: string; chi?: string };

/** Il grafico di ogni libro (exceljs non li sa scrivere: si aggiunge dopo, in `fileRotteForecast`). */
const GRAFICI = new WeakMap<ExcelJS.Workbook, GraficoColonne>();
/** Righe del foglio lasciate libere sotto le tabelle per il grafico. */
const RIGHE_GRAFICO = 18;

/** Il file pronto da scaricare: recap, giorno per giorno e il grafico della settimana (forecast contro rotte, giorno per giorno). */
export async function fileRotteForecast(d: DatiExcelRotte): Promise<Uint8Array> {
  const wb = excelRotteForecast(d), g = GRAFICI.get(wb), buf = await xlsxPerExcel(wb);
  return g ? aggiungiGraficoColonne(buf, g) : buf;
}

export function excelRotteForecast(d: DatiExcelRotte): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FleetDSP"; wb.created = new Date(d.scaricatoIl);
  const stazioni = d.stazioni.filter((s) => s.dettaglio.length), giorni = d.totale.dettaglio;

  // ---- foglio 2 (si scrive per primo perché il recap lo somma): una riga per giorno e DS
  const recap = wb.addWorksheet("Recap", { views: [{ showGridLines: false }] });
  const perSt = wb.addWorksheet("Station per station", { views: [{ showGridLines: false }] });
  const det = wb.addWorksheet("Giorno per giorno", { views: [{ state: "frozen", ySplit: 1 }] });
  det.columns = [{ width: 12 }, { width: 8 }, { width: 8 }, { width: 18 }, ...Array.from({ length: 10 }, () => ({ width: 13 }))];
  intesta(det.addRow(["Data", "Giorno", "DS", "Da dove vengono le rotte", ...CATEGORIE.flatMap((c) => [`${NOMI_CATEGORIA[c]} rotte`, `${NOMI_CATEGORIA[c]} forecast`]), "Totale rotte", "Totale forecast", "Differenza", "Differenza %"]));
  det.getRow(1).height = 32;
  for (const s of stazioni) for (const g of s.dettaglio) {
    const n = det.rowCount + 1, r = tot(g.rotte), f = tot(g.forecast);
    const riga = det.addRow([comeData(g.data), giornoSett(g.data), s.stazione, FONTE[g.fonte], ...CATEGORIE.flatMap((c) => [g.rotte[c], g.forecast[c]]),
      { formula: `E${n}+G${n}+I${n}`, result: r }, { formula: `F${n}+H${n}+J${n}`, result: f }, { formula: `K${n}-L${n}`, result: r - f }, { formula: `IF(L${n}=0,"",M${n}/L${n})`, result: pctDi(r, f) ?? "" }]);
    riga.getCell(1).numFmt = "dd/mm/yyyy"; riga.getCell(13).numFmt = "+0;-0;0"; coloraPct(riga.getCell(14), pctDi(r, f));
  }
  det.autoFilter = { from: "A1", to: `N${Math.max(det.rowCount, 1)}` };

  // ---- foglio 1: recap
  recap.columns = [{ width: 16 }, ...Array.from({ length: 16 }, () => ({ width: 10.5 })), { width: 11 }, { width: 26 }];
  recap.addRow([`Rotte contro forecast — settimana ${d.settimana} (da ${giornoSett(d.da)} ${dataIt(d.da)} a ${giornoSett(d.a)} ${dataIt(d.a)})`]).font = { bold: true, size: 14 };
  recap.addRow([giorni.length ? `Giorni confrontati: ${giorni.map((g) => `${giornoSett(g.data)} ${dataIt(g.data)}`).join(", ")}. Entrano solo i giorni chiusi con le rotte scaricate, contro il forecast degli stessi giorni.` : "Nessun giorno confrontato: le rotte della settimana non sono ancora scaricate."]);
  recap.addRow([`Scaricato il ${new Date(d.scaricatoIl).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" })}${d.chi ? ` da ${d.chi}` : ""}. I numeri di questa pagina sono formule sul foglio «Giorno per giorno».`]).font = { color: { argb: "FF667085" } };
  recap.addRow([]);

  const tabella = (ws: ExcelJS.Worksheet, titolo: string, prima: string, righe: { chiave: ExcelJS.CellValue; criterio: "C" | "A"; /** solo le righe di questa DS (per le tabelle di una station) */ ds?: string; valori: Record<Categoria, [number, number]>; extra: ExcelJS.CellValue[]; fmt?: string }[], extraTitoli: string[], oggi: OggiProvvisorio | null = null) => {
    ws.addRow([titolo]).font = { bold: true, size: 12 };
    const gruppi = ws.addRow([prima, ...[...CATEGORIE.map((c) => NOMI_CATEGORIA[c]), "Totale"].flatMap((n) => [n, "", "", ""]), ...extraTitoli]);
    const sotto = ws.addRow(["", ...Array.from({ length: 4 }, () => ["Rotte", "Forecast", "Differenza", "Differenza %"]).flat(), ...extraTitoli.map(() => "")]);
    for (let i = 0; i < 4; i++) ws.mergeCells(gruppi.number, 2 + i * 4, gruppi.number, 5 + i * 4);
    ws.mergeCells(gruppi.number, 1, sotto.number, 1);
    extraTitoli.forEach((_, i) => ws.mergeCells(gruppi.number, 18 + i, sotto.number, 18 + i));
    intesta(gruppi); intesta(sotto);
    const primaRiga = ws.rowCount + 1;
    for (const x of righe) {
      const n = ws.rowCount + 1, celle: ExcelJS.CellValue[] = [x.chiave];
      const solo = x.ds ? `,${D}!$C:$C,"${x.ds}"` : "";
      let tr = 0, tf = 0;
      CATEGORIE.forEach((c, i) => {
        const [r, f] = x.valori[c], cr = lettera(2 + i * 4), cf = lettera(3 + i * 4), cd = lettera(4 + i * 4); tr += r; tf += f;
        celle.push({ formula: `SUMIFS(${D}!$${COL[c][0]}:$${COL[c][0]},${D}!$${x.criterio}:$${x.criterio},$A${n}${solo})`, result: r }, { formula: `SUMIFS(${D}!$${COL[c][1]}:$${COL[c][1]},${D}!$${x.criterio}:$${x.criterio},$A${n}${solo})`, result: f },
          { formula: `${cr}${n}-${cf}${n}`, result: r - f }, { formula: `IF(${cf}${n}=0,"",${cd}${n}/${cf}${n})`, result: pctDi(r, f) ?? "" });
      });
      celle.push({ formula: `B${n}+F${n}+J${n}`, result: tr }, { formula: `C${n}+G${n}+K${n}`, result: tf }, { formula: `N${n}-O${n}`, result: tr - tf }, { formula: `IF(O${n}=0,"",P${n}/O${n})`, result: pctDi(tr, tf) ?? "" }, ...x.extra);
      const riga = ws.addRow(celle);
      if (x.fmt) riga.getCell(1).numFmt = x.fmt;
      riga.getCell(1).alignment = { horizontal: "left" };
      [...CATEGORIE, "tutte" as const].forEach((c, i) => { const [r, f] = c === "tutte" ? [tr, tf] : x.valori[c]; riga.getCell(4 + i * 4).numFmt = "+0;-0;0"; coloraPct(riga.getCell(5 + i * 4), pctDi(r, f)); });
    }
    const ultima = ws.rowCount;
    // oggi: rotte in programma lette dal giro, provvisorie. Sta sotto i giorni chiusi, in corsivo, e NON entra nel totale
    // (la somma si ferma alla riga `ultima`): sono numeri scritti, non formule, perché oggi non è nel foglio di dettaglio.
    let rigaOggi: number | null = null;
    if (oggi && righe.length) {
      const m = ultima + 1, celle: ExcelJS.CellValue[] = [comeData(oggi.data)];
      const tr = tot(oggi.rotte), tf = tot(oggi.forecast);
      [...CATEGORIE, "tutte" as const].forEach((c, i) => {
        const r = c === "tutte" ? tr : oggi.rotte[c], f = c === "tutte" ? tf : oggi.forecast[c], cr = lettera(2 + i * 4), cf = lettera(3 + i * 4), cd = lettera(4 + i * 4);
        celle.push(r, f, { formula: `${cr}${m}-${cf}${m}`, result: r - f }, { formula: `IF(${cf}${m}=0,"",${cd}${m}/${cf}${m})`, result: pctDi(r, f) ?? "" });
      });
      celle.push(`${giornoSett(oggi.data)} ${dataIt(oggi.data)} (provvisorio)`, "giro di oggi: rotte in programma, fuori dal totale");
      const riga = ws.addRow(celle);
      riga.eachCell((c) => { c.font = { italic: true, color: { argb: "FF667085" } }; });
      riga.getCell(1).numFmt = "dd/mm/yyyy"; riga.getCell(1).alignment = { horizontal: "left" };
      for (let i = 0; i < 4; i++) { riga.getCell(4 + i * 4).numFmt = "+0;-0;0"; riga.getCell(5 + i * 4).numFmt = "+0.0%;-0.0%;0.0%"; }
      rigaOggi = riga.number;
    }
    const n = ws.rowCount + 1;
    if (righe.length) {
      const somme = righe.reduce((t, x) => { CATEGORIE.forEach((c) => { t[c][0] += x.valori[c][0]; t[c][1] += x.valori[c][1]; }); return t; }, { next: [0, 0], same: [0, 0], mfn: [0, 0] } as Record<Categoria, [number, number]>);
      const tr = CATEGORIE.reduce((t, c) => t + somme[c][0], 0), tf = CATEGORIE.reduce((t, c) => t + somme[c][1], 0);
      const celle: ExcelJS.CellValue[] = ["Totale"];
      [...CATEGORIE, "tutte" as const].forEach((c, i) => {
        const [r, f] = c === "tutte" ? [tr, tf] : somme[c], cr = lettera(2 + i * 4), cf = lettera(3 + i * 4), cd = lettera(4 + i * 4);
        celle.push({ formula: `SUM(${cr}${primaRiga}:${cr}${ultima})`, result: r }, { formula: `SUM(${cf}${primaRiga}:${cf}${ultima})`, result: f }, { formula: `${cr}${n}-${cf}${n}`, result: r - f }, { formula: `IF(${cf}${n}=0,"",${cd}${n}/${cf}${n})`, result: pctDi(r, f) ?? "" });
      });
      const riga = ws.addRow(celle);
      riga.eachCell((c) => { c.font = { ...(c.font ?? {}), bold: true }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRIGIO } }; });
      [...CATEGORIE, "tutte" as const].forEach((c, i) => { const [r, f] = c === "tutte" ? [tr, tf] : somme[c]; riga.getCell(4 + i * 4).numFmt = "+0;-0;0"; coloraPct(riga.getCell(5 + i * 4), pctDi(r, f)); riga.getCell(5 + i * 4).font = { ...riga.getCell(5 + i * 4).font, bold: true }; });
    }
    ws.addRow([]);
    return { prima: primaRiga, ultima, oggi: rigaOggi };
  };
  const valori = (x: { rotte: Record<Categoria, number>; forecast: Record<Categoria, number> }) => Object.fromEntries(CATEGORIE.map((c) => [c, [x.rotte[c], x.forecast[c]]])) as Record<Categoria, [number, number]>;
  const diStazione = (s: ConfrontoStazione) => Object.fromEntries(CATEGORIE.map((c) => [c, [s[c].rotte, s[c].forecast]])) as Record<Categoria, [number, number]>;
  const fonteDi = (s: ConfrontoStazione) => (s.giorniHarmony.length === 0 ? "giro (eseguite)" : s.giorniHarmony.length === s.giorni.length ? "Harmony (pagate)" : `Harmony ${s.giorniHarmony.length} giorni su ${s.giorni.length}, poi giro`);
  tabella(recap, "Station per station", "DS", stazioni.map((s) => ({ chiave: s.stazione, criterio: "C" as const, valori: diStazione(s), extra: [s.giorni.length, fonteDi(s)] })), ["Giorni confrontati", "Da dove vengono le rotte"]);
  const etichette = giorni.map((g) => `${giornoSett(g.data)} ${dataIt(g.data)}`);
  const pg = tabella(recap, "Giorno per giorno, tutte le station", "Data", giorni.map((g: GiornoConfronto, i) => ({ chiave: comeData(g.data), criterio: "A" as const, valori: valori(g), extra: [etichette[i], FONTE[g.fonte]], fmt: "dd/mm/yyyy" })), ["Giorno", "Da dove vengono le rotte"], oggiDi(d.oggi));
  if (giorni.length) {
    // il grafico sta sotto le tabelle e legge le celle della tabella per giorno: colonna O forecast, N rotte, R il nome del giorno
    const titolo = recap.addRow(["Grafico: forecast contro rotte, giorno per giorno (tutte le station, tutti i tipi)"]);
    titolo.font = { bold: true, size: 12 };
    const riga = titolo.number; // numero della riga del titolo (da 1) = indice (da 0) della riga subito sotto, dove comincia il grafico
    for (let i = 0; i <= RIGHE_GRAFICO; i++) recap.getRow(riga + 1 + i).getCell(1).value = null;
    recap.getRow(riga + RIGHE_GRAFICO + 1).getCell(1).value = " ";
    const og = pg.oggi ? oggiDi(d.oggi) : null, fine = pg.oggi ?? pg.ultima;
    GRAFICI.set(wb, {
      foglio: "Recap", titolo: `Settimana ${d.settimana}: forecast contro rotte`, categorie: `$R$${pg.prima}:$R$${fine}`, etichette: og ? [...etichette, `${giornoSett(og.data)} ${dataIt(og.data)} (provvisorio)`] : etichette,
      serie: [{ nome: "Forecast", celle: `$O$${pg.prima}:$O$${fine}`, valori: [...giorni.map((g) => tot(g.forecast)), ...(og ? [tot(og.forecast)] : [])], colore: "98A2B3" }, { nome: "Rotte", celle: `$N$${pg.prima}:$N$${fine}`, valori: [...giorni.map((g) => tot(g.rotte)), ...(og ? [tot(og.rotte)] : [])], colore: "257DE0" }],
      da: { col: 0, riga }, a: { col: 11, riga: riga + RIGHE_GRAFICO },
    });
  }

  // foglio «Station per station»: per ogni DS i suoi giorni, tipo per tipo (formule sul dettaglio, per giorno e DS)
  perSt.columns = [{ width: 16 }, ...Array.from({ length: 16 }, () => ({ width: 10.5 })), { width: 11 }, { width: 26 }];
  perSt.addRow([`Rotte contro forecast, station per station e giorno per giorno — settimana ${d.settimana}`]).font = { bold: true, size: 14 };
  perSt.addRow(["Una tabella per station: una riga per giorno confrontato, con next day, same day e SWA/Micro. Il totale di ogni tabella è la riga della station nel foglio «Recap»."]).font = { color: { argb: "FF667085" } };
  perSt.addRow([]);
  for (const st of stazioni) {
    tabella(perSt, `${st.stazione}${st.mancanti.length ? ` (non ancora scaricati: ${st.mancanti.map((g) => `${giornoSett(g)} ${dataIt(g)}`).join(", ")})` : ""}`, "Data",
      st.dettaglio.map((g) => ({ chiave: comeData(g.data), criterio: "A" as const, ds: st.stazione, valori: valori(g), extra: [`${giornoSett(g.data)} ${dataIt(g.data)}`, FONTE[g.fonte]], fmt: "dd/mm/yyyy" })), ["Giorno", "Da dove vengono le rotte"], oggiDi(d.oggi, st.stazione));
  }

  const mancanti = d.stazioni.filter((s) => s.mancanti.length);
  if (mancanti.length) recap.addRow([`Non ancora nel confronto (rotte da scaricare con il giro): ${mancanti.map((s) => `${s.stazione} ${s.mancanti.map((g) => `${giornoSett(g)} ${dataIt(g)}`).join(", ")}`).join(" · ")}.`]).font = { color: { argb: ROSSO } };
  if (d.oggi) {
    const r = d.oggi.perStazione.reduce((t, x) => t + tot(x.rotte), 0), f = d.oggi.perStazione.reduce((t, x) => t + tot(x.forecast), 0);
    recap.addRow([`Oggi, ${giornoSett(d.oggi.data)} ${dataIt(d.oggi.data)} (provvisorio, fuori dai totali): ${r} rotte in programma contro ${f} di forecast.`]);
  }
  for (const t of [
    "Come si contano le rotte (come le paga Amazon):",
    `• Next day: rotte a blocco pieno con più di ${d.soglia} pacchi consegnati.`,
    "• Same day: ciclo del mattino più il maggiore dei due cicli del pomeriggio.",
    "• SWA/Micro: ogni ritiro MFN (SWA), più la micro cargo di DLO4 (cargo bike, 2 blocchi = 1 rotta, e Micro Oversize): ha una tariffa sua e sta fuori dalle next.",
    "• Dove c'è Harmony valgono le rotte pagate da Amazon; dove manca, le rotte eseguite lette dal giro del portale. Forecast: i file PROF caricati nel sito.",
    "• Le DS sono quelle della fattura: DLZ3 dentro DLZ2, DVN5 e DVN6 dentro DVN1.",
  ]) recap.addRow([t]).font = { color: { argb: "FF667085" } };
  return wb;
}
