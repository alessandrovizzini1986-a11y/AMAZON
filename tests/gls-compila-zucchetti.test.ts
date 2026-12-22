import { describe, it, expect } from "vitest";
import fs from "node:fs";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { leggiZucchetti, mappaZucchetti, type PersonaZucchetti, type Zucchetti } from "@/domain/gls/verifica";
import { celleDaScrivere, erroreFascia, fasciaScritta, frasePiano, minutiDaTesto, orarioSolito, pianoZucchetti, type Fascia, type Settimana } from "@/domain/gls/compilaZucchetti";
import { scriviOrariZucchetti } from "@/lib/gls/zucchettiFile";

// Titolare 22/12/2026: «quando carico il file Zucchetti vanno messi gli orari standard: devi leggerti lo Zucchetti del mese
// precedente e, considerando le date e i giorni, compilarmi quello nuovo; se cambia una persona il sito si ferma e mi chiede
// i giorni di lavoro e l'orario da mettere per ogni giorno». Persone e codici fiscali inventati.
const giorniDi = (mese: string) => { const [a, m] = mese.split("-").map(Number); return Array.from({ length: new Date(Date.UTC(a, m, 0)).getUTCDate() }, (_, i) => `${mese}-${String(i + 1).padStart(2, "0")}`); };
const gs = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const PIENO: Fascia = { e1: 510, u1: 750, e2: 810, u2: 1050 }, MATTINA: Fascia = { e1: 480, u1: 720, e2: null, u2: null };
const ore = (f: Fascia) => ((f.u1! - f.e1!) + (f.e2 !== null ? f.u2! - f.e2 : 0)) / 60;
/** Una persona con un orario per giorno della settimana (0 = domenica), più eccezioni per data. */
const persona = (cf: string, mese: string, sett: Partial<Record<number, Fascia>>, eccezioni: Record<string, Fascia | null> = {}, pct = 1): PersonaZucchetti => {
  const giorni: PersonaZucchetti["giorni"] = {};
  for (const d of giorniDi(mese)) { const f = d in eccezioni ? eccezioni[d] : sett[gs(d)] ?? null; if (f) giorni[d] = { ...f, ore: ore(f) }; }
  return { matricola: `S${cf.slice(3, 6)}`, cf, nome: `PROVA ${cf.slice(3, 6)}`, pct, giorni };
};
const LUN_VEN = { 1: PIENO, 2: PIENO, 3: PIENO, 4: PIENO, 5: PIENO };
const zuc = (mese: string, persone: PersonaZucchetti[]): Zucchetti => ({ mese, persone, date: giorniDi(mese) });
const vuota = (cf: string, pct = 1): PersonaZucchetti => ({ matricola: `S${cf.slice(3, 6)}`, cf, nome: `PROVA ${cf.slice(3, 6)}`, pct, giorni: {} });
const A = "TSTAAA80A01H501X", B = "TSTBBB80A01H501X", C = "TSTCCC80A01H501X", D = "TSTDDD80A01H501X";
const FESTIVI = ["2026-11-01", "2026-11-30", "2026-12-08", "2026-12-25", "2026-12-26"];

describe("orario solito di una persona, dal mese prima", () => {
  it("per ogni giorno della settimana l'orario più frequente; i giorni senza orario sono riposo", () => {
    const p = persona(A, "2026-11", { ...LUN_VEN, 6: MATTINA });
    const s = orarioSolito(p, giorniDi("2026-11"));
    expect(s.settimana[0]).toBeNull();
    expect(s.settimana[1]).toEqual(PIENO);
    expect(s.settimana[6]).toEqual(MATTINA);
    expect(s.regolare).toBe(true);
    expect(s.seguiti[1]).toEqual([5, 5]); // novembre 2026 ha cinque lunedì
  });
  it("un giorno diverso dal solito (ferie, un cambio) non sposta l'orario; il patrono di lunedì non conta", () => {
    // lunedì 30/11 è il patrono di GLS, lasciato vuoto; un mercoledì di mattina sola
    const p = persona(A, "2026-11", LUN_VEN, { "2026-11-30": null, "2026-11-11": MATTINA });
    const s = orarioSolito(p, giorniDi("2026-11"), new Set(FESTIVI));
    expect(s.settimana[1]).toEqual(PIENO);
    expect(s.seguiti[1]).toEqual([4, 4]); // il festivo è fuori dal conto
    expect(s.settimana[3]).toEqual(PIENO);
    expect(s.seguiti[3]).toEqual([3, 4]);
    expect(s.regolare).toBe(true); // 3 su 4 basta
  });
  it("lo stesso giorno della settimana con orari diversi metà e metà: non è regolare", () => {
    const p = persona(A, "2026-11", LUN_VEN, { "2026-11-03": MATTINA, "2026-11-10": MATTINA });
    const s = orarioSolito(p, giorniDi("2026-11"));
    expect(s.seguiti[2]).toEqual([2, 4]);
    expect(s.regolare).toBe(false);
    // a pari merito vale l'orario visto più di recente (il 17 e il 24 erano a orario pieno)
    expect(s.settimana[2]).toEqual(PIENO);
  });
});

