import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { excelMattina, fileMattina, type DatiExcelMattina, type RigaXls } from "@/lib/gls/mattinaExcel";
import { REGOLE_GLS } from "@/content/regoleGls";

// dati inventati
const riga = (x: Partial<RigaXls>): RigaXls => ({ giorno: "2026-12-22", gruppo: "giacenze", voce: "Giacenza da aprire", chiave: "E3 100000001", pda: 101, zona: null, motivo: "Rifiutata", data: "2026-12-22", ora: 605, file: "consegne finte.txt", riga: 12, rivista: null, dopo: null, sistemata: false, ...x });
const vuoto = { cause: "", nota: "", tempo: null, risposta: "", azione: "", ticket: "", stato: "da fare", chiusaDa: "" };
const D: DatiExcelMattina = {
  mese: "2026-12", nome: "dicembre 2026", scaricatoIl: "2026-12-27T20:00:00Z", alGiorno: 41, inCorso: false, giorniSenzaStampe: 1, senzaStampe: "21", senzaMandato: "21", senzaReport: "", penaliDi: "nel 2026", scade: null,
  giorni: [
    { ...vuoto, data: "2026-12-21", affidate: null, consegnate: null, deposito: null, previsti: 90, stampaConsegne: "no", stampaRitiri: "no", fermeDel: null },
    { ...vuoto, data: "2026-12-22", affidate: 100, consegnate: 90, deposito: 20, previsti: 110, stampaConsegne: "sì", stampaRitiri: "sì", fermeDel: null, tempo: 2, cause: "Furgoni fermi", ticket: "INC1" },
  ],
  righe: [riga({}), riga({ riga: 13, rivista: "2026-12-23", dopo: "riuscita" }), riga({ riga: 14, rivista: "2026-12-23", dopo: "non riuscita" }), riga({ gruppo: "nap", voce: "Ritiro a vuoto", pda: null, zona: "B1", riga: 3 })],
  palmari: [...[1, 2, 3, 4, 5].map((g) => ({ data: `2026-11-2${g}`, pda: 101, esiti: 50, consegnate: 45 })), { data: "2026-12-22", pda: 101, esiti: 60, consegnate: 30 }],
  motivi: [{ data: "2026-12-22", nome: "Rifiutata", noi: false, quanti: 30 }],
  penali: [{ mandato: "2026-11", causale: "NAP SENZA FIRMA", famiglia: "Prova del passaggio che manca (NAP)", numero: "E3 1", euro: 25, giorno: "2026-11-03", dove: "zona B1", dicono: "Ritiro non fatto.", esito: "", chiedo: null, file: "ritiri finti.txt", riga: 7, sigle: "PO.00 OS08" }],
  sito: { affidate: 100, consegnate: 90, resaContratto: 0.75, penali: 25, nonRiuscite: 30, inMeno: 24, daChiudere: 4 },
};
// `value` di una formula perde il risultato quando è zero: si legge `result`
const val = (ws: ExcelJS.Worksheet, c: string) => (ws.getCell(c).formula ? ws.getCell(c).result : ws.getCell(c).value);

