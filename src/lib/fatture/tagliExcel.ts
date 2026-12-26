// Excel dei «tagli della mattina» (rotte annullate in ritardo da Amazon, dalle fatture). Il foglio «Dati» ha una riga per
// giorno e station, con le colonne pronte per le tabelle pivot (anno, mese, settimana Amazon, giorno della settimana);
// gli altri fogli sono recap fatti di formule sul foglio «Dati», così i totali tornano sempre con le righe.
import ExcelJS from "exceljs";
import { xlsxPerExcel } from "@/lib/incentivi-peak/xlsx";
import { aggiungiGraficoColonne, type GraficoColonne } from "@/lib/xlsxGrafico";
import { chiaveMese, chiaveSettimana, giornoSettimana, GIORNI_SETTIMANA, nomeMese, numeroGiorno, pctTagliate, peggiore, perGiornoSettimana, perMese, perSettimana, perStation, totaleTagli, type GruppoTagli, type RigaTaglio } from "@/domain/fatture/tagli";

export type DatiExcelTagli = { righe: RigaTaglio[]; /** «2026» oppure «tutti gli anni» */ periodo: string; /** ultimo giorno in fattura */ fino: string | null; scaricatoIl: string; chi?: string };

const BLU = "FF1D3A6B", GRIGIO = "FFF2F4F7", MUTO = "FF667085";
const comeData = (d: string) => new Date(`${d}T00:00:00Z`);
const dataIt = (d: string) => d.split("-").reverse().join("/");
/** Il mese come testo che Excel non scambia per una data («2026-01 gennaio»): si ordina da solo e fa da chiave alle formule. */
const meseXls = (chiave: string) => `${chiave} ${nomeMese(chiave).split(" ")[0]}`;
function intesta(riga: ExcelJS.Row) {
  riga.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BLU } }; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; });
  riga.height = 32;
}
const TITOLI = ["Rotte tagliate", "Volte (giorni × station con tagli)", "Pagato da Amazon per i tagli €", "Rotte fatturate", "% tagliate sulle rotte previste"];
const LARGHEZZE = [{ width: 22 }, { width: 13 }, { width: 18 }, { width: 18 }, { width: 14 }, { width: 16 }];

/** Una tabella di recap: la colonna A è la chiave, le altre sono SOMMA.PIÙ.SE sulla colonna `col` del foglio «Dati». */
function tabella(ws: ExcelJS.Worksheet, prima: string, col: string, gruppi: GruppoTagli[], chiave: (g: GruppoTagli) => string) {
  intesta(ws.addRow([prima, ...TITOLI]));
  const da = ws.rowCount + 1;
  for (const g of gruppi) {
    const n = ws.rowCount + 1, k = `Dati!$${col}:$${col},$A${n}`;
    const r = ws.addRow([chiave(g), { formula: `SUMIFS(Dati!$H:$H,${k})`, result: g.tagliate }, { formula: `SUMIFS(Dati!$I:$I,${k})`, result: g.volte }, { formula: `SUMIFS(Dati!$J:$J,${k})`, result: g.importo },
      { formula: `SUMIFS(Dati!$K:$K,${k})`, result: g.fatturate }, { formula: `IF(B${n}+E${n}=0,"",B${n}/(B${n}+E${n}))`, result: g.pct ?? "" }]);
    r.getCell(4).numFmt = "#,##0.00"; r.getCell(6).numFmt = "0.0%";
  }
  const a = ws.rowCount, n = a + 1, tot = gruppi.reduce((t, g) => ({ tagliate: t.tagliate + g.tagliate, volte: t.volte + g.volte, importo: t.importo + g.importo, fatturate: t.fatturate + g.fatturate }), { tagliate: 0, volte: 0, importo: 0, fatturate: 0 });
  if (gruppi.length) {
    const r = ws.addRow(["Totale", { formula: `SUM(B${da}:B${a})`, result: tot.tagliate }, { formula: `SUM(C${da}:C${a})`, result: tot.volte }, { formula: `SUM(D${da}:D${a})`, result: Math.round(tot.importo * 100) / 100 },
      { formula: `SUM(E${da}:E${a})`, result: tot.fatturate }, { formula: `IF(B${n}+E${n}=0,"",B${n}/(B${n}+E${n}))`, result: pctTagliate(tot.tagliate, tot.fatturate) ?? "" }]);
    r.eachCell((c) => { c.font = { bold: true }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRIGIO } }; });
    r.getCell(4).numFmt = "#,##0.00"; r.getCell(6).numFmt = "0.0%";
  }
  return { da, a };
}