describe("piano di compilazione: quando si copia e quando il sito si ferma", () => {
  const prima = zuc("2026-11", [persona(A, "2026-11", LUN_VEN), persona(B, "2026-11", LUN_VEN, { "2026-11-03": MATTINA, "2026-11-10": MATTINA }), persona(C, "2026-11", LUN_VEN, {}, 0.5), persona("TSTZZZ80A01H501X", "2026-11", LUN_VEN)]);
  const nuovo = zuc("2026-12", [vuota(A), vuota(B), vuota(C, 0.75), vuota(D)]);
  it("regolare = copiata; orario non regolare, part-time cambiato e persona nuova = da decidere", () => {
    const p = pianoZucchetti({ prima, nuovo, festiviPrima: FESTIVI, festivi: FESTIVI });
    expect(p.persone.map((x) => x.stato)).toEqual(["COPIATA", "IRREGOLARE", "PT_CAMBIATO", "NUOVA"]);
    expect(p.persone.map((x) => x.risolta)).toEqual([true, false, false, false]);
    expect(p.daDecidere).toBe(3);
    expect(p.pronto).toBe(false);
    expect(p.consecutivi).toBe(true);
    expect(p.uscite.map((u) => u.nome)).toEqual(["PROVA ZZZ"]);
    expect(p.persone[3].perche).toBe("nel mese prima non c'era");
    expect(p.persone[2].perche).toBe("il part-time era 50%, adesso è 75%");
    expect(p.persone[1].perche).toBe("il martedì ha avuto lo stesso orario solo 2 volte su 4");
    expect(frasePiano(p)).toBe("4 persone: 1 con l'orario del mese prima, 1 nuova, 1 con l'orario non regolare, 1 con il part-time cambiato.");
  });
  it("ogni data prende l'orario del suo giorno della settimana, non quello della stessa data del mese prima", () => {
    const p = pianoZucchetti({ prima, nuovo, festiviPrima: FESTIVI, festivi: FESTIVI, neiFestivi: "NORMALE" });
    const a = p.persone[0];
    expect(a.giorni["2026-12-01"]).toEqual(PIENO); // martedì (il 1° novembre era domenica)
    expect(a.giorni["2026-12-05"]).toBeNull(); // sabato
    expect(a.giorni["2026-12-06"]).toBeNull(); // domenica
    expect(a.oreMese).toBe(23 * 8); // dicembre 2026 ha 23 giorni da lunedì a venerdì
  });
  it("nei festivi il sito non sceglie: finché non lo dici non è pronto; vuoti o normali cambia le ore", () => {
    const scelte = Object.fromEntries([B, C, D].map((cf) => [cf, { settimana: [null, PIENO, PIENO, PIENO, PIENO, PIENO, null] as Settimana, ok: true }]));
    const senza = pianoZucchetti({ prima, nuovo, festiviPrima: FESTIVI, festivi: FESTIVI, scelte });
    expect(senza.daDecidere).toBe(0);
    expect(senza.festivi).toEqual(["2026-12-08", "2026-12-25"]); // il 26 è sabato: nessuno lavorerebbe, non c'è niente da scegliere
    expect(senza.serveSceltaFestivi).toBe(true);
    expect(senza.pronto).toBe(false);
    const vuoti = pianoZucchetti({ prima, nuovo, festiviPrima: FESTIVI, festivi: FESTIVI, scelte, neiFestivi: "VUOTO" });
    expect(vuoti.pronto).toBe(true);
    expect(vuoti.persone[0].giorni["2026-12-08"]).toBeNull();
    expect(vuoti.persone[0].oreMese).toBe(21 * 8);
    expect(pianoZucchetti({ prima, nuovo, festiviPrima: FESTIVI, festivi: FESTIVI, scelte, neiFestivi: "NORMALE" }).persone[0].oreMese).toBe(23 * 8);
  });
  it("una persona da decidere è a posto solo con un «va bene» esplicito e un orario senza errori", () => {
    const sett: Settimana = [null, PIENO, PIENO, PIENO, PIENO, PIENO, null];
    expect(pianoZucchetti({ prima, nuovo, scelte: { [D]: { settimana: sett, ok: false } } }).persone[3].risolta).toBe(false);
    expect(pianoZucchetti({ prima, nuovo, scelte: { [D]: { settimana: sett, ok: true } } }).persone[3].risolta).toBe(true);
    const rotto: Settimana = [null, { e1: 600, u1: null, e2: null, u2: null }, null, null, null, null, null];
    const p = pianoZucchetti({ prima, nuovo, scelte: { [D]: { settimana: rotto, ok: true } } }).persone[3];
    expect(p.risolta).toBe(false);
    expect(p.errori[1]).toBe("manca l'entrata o l'uscita della prima fascia");
  });
  it("chi nel file nuovo ha già degli orari non si tocca; senza il mese prima sono tutti da scrivere", () => {
    const gia = zuc("2026-12", [persona(A, "2026-12", { 1: MATTINA }), vuota(B)]);
    const p = pianoZucchetti({ prima, nuovo: gia });
    expect(p.persone[0].stato).toBe("GIA");
    expect(p.persone[0].risolta).toBe(true);
    expect(p.persone[0].giorni["2026-12-07"]).toEqual(MATTINA);
    const soli = pianoZucchetti({ prima: null, nuovo });
    expect(soli.persone.every((x) => x.stato === "NUOVA")).toBe(true);
    expect(soli.manca[0]).toMatch(/manca lo Zucchetti del mese prima/);
    // il mese prima non è quello subito prima: si dice
    expect(pianoZucchetti({ prima: zuc("2026-10", []), nuovo }).consecutivi).toBe(false);
  });
});

