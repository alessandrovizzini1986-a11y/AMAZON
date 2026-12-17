// Un grafico vero di Excel (colonne affiancate) dentro un file scritto da exceljs, che i grafici non li sa fare:
// si aggiungono a mano i pezzi del formato (chart, drawing, relazioni, tipi) nello zip del file. Le serie puntano alle
// celle del foglio, quindi il grafico segue i numeri (e le formule) della tabella; i valori scritti qui servono solo
// a chi apre il file senza ricalcolarlo.
import JSZip from "jszip";

export type SerieGrafico = { nome: string; /** intervallo dei valori, es. "$O$20:$O$23" */ celle: string; valori: number[]; /** colore RRGGBB */ colore: string };
export type GraficoColonne = {
  foglio: string; titolo: string;
  /** intervallo delle etichette dei periodi, es. "$R$20:$R$23" */
  categorie: string; etichette: string[];
  serie: SerieGrafico[];
  /** riquadro del grafico sul foglio: righe e colonne contate da 0 */
  da: { col: number; riga: number }; a: { col: number; riga: number };
};

const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rif = (foglio: string, celle: string) => x(`'${foglio.replace(/'/g, "''")}'!${celle}`);

function xmlGrafico(g: GraficoColonne): string {
  const cat = `<c:cat><c:strRef><c:f>${rif(g.foglio, g.categorie)}</c:f><c:strCache><c:ptCount val="${g.etichette.length}"/>${g.etichette.map((e, i) => `<c:pt idx="${i}"><c:v>${x(e)}</c:v></c:pt>`).join("")}</c:strCache></c:strRef></c:cat>`;
  const serie = g.serie.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${x(s.nome)}</c:v></c:tx>`
    + `<c:spPr><a:solidFill><a:srgbClr val="${s.colore}"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>`
    + `<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="it-IT"/></a:p></c:txPr><c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`
    + cat
    + `<c:val><c:numRef><c:f>${rif(g.foglio, s.celle)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${s.valori.length}"/>${s.valori.map((v, k) => `<c:pt idx="${k}"><c:v>${v}</c:v></c:pt>`).join("")}</c:numCache></c:numRef></c:val></c:ser>`).join("");
  const asse = `<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`
    + `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + `<c:roundedCorners val="0"/><c:chart>`
    + `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="it-IT" sz="1200" b="1"/><a:t>${x(g.titolo)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`
    + `<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>`
    + `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${serie}<c:gapWidth val="70"/><c:axId val="50010001"/><c:axId val="50010002"/></c:barChart>`
    + `<c:catAx><c:axId val="50010001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>${asse}<c:crossAx val="50010002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`
    + `<c:valAx><c:axId val="50010002"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E7E9EE"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>${asse}<c:crossAx val="50010001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`
    + `</c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}

const xmlDisegno = (g: GraficoColonne) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`
  + `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`
  + `<xdr:twoCellAnchor><xdr:from><xdr:col>${g.da.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.da.riga}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${g.a.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.a.riga}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>`
  + `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Grafico 1"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>`
  + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic>`
  + `</xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`;

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

/** Aggiunge un grafico a colonne al foglio indicato. Se il foglio non si trova o ha già un disegno, il file torna com'è. */
export async function aggiungiGraficoColonne(buf: ArrayBuffer | Uint8Array, g: GraficoColonne): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(buf);
  const esci = () => zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  const leggi = (n: string) => zip.file(n)?.async("string") ?? Promise.resolve(null);
  const libro = await leggi("xl/workbook.xml"), relLibro = await leggi("xl/_rels/workbook.xml.rels"), tipi = await leggi("[Content_Types].xml");
  if (!libro || !relLibro || !tipi || !g.etichette.length) return esci();
  const idFoglio = [...libro.matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]).find((t) => new RegExp(`name="${x(g.foglio).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(t))?.match(/r:id="([^"]+)"/)?.[1];
  const bersaglio = idFoglio ? [...relLibro.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${idFoglio}"`))?.match(/Target="([^"]+)"/)?.[1] : null;
  if (!bersaglio) return esci();
  const percorso = `xl/${bersaglio.replace(/^\/?xl\//, "")}`, nome = percorso.split("/").pop()!;
  const foglio = await leggi(percorso);
  if (!foglio || foglio.includes("<drawing ")) return esci();

  const n = Object.keys(zip.files).filter((f) => /^xl\/charts\/chart\d+\.xml$/.test(f)).length + 1;
  zip.file(`xl/charts/chart${n}.xml`, xmlGrafico(g));
  zip.file(`xl/drawings/drawing${n}.xml`, xmlDisegno(g));
  zip.file(`xl/drawings/_rels/drawing${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/chart" Target="../charts/chart${n}.xml"/></Relationships>`);

  const percorsoRel = `xl/worksheets/_rels/${nome}.rels`, relFoglio = await leggi(percorsoRel), idDisegno = "rIdGrafico1";
  const nuovaRel = `<Relationship Id="${idDisegno}" Type="${REL}/drawing" Target="../drawings/drawing${n}.xml"/>`;
  zip.file(percorsoRel, relFoglio ? relFoglio.replace("</Relationships>", `${nuovaRel}</Relationships>`) : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nuovaRel}</Relationships>`);

  // <drawing> va dopo i margini e prima di note, tabelle ed estensioni: è l'ordine che Excel pretende
  const dove = ["<legacyDrawing", "<tableParts", "<extLst", "</worksheet>"].map((t) => foglio.indexOf(t)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
  let nuovo = foglio.slice(0, dove) + `<drawing r:id="${idDisegno}"/>` + foglio.slice(dove);
  if (!/<worksheet\b[^>]*xmlns:r=/.test(nuovo)) nuovo = nuovo.replace("<worksheet ", `<worksheet xmlns:r="${REL}" `);
  zip.file(percorso, nuovo);

  zip.file("[Content_Types].xml", tipi.replace("</Types>", `<Override PartName="/xl/charts/chart${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/><Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`));
  return esci();
}