describe("l'Excel del controllo di ogni mattina", () => {
  const wb = excelMattina(D), F = (n: string) => wb.getWorksheet(n)!;
  it("ha tutti i fogli, e ogni titolo di colonna ha la sua spiegazione, ripetuta in «Come si legge»", () => {
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Riepilogo", "Giorni", "Da chiudere", "Palmari", "Motivi", "Penali arrivate", "Soglie e importi", "Regole di GLS", "Prova del nove", "Come si legge", "Palmari per giorno"]);
    const come = JSON.stringify(F("Come si legge").getSheetValues());
    for (const n of ["Giorni", "Da chiudere", "Palmari", "Palmari per giorno", "Motivi", "Penali arrivate"]) F(n).getRow(3).eachCell((c) => { expect(c.note, `${n}: ${c.value}`).toBeTruthy(); expect(come).toContain(JSON.stringify(c.value).slice(1, -1)); });
  });
  it("i conti sono formule e danno i numeri della pagina; quello che manca resta vuoto, mai zero", () => {
    const g = F("Giorni"); for (const c of ["D5", "F5", "G5", "H5", "L5", "M5", "Q5", "B6", "G6"]) expect((g.getCell(c).value as { formula?: string }).formula, c).toBeTruthy();
    expect([val(g, "D5"), val(g, "F5"), val(g, "G5"), val(g, "H5"), val(g, "M5")]).toEqual([10, 0.9, 0.75, 24, 2]);
    expect(["B4", "C4", "D4", "F4", "G4", "L4", "Q4"].map((c) => val(g, c) || null)).toEqual([null, null, null, null, null, null, null]);
    const pp = F("Palmari per giorno"); expect(val(pp, "H9")).toBe(24); expect(val(pp, "G9")).toBe(0.9);
    // una riga per palmare, con le somme del mese
    expect(["A4", "B4", "C4", "D4", "F4", "G4"].map((x) => val(F("Palmari"), x))).toEqual([101, 1, 60, 30, 1, 24]);
  });
  it("una riga consegnata dopo non conta; un ritiro a vuoto vale solo se qualcuno segna che il foglio manca", () => {
    // le aperte in testa, poi i ritiri a vuoto, in fondo quella già a posto
    const r = F("Da chiudere"); expect(["I4", "I5", "I6", "I7"].map((c) => val(r, c))).toEqual(["sì", "sì", "da controllare", "no"]); expect(["J4", "J5", "J6", "J7"].map((c) => val(r, c))).toEqual([25, 25, 0, 0]);
    expect(r.getCell("I6").formula).toContain('IF(H6="no","sì",IF(B6="Ritiro a vuoto","da controllare"'); expect(r.getCell("O4").value).toBe("consegne finte.txt"); expect(r.getCell("P4").value).toBe(12); expect(r.getCell("G4").value).toBe("Fai aprire la giacenza.");
    // la spunta messa sulla pagina chiude la riga anche qui, e si legge nella colonna gialla
    const fatta = excelMattina({ ...D, righe: [riga({ sistemata: true })] }).getWorksheet("Da chiudere")!; expect([val(fatta, "H4"), val(fatta, "I4"), val(fatta, "J4")]).toEqual(["sì", "no", 0]);
  });
  it("gli importi stanno in Parametri, le regole ci sono tutte e la prova del nove torna", async () => {
    const k = F("Soglie e importi"); expect(k.getCell("A15").value).toBe("Ritiro da chiarire"); expect(k.getCell("A20").value).toBe("Ritiro a vuoto"); expect(k.getCell("B5").value).toBe(0.95);
    expect(F("Regole di GLS").rowCount).toBe(3 + Object.keys(REGOLE_GLS).length);
    const p = F("Prova del nove"); for (let n = 4; n <= p.rowCount; n++) expect(val(p, `E${n}`), String(p.getCell(`A${n}`).value)).toBe("torna");
    const rotto = excelMattina({ ...D, sito: { ...D.sito, affidate: 101 } }).getWorksheet("Prova del nove")!; expect(val(rotto, "E4")).toBe("NON TORNA");
    expect((await fileMattina(D)).length).toBeGreaterThan(10000);
  });
  it("il menu «sì / no» è un intervallo solo, anche oltre la riga 1000", async () => {
    // exceljs mette in fila gli indirizzi come testo (I1000 prima di I620) e farebbe due intervalli uno sopra l'altro
    const tante = Array.from({ length: 1200 }, (_, i) => riga({ gruppo: "nap", voce: "Ritiro a vuoto", pda: null, zona: "B1", riga: i, chiave: `E3 ${100000 + i}` }));
    const zip = await JSZip.loadAsync(await fileMattina({ ...D, righe: [riga({}), ...tante] })), fogli = await Promise.all(Object.keys(zip.files).filter((n) => /worksheets\/sheet\d+\.xml$/.test(n)).map((n) => zip.files[n].async("string")));
    expect(fogli.flatMap((x) => [...x.matchAll(/<dataValidation type="list"[^>]*sqref="([^"]+)"/g)].map((m) => m[1]))).toEqual(["H4:H1204"]);
    // nessuna cella sta in due regole, in nessun foglio
    for (const x of fogli) { const celle = [...x.matchAll(/<dataValidation [^>]*sqref="([^"]+)"/g)].flatMap((m) => { const [a, b = m[1]] = m[1].split(":"), [ca, ra] = [a.replace(/\d/g, ""), Number(a.replace(/\D/g, ""))], [cb, rb] = [b.replace(/\d/g, ""), Number(b.replace(/\D/g, ""))]; return Array.from({ length: rb - ra + 1 }, (_, i) => [...new Set([ca, cb])].map((c) => `${c}${ra + i}`)).flat(); }); expect(new Set(celle).size).toBe(celle.length); }
  });
  it("in testa ci sono le risposte, in parole; quello che non si sa non è un «No»", () => {
    const r = F("Riepilogo"), risposte = (w: ExcelJS.Worksheet) => [5, 6, 7, 8, 9, 10, 11, 12].map((n) => val(w, `B${n}`)), di = (x: Partial<DatiExcelMattina>) => excelMattina({ ...D, ...x }).getWorksheet("Riepilogo")!;
    expect(risposte(r)).toEqual(["No, nei giorni contati", "Sì, nei giorni contati", "Sì", "Sì", "Almeno", "Circa", "No", "Sì"]); expect(["C5", "C7", "C8", "C9", "C10"].map((c) => val(r, c))).toEqual([0.75, 2, 1, 50, 75]);
    // a mese aperto è «Finora»; prima di ottobre 2026 il malus non c'era, ma la «Resa mancata» può arrivare lo stesso
    expect(val(di({ inCorso: true }), "B5")).toBe("Finora no"); const luglio = di({ mese: "2026-07" }); expect([val(luglio, "B6"), String(val(luglio, "F6")).includes("Resa mancata")]).toEqual(["No", true]);
    // stampe mai lette, o che mancano: «Non lo so», mai «No» e mai zero euro
    const senza = di({ giorni: [D.giorni[0], { ...D.giorni[1], affidate: null, consegnate: null, stampaConsegne: "non letta", stampaRitiri: "non letta" }], righe: [], giorniSenzaStampe: 2, sito: { ...D.sito, affidate: null, consegnate: null, resaContratto: null } }); expect(risposte(senza).slice(0, 6)).toEqual(Array(6).fill("Non lo so")); expect(val(senza, "C8") || null).toBeNull();
    expect(val(di({ righe: [] }), "B7")).toBe("Non risulta"); expect(val(di({ righe: [] }), "B9")).toBe("Per ora niente"); expect(val(di({ righe: [], giorniSenzaStampe: 0 }), "B7")).toBe("No");
    expect(val(di({ penali: [{ ...D.penali[0], esito: "prove non ancora cercate" }] }), "B11")).toBe("Non lo so ancora"); expect(val(di({ penali: [{ ...D.penali[0], esito: "da contestare" }] }), "B11")).toBe("Sì");
    // le soglie scritte nelle frasi seguono le celle gialle
    expect(r.getCell("F5").formula).toContain("'Soglie e importi'!$B$5");
  });
  it("la prova del nove vede anche mezzo punto di resa, e una soglia cambiata non è un errore", () => {
    const p = excelMattina({ ...D, sito: { ...D.sito, resaContratto: 0.754 } }).getWorksheet("Prova del nove")!; expect(val(p, "E6")).toBe("NON TORNA");
    const righe = Array.from({ length: p.rowCount - 3 }, (_, i) => p.getCell(`E${4 + i}`).formula); expect(righe.filter((x) => x.includes("soglia cambiata"))).toHaveLength(1);
  });
  it("le spiegazioni sui titoli non restano tagliate: ogni nota è alta quanto il suo testo", async () => {
    const zip = await JSZip.loadAsync(await fileMattina(D)), vml = await zip.file("xl/drawings/vmlDrawing3.vml")!.async("string"), alte = [...vml.matchAll(/height:([\d.]+)pt/g)].map((m) => Number(m[1]));
    expect(alte).toHaveLength(16); expect(Math.max(...alte)).toBeGreaterThanOrEqual(90); expect(vml).not.toContain("height:59.1pt");
  });
  it("il file resta leggero: niente ricalcolo forzato, e il solito legge solo le righe di quel palmare", () => {
    expect(wb.calcProperties.fullCalcOnLoad).toBeFalsy();
    // con COUNTIFS e SUMIFS su tutto il foglio erano decine di milioni di confronti
    const pp = F("Palmari per giorno"); for (const c of ["F9", "G9", "H9"]) expect(pp.getCell(c).formula, c).not.toMatch(/IFS\(/);
    expect(pp.getCell("G9").formula).toContain("SUM(D4:D8)/SUM(C4:C8)");
  });
});