describe("orari scritti a mano", () => {
  it("si leggono come ore e minuti; quello che non si capisce non passa", () => {
    expect(minutiDaTesto("08:30")).toBe(510);
    expect(minutiDaTesto("")).toBeNull();
    expect(minutiDaTesto("25:00")).toBeUndefined();
    expect(minutiDaTesto("otto")).toBeUndefined();
    expect(fasciaScritta(PIENO)).toBe("08:30–12:30 e 13:30–17:30");
    expect(fasciaScritta(null)).toBe("riposo");
  });
  it("gli errori sono detti in parole", () => {
    expect(erroreFascia(null)).toBeNull();
    expect(erroreFascia(PIENO)).toBeNull();
    expect(erroreFascia({ e1: 510, u1: 510, e2: null, u2: null })).toBe("entrata e uscita uguali");
    expect(erroreFascia({ e1: 510, u1: 750, e2: 700, u2: 900 })).toBe("la seconda fascia comincia prima che finisca la prima");
    expect(erroreFascia({ e1: 510, u1: 750, e2: 810, u2: null })).toBe("la seconda fascia è scritta a metà");
    expect(erroreFascia({ e1: 300, u1: 1200, e2: null, u2: null })).toBe("più di 13 ore in un giorno");
    expect(erroreFascia({ e1: 1320, u1: 360, e2: null, u2: null })).toBeNull(); // turno di notte, 8 ore
  });
});

