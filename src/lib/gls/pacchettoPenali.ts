import ExcelJS from "exceljs";
import JSZip from "jszip";
import { euroPenale, type Contestazione, type Lettera } from "@/domain/gls/contestaPenali";
import { etichettaMese } from "@/lib/mesi";
import { xlsxPerExcel } from "@/lib/incentivi-peak/xlsx";

/**
 * Il pacchetto da allegare alla mail per GLS: lettera (Word), riepilogo con le prove (Excel) ed estratti dei file (testo). Parte
 * così com'è: dentro non c'è niente di «solo per noi» (dubbi, cose che mancano) e nessun nome di persona.
 */
export type Estratto = { id: string; mandato: { file: string; righe: { riga: number; testo: string }[] }; stampe: { file: string; stampa: string; giorno: string; pda: number | null; righe: { riga: number; testo: string }[] }[] };
const it = (g: string) => g.split("-").reverse().join("/");
const EURO = '#,##0.00 "€"';

export async function excelPenali(xs: readonly Contestazione[], oggi: string): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const foglio = (nome: string, colonne: [string, number][], righe: (string | number | null)[][], euro: number[], totale?: (string | number | ExcelJS.CellFormulaValue)[]) => {
    const f = wb.addWorksheet(nome, { views: [{ state: "frozen", ySplit: 1 }], pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    f.columns = colonne.map(([header, width]) => ({ header, width }));
    righe.forEach((r) => f.addRow(r)); if (totale) f.addRow(totale);
    f.eachRow((r, i) => { r.alignment = { vertical: "top", wrapText: true }; if (i === 1 || (totale && i === f.rowCount)) r.font = { bold: true }; euro.forEach((c) => { r.getCell(c).numFmt = EURO; }); });
    f.getRow(1).eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF7" } }; });
    return f;
  };
  const n = xs.length, somma = (c: string, v: number) => ({ formula: `SUM(${c}2:${c}${n + 1})`, result: v }), stato = (x: Contestazione) => (x.entro >= oggi ? "Contestazione (art. 16)" : "Richiesta di verifica");
  foglio("Penali", [["N.", 5], ["Cosa chiediamo", 22], ["Mandato", 14], ["File del mandato", 22], ["Riga", 7], ["Causale", 26], ["Nota nel mandato", 34], ["Spedizione o ritiro", 18], ["Penale", 12], ["Da stornare", 12], ["Perché chiediamo lo storno", 80], ["Regola", 42]],
    xs.map((x, i) => [i + 1, stato(x), etichettaMese(x.mandato), x.origine.file, x.origine.riga, x.origine.causale, x.origine.nota, x.numero, x.messa, x.chiedo, x.perche, x.regola]), [9, 10],
    ["", "Totale", "", "", "", "", "", "", somma("I", xs.reduce((a, x) => a + x.messa, 0)), somma("J", xs.reduce((a, x) => a + x.chiedo, 0)), "", ""]);
  foglio("Prove", [["Penale n.", 9], ["Spedizione o ritiro", 18], ["Stampa di GLS", 26], ["Giorno", 12], ["File", 28], ["Riga", 8], ["Palmare", 9], ["Zona", 7], ["Cosa dice la riga", 60]],
    xs.flatMap((x, i) => (x.alleghiProve ? x.prove : []).map((p) => [i + 1, x.numero, p.stampa, it(p.giorno), p.nome, p.riga, p.pda, p.zona, p.cosa])), []);
  return xlsxPerExcel(wb);
}

/** `perNoi` = in pagina: tutte le righe, anche quelle che a GLS non si allegano, e senza testata. */
export function testoEstratti(xs: readonly Contestazione[], es: readonly Estratto[], perNoi = false): string {
  const out = perNoi ? [] : ["RIGHE DAI FILE DI GLS", "Ogni riga è copiata dal file, con il suo numero. I dati delle persone sono coperti da asterischi.", ""];
  const per = new Map(es.map((e) => [e.id, e]));
  xs.forEach((x, i) => {
    const e = per.get(x.id);
    if (!perNoi) out.push("=".repeat(100), `${i + 1}. ${x.numero} - ${x.titolo} - ${euroPenale(x.chiedo)}`, "");
    out.push(`Mandato: ${x.origine.file || etichettaMese(x.mandato)}`);
    for (const r of e?.mandato.righe ?? []) out.push(`  riga ${r.riga}: ${r.testo.trim()}`);
    (perNoi || x.alleghiProve ? x.prove : []).forEach((p, j) => {
      out.push("", `${p.stampa} del ${it(p.giorno)}${p.pda ? `, palmare ${p.pda}` : ""}${p.zona ? `, zona ${p.zona}` : ""} (file ${p.nome})`);
      const r = e?.stampe[j]?.righe[0]; if (r) out.push(`  riga ${r.riga}: ${r.testo}`);
      out.push(`  Dice: ${p.cosa}.`);
    });
    out.push("");
  });
  return out.join("\r\n");
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Un documento Word semplice: oggetto in grassetto, paragrafi, data e firma. */
export async function wordLettera(l: Lettera, societa: string, oggi: string): Promise<Uint8Array> {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const par = (t: string, grassetto = false, destra = false) => `<w:p><w:pPr><w:spacing w:after="160"/>${destra ? '<w:jc w:val="right"/>' : ""}</w:pPr>${t.split("\n").map((r, i) => `<w:r><w:rPr>${grassetto ? "<w:b/>" : ""}</w:rPr>${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${xml(r)}</w:t></w:r>`).join("")}</w:p>`;
  const corpo = [par(societa, true), par(it(oggi), false, true), par(`Oggetto: ${l.oggetto}`, true), ...l.paragrafi.map((p) => par(p)), par("Cordiali saluti"), par(`${societa}\n\n\nFirma ______________________________`)].join("");
  const z = new JSZip();
  z.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  z.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file("word/_rels/document.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  z.file("word/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`);
  z.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export async function faiPacchetto(xs: readonly Contestazione[], l: Lettera, societa: string, oggi: string, excel: Uint8Array, es: readonly Estratto[]): Promise<Uint8Array> {
  const z = new JSZip();
  z.file("1 Lettera.docx", await wordLettera(l, societa, oggi));
  z.file("2 Penali e prove.xlsx", excel);
  z.file("3 Righe dai file GLS.txt", `\ufeff${testoEstratti(xs, es)}`); // il segno iniziale serve al Blocco note per gli accenti
  return z.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