const GRAFICI = new WeakMap<ExcelJS.Workbook, GraficoColonne[]>();
const RIGHE_GRAFICO = 16;
/** Lascia lo spazio per un grafico sotto una tabella e ne tiene la descrizione (lo aggiunge `fileTagli`). */
function grafico(wb: ExcelJS.Workbook, ws: ExcelJS.Worksheet, titolo: string, t: { da: number; a: number }, gruppi: GruppoTagli[], etichetta: (g: GruppoTagli) => string) {
  if (!gruppi.length) return;
  ws.addRow([]);
  const riga = ws.rowCount;
  ws.getRow(riga + RIGHE_GRAFICO + 1).getCell(1).value = " ";
  GRAFICI.set(wb, [...(GRAFICI.get(wb) ?? []), { foglio: ws.name, titolo, categorie: `$A$${t.da}:$A$${t.a}`, etichette: gruppi.map(etichetta),
    serie: [{ nome: "Rotte tagliate", celle: `$B$${t.da}:$B$${t.a}`, valori: gruppi.map((g) => g.tagliate), colore: "257DE0" }], da: { col: 0, riga }, a: { col: 7, riga: riga + RIGHE_GRAFICO } }]);
}

/** Il file pronto da scaricare, con i grafici. */
export async function fileTagli(d: DatiExcelTagli): Promise<Uint8Array> {
  const wb = excelTagli(d);
  let buf = await xlsxPerExcel(wb);
  for (const g of GRAFICI.get(wb) ?? []) buf = await aggiungiGraficoColonne(buf, g);
  return buf;
}