/** Un file fatto come il modello: riga dei giorni, testata, e per ogni persona E1, U1, E2, U2 e TOTALE con la formula. */
async function modello(mese: string, cf: string[], conCelle = true): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), w = wb.addWorksheet("ORARI");
  const date = giorniDi(mese);
  w.addRow([null, null, null, null, null, null, ...date.map((d) => ["DOM", "LUN", "MAR", "MER", "GIO", "VEN", "SAB"][gs(d)])]);
  w.addRow(["AZIENDA", "MATR", "CODICE FISCALE", "COGNOME NOME", "%PT", "VERSO", ...date.map((d) => new Date(`${d}T00:00:00Z`))]);
  for (const c of cf) {
    const prima = w.rowCount + 1;
    for (const v of ["E1", "U1", "E2", "U2"]) { const r = w.addRow([3000, `S${c.slice(3, 6)}`, c, `PROVA ${c.slice(3, 6)}`, 100, v]); if (conCelle) date.forEach((_, i) => { r.getCell(7 + i).numFmt = "h:mm"; }); }
    const col = (i: number) => w.getColumn(7 + i).letter;
    w.addRow([3000, `S${c.slice(3, 6)}`, c, `PROVA ${c.slice(3, 6)}`, 100, "TOTALE", ...date.map((_, i) => ({ formula: `${col(i)}${prima + 3}-${col(i)}${prima + 2}+${col(i)}${prima + 1}-${col(i)}${prima}`, result: 0 }))]);
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

describe("scrittura nel file: solo le celle dell'orario", () => {
  it("il file compilato si rilegge con le ore del piano, la formula del totale resta e il resto del file non cambia", async () => {
    const file = await modello("2026-12", [A, D]);
    const g = await workbookToGrids(file), nuovo = leggiZucchetti(g), mappa = mappaZucchetti(g);
    expect(nuovo.persone.map((p) => Object.keys(p.giorni).length)).toEqual([0, 0]);
    const prima = zuc("2026-11", [persona(A, "2026-11", { ...LUN_VEN, 6: MATTINA })]);
    const piano = pianoZucchetti({ prima, nuovo, festiviPrima: FESTIVI, festivi: FESTIVI, neiFestivi: "VUOTO", scelte: { [D]: { settimana: [null, MATTINA, null, null, null, null, null], ok: true } } });
    expect(piano.pronto).toBe(true);
    const { orari, totali, senzaRiga } = celleDaScrivere(piano, mappa);
    expect(senzaRiga).toEqual([]);
    expect(orari.length).toBe(2 * 4 * 31);
    const esito = await scriviOrariZucchetti(file, mappa.foglio, orari, totali);
    expect(esito.aggiunte).toBe(0);
    const g2 = await workbookToGrids(esito.file), letto = leggiZucchetti(g2);
    const a = letto.persone.find((p) => p.cf === A)!, d = letto.persone.find((p) => p.cf === D)!;
    expect(a.giorni["2026-12-07"]).toEqual({ ...PIENO, ore: 8 }); // lunedì
    expect(a.giorni["2026-12-08"]).toBeUndefined(); // festivo lasciato vuoto
    expect(a.giorni["2026-12-12"]).toEqual({ ...MATTINA, ore: 4 }); // sabato
    expect(a.giorni["2026-12-13"]).toBeUndefined(); // domenica
    expect(Object.keys(d.giorni)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
    const somma = (p: PersonaZucchetti) => Object.values(p.giorni).reduce((s, x) => s + x.ore, 0);
    expect(somma(a) + somma(d)).toBe(piano.persone.reduce((s, p) => s + p.oreMese, 0));
    // la riga TOTALE: la formula è rimasta, e il valore in memoria è quello giusto (8 ore = un terzo di giorno)
    const ws = g2[0], rT = mappa.righe[A].TOTALE!, c = mappa.colonne.find((x) => x.d === "2026-12-07")!.c;
    expect(ws.formulas.has(`${rT}:${c}`)).toBe(true);
    const z1 = await JSZip.loadAsync(file), z2 = await JSZip.loadAsync(esito.file);
    expect(await z2.file("xl/worksheets/sheet1.xml")!.async("string")).toMatch(/<f>G6-G5\+G4-G3<\/f><v>0\.3333333333333333<\/v>/);
    // dello zip cambia solo il foglio (e al più il libro): stili, testi e tutto il resto restano byte per byte
    const nomi = (z: JSZip) => Object.keys(z.files).filter((n) => !z.files[n].dir).sort();
    expect(nomi(z2)).toEqual(nomi(z1));
    for (const n of nomi(z1).filter((x) => !["xl/worksheets/sheet1.xml", "xl/workbook.xml"].includes(x))) expect(await z2.file(n)!.async("string"), n).toBe(await z1.file(n)!.async("string"));
  });
  it("un modello senza le celle vuote già pronte: le celle si aggiungono al loro posto", async () => {
    const file = await modello("2026-12", [A], false);
    const g = await workbookToGrids(file), nuovo = leggiZucchetti(g), mappa = mappaZucchetti(g);
    const piano = pianoZucchetti({ prima: null, nuovo, scelte: { [A]: { settimana: [null, PIENO, null, null, null, null, null], ok: true } } });
    const { orari, totali } = celleDaScrivere(piano, mappa);
    const esito = await scriviOrariZucchetti(file, mappa.foglio, orari, totali);
    expect(esito.aggiunte).toBe(16); // quattro lunedì, quattro celle ciascuno
    expect(Object.keys(leggiZucchetti(await workbookToGrids(esito.file)).persone[0].giorni)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  });
  it("un file che non è fatto come ci si aspetta non si tocca: errore, non un file a metà", async () => {
    const file = await modello("2026-12", [A]);
    await expect(scriviOrariZucchetti(file, "ORARI", [{ r: 999, c: 7, minuti: 480 }])).rejects.toThrow(/mancano le righe 999/);
    await expect(scriviOrariZucchetti(file, "ALTRO", [{ r: 3, c: 7, minuti: 480 }])).resolves.toBeTruthy(); // un foglio solo: vale quello
  });
});

describe("la pagina si ferma davvero", () => {
  const pagina = fs.readFileSync("src/app/(app)/presenze/gls/zucchetti/CompilaZucchettiClient.tsx", "utf8");
  it("il file non si scarica finché il piano non è pronto, e prima di consegnarlo si rilegge", () => {
    expect(pagina).toMatch(/disabled=\{!piano\.pronto \|\| lavoro\}/);
    expect(pagina).toMatch(/if \(!piano \|\| !nuovo \|\| !piano\.pronto\) return;/);
    expect(pagina).toMatch(/if \(attese !== lette\) throw new Error/);
  });
  it("solo chi fa i controlli delle presenze apre la pagina", () => {
    expect(fs.readFileSync("src/app/(app)/presenze/gls/zucchetti/page.tsx", "utf8")).toMatch(/assertCan\(user, "presenze\.run"\)/);
  });
});
