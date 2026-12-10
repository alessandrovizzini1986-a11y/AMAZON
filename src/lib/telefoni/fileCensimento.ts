import "server-only";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { IN_PIU, RUOLI, SCHEDE_STATION, SENZA_STATION, USI, giroCensimento, schedeFile } from "@/domain/telefoni/censimentoSim";

const BLU = "FF1F3A5F", GIALLO = "FFFFF4CC";
const it = (d: string) => d.split("-").reverse().join("/");

/**
 * Il file unico del censimento SIM da mettere su SharePoint (src/domain/telefoni/censimentoSim.ts): istruzioni, una scheda
 * per station con i numeri già scritti, "Senza station", "Numeri in più" e "Avanzamento" con le formule. I fogli sono
 * protetti senza password: si scrive solo nelle celle gialle. Niente PIN, PUK o IMEI.
 */
export async function fileCensimentoSim(): Promise<Buffer> {
  const sim = await db.sim.findMany({ select: { numero: true, iccid: true, station: true, assegnatario: true, inWind: true } });
  const schede = schedeFile(sim);
  const wb = new ExcelJS.Workbook();
  wb.creator = "FleetDSP";
  const usi = `"${Object.values(USI).join(",")}"`, ruoli = `"${RUOLI.join(",")}"`;
  const protezione = { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true, autoFilter: true, sort: false, insertRows: false, deleteRows: false };

  const istr = wb.addWorksheet("Istruzioni");
  const righe: [string, boolean?][] = [
    ["Censimento delle SIM", true],
    [`Da compilare entro il ${it(giroCensimento(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })).scadenza)}.`],
    [""],
    ["Cosa fare", true],
    ["1. Apri la scheda della tua station (DER1, DER2, … GLS): ci sono già tutti i numeri che risultano tuoi."],
    ["2. Per ogni numero scegli l'Uso dal menu: Assegnato, Rotazione, Ufficio, Ferma, Non trovata, Non è nostra."],
    ["   Vanno dichiarate TUTTE le SIM che funzionano, anche quelle dentro un telefono rotto o nel cassetto (uso «Ferma»)."],
    ["3. Se è Assegnato scrivi a chi (nome e cognome) e il ruolo (Driver, Dispatcher, Resp. mezzi, Operation, Supervisor, Altro)."],
    ["4. In «Compilato da» scrivi il tuo nome."],
    ["5. Hai in mano un numero che non trovi nella tua scheda? Cercalo con Ctrl+F in tutto il file: se è in un'altra scheda, NON cambiarlo lì: scrivilo in «Numeri in più» con la tua station."],
    ["6. Guarda anche la scheda «Senza station»: se un numero è tuo, scrivilo in «Numeri in più»."],
    [""],
    ["Cosa vuol dire ogni uso", true],
    ["Assegnato = la SIM è di una persona precisa.   Rotazione = passa da un driver all'altro (telefono di turno).   Ufficio = resta in ufficio o al dispatcher."],
    ["Ferma = la SIM funziona ma non si usa: dentro un telefono rotto, in un cassetto, di scorta."],
    ["Non trovata = dovrebbe essere qui ma non la troviamo.   Non è nostra = questo numero non è della nostra station."],
    [""],
    ["Ogni titolo di colonna ha una nota: passaci sopra con il mouse (triangolino rosso nell'angolo) per leggere cosa scrivere."],
    [""],
    ["Regole", true],
    ["Si scrive solo nelle celle gialle. Numero e ICCID non si cambiano e le righe non si cancellano."],
    ["Non servono ICCID, PIN o PUK: basta il numero di telefono."],
    ["Nessun numero viene chiuso per una risposta sola: «Non trovata» e «Non è nostra» servono a capire, non a chiudere."],
  ];
  for (const [testo, grassetto] of righe) { const r = istr.addRow([testo]); if (grassetto) r.font = { bold: true, size: testo === "Censimento delle SIM" ? 16 : 12 }; }
  istr.getColumn(1).width = 140;

  // ogni titolo di colonna ha la sua nota (passandoci sopra si legge cosa scrivere): richiesta del titolare
  const NOTE: Record<string, string> = {
    "Numero": "Il numero di telefono della SIM. Già scritto: non si cambia.",
    "ICCID": "Il codice stampato sulla SIM (19-20 cifre). Già scritto quando lo conosciamo: non serve cercarlo.",
    "Station": "La station che ha la SIM in mano. Scegli dal menu.",
    "Uso": "Scegli dal menu. Assegnato = di una persona precisa. Rotazione = passa da un driver all'altro. Ufficio = resta in ufficio o al dispatcher. Ferma = funziona ma non si usa (telefono rotto, cassetto, scorta). Non trovata = dovrebbe essere qui ma non la troviamo. Non è nostra = non è di questa station.",
    "Assegnato a": "Nome e cognome di chi usa la SIM (solo se Assegnato). Se c'è già un nome, controlla che sia giusto e correggilo se serve. Per una SIM ferma scrivi dov'è (es. «telefono rotto in ufficio»).",
    "Ruolo": "Il ruolo di chi la usa: Driver, Dispatcher, Resp. mezzi, Operation, Supervisor, Altro. Scegli dal menu.",
    "Note": "Tutto quello che serve sapere: telefono rotto, SIM da cambiare, numero condiviso con un'altra station…",
    "Compilato da": "Il tuo nome: chi ha compilato la riga.",
    "Scheda": "La scheda del file: una per station, più «Senza station».",
    "Numeri": "Quanti numeri ci sono nella scheda.",
    "Compilati": "Quanti numeri hanno già l'Uso scelto. Si aggiorna da solo.",
    "Mancano": "Numeri ancora da compilare.",
    "%": "Quanto è compilata la scheda.",
  };
  const intestazione = (ws: ExcelJS.Worksheet, col: string[]) => {
    const r = ws.addRow(col);
    r.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BLU } }; const n = NOTE[String(c.value)]; if (n) c.note = n; });
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  const giallo = (c: ExcelJS.Cell) => { c.protection = { locked: false }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GIALLO } }; };
  const menu = (c: ExcelJS.Cell, lista: string) => { c.dataValidation = { type: "list", allowBlank: true, formulae: [lista], showErrorMessage: true, errorTitle: "Scegli dal menu", error: "Usa una delle voci del menu." }; };

  for (const { scheda, righe: rr } of schede) {
    const ws = wb.addWorksheet(scheda);
    const conStation = scheda === SENZA_STATION;
    intestazione(ws, ["Numero", "ICCID", ...(conStation ? ["Station"] : []), "Uso", "Assegnato a", "Ruolo", "Note", "Compilato da"]);
    for (const x of rr) {
      const r = ws.addRow([x.numero, x.iccid ?? null, ...(conStation ? [null] : []), null, x.assegnatario ?? null, null, null, null]);
      const base = conStation ? 4 : 3;
      for (let i = conStation ? 3 : base; i <= base + 4; i++) giallo(r.getCell(i));
      menu(r.getCell(base), usi); menu(r.getCell(base + 2), ruoli);
      if (conStation) menu(r.getCell(3), `"${SCHEDE_STATION.join(",")}"`);
    }
    [14, 22, ...(conStation ? [9] : []), 14, 28, 14, 30, 20].forEach((w, i) => (ws.getColumn(i + 1).width = w));
    ws.autoFilter = { from: "A1", to: { row: 1, column: conStation ? 8 : 7 } };
    await ws.protect("", protezione);
  }

  const piu = wb.addWorksheet(IN_PIU);
  intestazione(piu, ["Numero", "Station", "Uso", "Assegnato a", "Ruolo", "Note", "Compilato da"]);
  for (let i = 0; i < 300; i++) {
    const r = piu.addRow([null, null, null, null, null, null, null]);
    for (let k = 1; k <= 7; k++) giallo(r.getCell(k));
    menu(r.getCell(2), `"${SCHEDE_STATION.join(",")}"`); menu(r.getCell(3), usi); menu(r.getCell(5), ruoli);
  }
  [14, 10, 14, 28, 14, 30, 20].forEach((w, i) => (piu.getColumn(i + 1).width = w));
  await piu.protect("", protezione);

  const av = wb.addWorksheet("Avanzamento");
  intestazione(av, ["Scheda", "Numeri", "Compilati", "Mancano", "%"]);
  for (const { scheda, righe: rr } of schede) {
    if (!rr.length) continue;
    const col = scheda === SENZA_STATION ? "D" : "C", n = rr.length + 1;
    const r = av.addRow([scheda, rr.length, { formula: `COUNTIF('${scheda}'!${col}2:${col}${n},"?*")` }, null, null]);
    r.getCell(4).value = { formula: `B${r.number}-C${r.number}` }; r.getCell(5).value = { formula: `IF(B${r.number}=0,0,C${r.number}/B${r.number})` }; r.getCell(5).numFmt = "0%";
  }
  const ult = av.rowCount, tot = av.addRow(["Totale", { formula: `SUM(B2:B${ult})` }, { formula: `SUM(C2:C${ult})` }, { formula: `SUM(D2:D${ult})` }, { formula: `IF(B${ult + 1}=0,0,C${ult + 1}/B${ult + 1})` }]);
  tot.font = { bold: true }; tot.getCell(5).numFmt = "0%";
  av.addRow([]); av.addRow([`Numeri in più scritti: `, { formula: `COUNTIF('${IN_PIU}'!A2:A301,"?*")+COUNT('${IN_PIU}'!A2:A301)` }]);
  [18, 10, 11, 10, 8].forEach((w, i) => (av.getColumn(i + 1).width = w));
  await av.protect("", protezione);
  wb.views = [{ x: 0, y: 0, width: 10000, height: 20000, firstSheet: 0, activeTab: 0, visibility: "visible" }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