export function excelTagli(d: DatiExcelTagli): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "FleetDSP"; wb.created = new Date(d.scaricatoIl);
  const giorni = perGiornoSettimana(d.righe), mesi = perMese(d.righe), settimane = perSettimana(d.righe), station = perStation(d.righe), tot = totaleTagli(d.righe);
  const frase = (g: GruppoTagli | null) => (g ? `${g.nome}: ${g.tagliate} rotte tagliate in ${g.volte} volte${g.pct !== null ? ` (${(g.pct * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}% delle rotte previste)` : ""}` : "nessun taglio");

  const recap = wb.addWorksheet("Recap", { views: [{ showGridLines: false }] });
  const fMese = wb.addWorksheet("Per mese", { views: [{ showGridLines: false }] });
  const fSett = wb.addWorksheet("Per settimana", { views: [{ state: "frozen", ySplit: 2 }] });
  const fSt = wb.addWorksheet("Per station", { views: [{ showGridLines: false }] });
  const dati = wb.addWorksheet("Dati", { views: [{ state: "frozen", ySplit: 1 }] });

  // ---- Dati: una riga per giorno e station in fattura (anche con zero tagli), pronta per le pivot
  dati.columns = [{ width: 12 }, { width: 7 }, { width: 18 }, { width: 11 }, { width: 12 }, { width: 9 }, { width: 8 }, { width: 10 }, { width: 10 }, { width: 14 }, { width: 10 }, { width: 10 }, { width: 10 }];
  intesta(dati.addRow(["Data", "Anno", "Mese", "Settimana Amazon", "Giorno", "N. giorno (1 = lunedì)", "Station", "Rotte tagliate", "Giorno con tagli (1 = sì)", "Pagato da Amazon per i tagli €", "Rotte fatturate", "Rotte previste", "% tagliate"]));
  for (const r of d.righe) {
    const n = dati.rowCount + 1;
    const riga = dati.addRow([comeData(r.data), Number(r.data.slice(0, 4)), meseXls(chiaveMese(r.data)), chiaveSettimana(r.data), giornoSettimana(r.data), numeroGiorno(r.data) + 1, r.ds, r.tagliate, r.tagliate > 0 ? 1 : 0, r.importo, r.fatturate,
      { formula: `H${n}+K${n}`, result: r.tagliate + r.fatturate }, { formula: `IF(L${n}=0,"",H${n}/L${n})`, result: pctTagliate(r.tagliate, r.fatturate) ?? "" }]);
    riga.getCell(1).numFmt = "dd/mm/yyyy"; riga.getCell(10).numFmt = "#,##0.00"; riga.getCell(13).numFmt = "0.0%";
  }
  dati.autoFilter = { from: "A1", to: `M${Math.max(dati.rowCount, 1)}` };

  // ---- Recap: le risposte in parole e il giorno della settimana
  recap.columns = LARGHEZZE;
  recap.addRow([`Tagli della mattina: rotte annullate in ritardo da Amazon — ${d.periodo}`]).font = { bold: true, size: 14 };
  recap.addRow([`Dalle fatture Amazon (voce «AMZL Late Cancel»)${d.fino ? `, complete fino al ${dataIt(d.fino)}` : ""}. Scaricato il ${new Date(d.scaricatoIl).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" })}${d.chi ? ` da ${d.chi}` : ""}.`]).font = { color: { argb: MUTO } };
  recap.addRow([]);
  for (const [t, v] of [
    ["In tutto", tot ? `${tot.tagliate} rotte tagliate in ${tot.volte} volte (giorni × station), in ${tot.giorni} giorni su ${tot.giorniTotali} in fattura${tot.pct !== null ? `: ${(tot.pct * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}% delle rotte previste` : ""}` : "nessun dato"],
    ["Giorno della settimana più frequente", frase(peggiore(giorni))], ["Settimana peggiore", frase(peggiore(settimane))], ["Mese peggiore", frase(peggiore(mesi))], ["Station con più tagli", frase(peggiore(station))],
  ] as const) { const r = recap.addRow([t, v]); r.getCell(1).font = { bold: true }; }
  recap.addRow(["«Peggiore» = con più rotte tagliate; accanto c'è la percentuale sulle rotte previste (fatturate + tagliate). I numeri delle tabelle sono formule sul foglio «Dati»."]).font = { color: { argb: MUTO } };
  recap.addRow([]);
  recap.addRow(["Per giorno della settimana"]).font = { bold: true, size: 12 };
  // tutti e sette i giorni, anche quelli senza righe, nell'ordine da lunedì a domenica
  const sette = GIORNI_SETTIMANA.map((nome, i) => giorni.find((g) => g.chiave === String(i)) ?? { chiave: String(i), nome, tagliate: 0, volte: 0, giorni: 0, giorniTotali: 0, importo: 0, fatturate: 0, pct: null });
  grafico(wb, recap, `Rotte tagliate per giorno della settimana — ${d.periodo}`, tabella(recap, "Giorno", "E", sette, (g) => g.nome), sette, (g) => g.nome);

  // ---- Per mese, per settimana, per station
  fMese.columns = LARGHEZZE;
  fMese.addRow([`Tagli della mattina per mese — ${d.periodo}`]).font = { bold: true, size: 14 };
  grafico(wb, fMese, `Rotte tagliate per mese — ${d.periodo}`, tabella(fMese, "Mese", "C", mesi, (g) => meseXls(g.chiave)), mesi, (g) => nomeMese(g.chiave));
  fSett.columns = LARGHEZZE;
  fSett.addRow([`Tagli della mattina per settimana Amazon (da domenica a sabato) — ${d.periodo}`]).font = { bold: true, size: 14 };
  tabella(fSett, "Settimana", "D", settimane, (g) => g.chiave);
  fSt.columns = LARGHEZZE;
  fSt.addRow([`Tagli della mattina per station — ${d.periodo}`]).font = { bold: true, size: 14 };
  tabella(fSt, "Station", "G", station, (g) => g.chiave);
  return wb;
}
