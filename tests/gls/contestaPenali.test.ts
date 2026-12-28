import JSZip from "jszip";
import ExcelJS from "exceljs";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { conBolla, contestazioni, lettera, testoMail } from "@/domain/gls/contestaPenali";
import { nonTornano, pezzi, provaDa, tracciaDi, type Prova, type Sanzione } from "@/domain/gls/penali";
import { righeCoperte } from "@/domain/gls/lettoriTxt";
import { excelPenali, faiPacchetto, testoEstratti, type Estratto } from "@/lib/gls/pacchettoPenali";
import { fraseScelte, rispostaContesta } from "@/app/(app)/costi/gls/mandati/contesta/sintesi";

// numeri, file e società inventati
const FILE = new Map([["m5", "E3_AL_310531.txt"], ["m7", "E3_AL_310731.txt"], ["s1", "ritiri 04.05.31.txt"], ["s2", "consegne 05.05.31.txt"], ["s3", "consegne 06.05.31.txt"]]);
const san = (rigaFile: number, causale: string, totale: number, note: string, quantita = 1, mese = "05"): Sanzione => ({ data: `2031-${mese}-01`, causale, totale, note, quantita, fileId: `m${Number(mese)}`, rigaFile });
const pr = (x: Partial<Prova>): Prova => ({ giorno: "2031-05-04", file: "s1", riga: 855, sped: null, pda: null, zona: "F1", fatto: true, motivo: null, ora: 841, ...x });
const SAN = [
  san(45, "Ritiro non Fatto", -100, "ritiro AA 9000000001"), san(46, "Ritiro non Fatto", -100, "ritiro BB 9000000002"), san(48, "NAP SENZA FIRMA", -25, "ritiro BB 9000000002"),
  san(51, "Ritiro non Fatto", -100, "ritiro CC 9000000003"), san(52, "Ritiro non Fatto", -100, "ritiro CC 9000000003"), san(53, "EXCHANGE NON EFFETTUATO", -100, "sped DD 600000004"),
  san(63, "EXPRESS 12 NON EFFETTUATO", -60, "sped EE 600000005 e FF 600000006", 2, "07"),
];
const RIGHE = new Map<string, Prova[]>([
  ["AA 9000000001", [pr({ sped: "E3000000001" })]], ["BB 9000000002", [pr({ riga: 700 })]], ["CC 9000000003", [pr({ riga: 848, fatto: false, motivo: "senzaMotivo" })]],
  ["DD 600000004", [pr({ file: "s2", giorno: "2031-05-05", riga: 10, pda: 300, zona: null, fatto: false, motivo: "distribuzione" }), pr({ file: "s3", giorno: "2031-05-06", riga: 20, pda: 301, zona: null, fatto: false, motivo: "assente1", ora: 754 })]],
  ["FF 600000006", [pr({ file: "s2", giorno: "2031-05-05", riga: 3068, pda: 339, zona: null, ora: 728 })]],
]);
const tutti = pezzi(SAN, new Map([...RIGHE].map(([k, r]) => [k, tracciaDi(k, /\d{10}$/.test(k) ? "RITIRO" : "CONSEGNA", r.map((x) => ({ ...x, chiave: k })))])));
const xs = contestazioni(nonTornano(tutti), tutti, RIGHE, FILE), di = (n: string) => xs.find((x) => x.numero === n)!;
const OGGI = "2031-08-10"; // luglio è ancora nei 30 giorni, maggio no

describe("contestare una penale di GLS", () => {
  it("ogni penale dice da dove nasce, dove si vede la prova e quanto si chiede", () => {
    expect(xs.map((x) => [x.numero, x.tipo, x.chiedo]).sort()).toEqual([["AA 9000000001", "ritiroFatto", 100], ["BB 9000000002", "ritiroFatto", 100], ["CC 9000000003", "doppia", 100], ["DD 600000004", "resoMaiConsegnato", 100], ["FF 600000006", "express12", 15]]);
    const a = di("AA 9000000001");
    expect(a.origine).toMatchObject({ file: "E3_AL_310531.txt", riga: 45, nota: "ritiro AA 9000000001" });
    expect(a.prove).toMatchObject([{ nome: "ritiri 04.05.31.txt", riga: 855, zona: "F1", cosa: "fatto (esito S) alle 14:01, spedizione E3000000001" }]);
expect(a.testo).toBe("Mandato di maggio 2031 (file E3_AL_310531.txt, riga 45): «Ritiro non Fatto», 100,00 €, nota «ritiro AA 9000000001».\nNella vostra «Stampa Ritiri del Giorno» del 04/05/2031 (riga 855, zona F1) lo stesso ritiro risulta fatto: esito S alle 14:01. Accanto al ritiro la vostra stampa porta la spedizione E3000000001: vi chiediamo di controllarne le letture in sede. La penale è per un ritiro non gestito: questo è stato gestito.\nChiediamo lo storno di 100,00 €.");
    expect(new Set(xs.map((x) => x.id)).size).toBe(xs.length);
  });
  it("la forza della prova si dice a noi, mai a GLS; e a GLS non si dice più di quello che si vede", () => {
    expect(di("AA 9000000001")).toMatchObject({ forza: "forte", manca: [] });
    const b = di("BB 9000000002"); expect(b.manca.map((m) => m.id)).toEqual(["nap", "bolla"]); expect(b.testo).toContain("Le due penali si escludono: se manca solo una firma, il ritiro è stato gestito.");
    const c = di("CC 9000000003"); expect(c).toMatchObject({ forza: "forte", alleghiProve: false, origine: { riga: 52, altraRiga: 51 } }); expect(c.testo).toContain("Le righe 51 e 52 dello stesso mandato hanno la stessa causale e lo stesso numero, con lo stesso importo."); expect(c.testo).not.toMatch(/non fatto \(|art\. 9/);
    const d = di("DD 600000004"); expect(d.testo).toContain("Nelle stampe che abbiamo la spedizione non risulta consegnata"); expect(d.testo).toContain("Se non è stata consegnata, chiediamo lo storno"); expect(d.testo).not.toMatch(/mai consegnata|problemi in distribuzione/);
    const f = di("FF 600000006").testo; expect(f).toContain("(2 × 30,00 € sulla stessa riga: qui parliamo solo della spedizione FF 600000006)"); expect(f).toContain("alle 12:08, 8 minuti dopo le 12"); expect(f).toContain("Il giusto è 15,00 €.");
    const fuori = testoMail(lettera(xs, OGGI, "PROVA SRL"), "PROVA SRL");
    for (const x of xs) for (const m of x.manca) expect(fuori).not.toContain(m.testo);
    expect(fuori).not.toMatch(/autista|per sbaglio|\[/);
  });
  it("trovata la bolla: il testo lo dice e il riquadro si chiude, quello del NAP no", () => {
    const b = conBolla(di("BB 9000000002")); expect(b.manca.map((m) => m.id)).toEqual(["nap"]); expect(b.testo).toContain("Alleghiamo la conferma scritta del ritiro.\nChiediamo lo storno");
    expect(conBolla(di("AA 9000000001"))).toBe(di("AA 9000000001"));
  });
  it("il reso: se il giorno dopo l'ultimo tentativo è sabato lo dice", () => {
    const g = (giorno: string) => { const r = [pr({ file: "s2", giorno, pda: 300, zona: null, fatto: false, motivo: "assente1" })], k = "DD 600000004", t = pezzi([SAN[5]], new Map([[k, tracciaDi(k, "CONSEGNA", r.map((x) => ({ ...x, chiave: k })))]])); return contestazioni(nonTornano(t), t, new Map([[k, r]]), FILE)[0].manca[0].testo; };
    expect(g("2031-05-09")).toContain("Il giorno dopo era sabato"); expect(g("2031-05-06")).not.toContain("sabato");
  });
  it("quello che non regge non si propone", () => {
    const fai = (s: Sanzione[], k: string, r: Prova[]) => { const t = pezzi(s, new Map([[k, { ...tracciaDi(k, /\d{10}$/.test(k) ? "RITIRO" : "CONSEGNA", r.map((x) => ({ ...x, chiave: k })))!, righe: r }]])); return contestazioni(nonTornano(t), t, new Map([[k, r]]), FILE); };
    const d = "DD 600000004", no = pr({ giorno: "2031-05-05", fatto: false, motivo: "assente1", zona: null }), si = pr({ giorno: "2031-05-06", zona: null });
    expect(fai([SAN[5]], d, [no])).toHaveLength(1); expect(fai([SAN[5]], d, [no, si, { ...no, giorno: "2031-05-07" }])).toHaveLength(0); expect(fai([SAN[5]], d, [si, { ...no, giorno: "2031-05-07" }])).toHaveLength(0); // consegnata almeno una volta
    expect(fai([SAN[6]], "FF 600000006", [pr({ point: true, ora: 723 })])).toHaveLength(0); // GLS Point: nessuno ha firmato
    expect(fai([SAN[0]], "AA 9000000001", [pr({ giorno: "2030-12-04" })])).toHaveLength(0); // stampa fuori dai mesi del mandato: è un altro ritiro
    expect(fai([SAN[0], { ...SAN[0], data: "2031-06-01", fileId: "m6", totale: 100 }], "AA 9000000001", [pr({})])).toHaveLength(0); // GLS l'ha già restituita
    expect(fai([SAN[1], SAN[2], { ...SAN[2], data: "2031-06-01", fileId: "m6", totale: 25 }], "BB 9000000002", [pr({})]).map((x) => [x.chiedo, x.manca.map((m) => m.id)])).toEqual([[100, ["bolla"]]]); // restituito solo il NAP
    const n = fai([SAN[1], { ...SAN[2], causale: "NAP NON PUBBLICATO" }], "BB 9000000002", [pr({})])[0]; expect(n.testo).not.toContain("si escludono"); expect(n.manca.map((m) => m.id)).toContain("nap");
    const due = fai([SAN[3], { ...SAN[4], totale: -50 }], "CC 9000000003", [pr({ fatto: false, motivo: "senzaMotivo" })])[0]; expect(due.testo).not.toContain("stesso importo"); expect(due.manca.map((m) => m.id)).toEqual(["importo"]);
  });
  it("la lettera divide chi è nei 30 giorni da chi non lo è, e la somma torna", () => {
    const l = lettera(xs, OGGI, "PROVA SRL"), t = l.paragrafi.join("\n");
    expect(l.oggetto).toBe("Contestazione penali GLS E3 (art. 16), mandato di luglio 2031, e richiesta di verifica penali, mandato di maggio 2031");
    expect(t).toContain("PROVA SRL contesta l'importo di questa penale, ai sensi dell'art. 16"); expect(t).not.toContain("art. 9"); expect(t).toContain("verificare anche queste 4 penali, di mandati precedenti");
    expect(t).toContain("In tutto sono 415,00 €: 15,00 € contestati e 400,00 € da verificare"); expect(t.indexOf("1. Mandato di luglio")).toBeGreaterThan(0);
    const v = lettera(xs.filter((x) => x.entro < OGGI), OGGI, "PROVA SRL"); expect(v.oggetto).toBe("GLS E3, richiesta di verifica penali, mandato di maggio 2031"); expect(v.paragrafi.join()).not.toContain("art. 16"); expect(v.paragrafi[1]).toContain("queste 4 penali, del mandato di maggio 2031");
    expect(lettera([di("AA 9000000001")], "2031-06-02", "PROVA SRL").paragrafi[1]).toContain("art. 9"); expect(lettera([di("AA 9000000001"), di("DD 600000004")], "2031-06-02", "PROVA SRL").paragrafi[1]).not.toContain("art. 9");
  });
  it("in testa: quanto, entro quando, e quelle passate; una prova non cercata non è «niente»", () => {
    expect(rispostaContesta(xs, OGGI)).toEqual({ grande: "Contesta 15,00 € entro il 30/08/2031", frase: "Una penale è ancora nei 30 giorni. Per altre 4 (400,00 €) i 30 giorni sono passati: lì puoi solo chiedere una verifica." });
    expect(rispostaContesta(xs.filter((x) => x.entro < OGGI), OGGI).grande).toBe("Puoi solo chiedere una verifica"); expect(rispostaContesta(xs.filter((x) => x.entro < OGGI), OGGI, 3).grande).toBe("Non lo so ancora"); expect(rispostaContesta([], OGGI).grande).toBe("Niente da contestare"); expect(rispostaContesta([], OGGI, 2).grande).toBe("Non lo so ancora");
    expect(fraseScelte(xs.filter((x) => x.forza === "forte"), xs, OGGI)).toBe("3 penali scelte, 215,00 €: 1 da contestare e 2 da far verificare. 2 sono fuori perché manca ancora qualcosa: leggi il riquadro giallo.");
    expect(fraseScelte(xs, xs, OGGI)).toContain("a 2 di queste manca ancora qualcosa"); expect(fraseScelte([], xs, OGGI)).toContain("Scegli almeno una");
  });
  it("le righe dei file escono senza i dati delle persone", () => {
    const R = "-------------- ----------------- ----------------- ------------- ------------------ ---- ------- - --- --------------- -------- -------- ----------- ---------------- ---";
    const cella = (v: string[]) => R.split(" ").map((t, i) => (v[i] ?? "").padEnd(t.length)).join(" ");
    const r = `titolo\n${R}\n${cella(["AA9000000001E3", "BOTTEGA FINTA", "VIA INVENTATA 1", "CASTELFINTO", "TIZIO FINTO", "F1", "", "S", "00", "CAIO", "04/05/31", "1401", "BOLLA77", "E3000000001", "1"])}`;
    const [x] = righeCoperte(new TextEncoder().encode(r), "RITIRI_ORARIO", [3]);
    expect(x.riga).toBe(3); expect(x.testo).toMatch(/^AA9000000001E3 .* F1 .* S 00 .* 04\/05\/31 1401 .*E3000000001/); expect(x.testo).not.toMatch(/BOTTEGA|VIA|INVENT|CASTEL|TIZIO|CAIO|BOLLA/);
    // una riga spostata (accenti risalvati): resta solo il numero, niente cade in una colonna in chiaro
    const storta = righeCoperte(new TextEncoder().encode(r.replace("BOTTEGA FINTA", "BOTTEGA FINTÀÀÀ")), "RITIRI_ORARIO", [3])[0].testo; expect(storta).toMatch(/^AA9000000001E3 [* ]+$/);
    const c = (s: string, esito: string) => `${"EE  600000005 12345678901 ".padEnd(26)}${"ROSSI FINTO".padEnd(21)}${"CASTELFINTO".padEnd(21)}${"100,00".padEnd(12)}${s} ${"".padEnd(7)}${"".padEnd(5)}${esito.padEnd(35)}12:08`;
    const b = new TextEncoder().encode([c("S", "BIANCHI FINTO"), c("N", "ASSENTE AL PRIMO PASSAGGIO"), c("N", "TESTO CON UN NOME")].join("\n")), y = righeCoperte(b, "CONSEGNE", [1, 2, 3, 9]).map((z) => z.testo);
    expect(y).toHaveLength(3); expect(y[0]).toMatch(/^EE  600000005 .*S.*12:08$/); expect(y.join()).not.toMatch(/ROSSI|BIANCHI|FINTO|100,00|NOME/); expect(y[1]).toContain("ASSENTE AL PRIMO PASSAGGIO");
  });
  it("il pacchetto: lettera, Excel con i totali, estratti, mail; niente di riservato a noi", async () => {
    const es: Estratto[] = xs.map((x) => ({ id: x.id, mandato: { file: x.origine.file, righe: [{ riga: x.origine.riga!, testo: `riga ${x.numero}` }] }, stampe: x.prove.map((p) => ({ file: p.nome, stampa: p.stampa, giorno: p.giorno, pda: p.pda, righe: [{ riga: p.riga, testo: "AA9 ***** S" }] })) }));
    const excel = await excelPenali(xs, OGGI), z = await JSZip.loadAsync(await faiPacchetto(xs, lettera(xs, OGGI, "PROVA & FIGLI SRL"), "PROVA & FIGLI SRL", OGGI, excel, es));
    expect(Object.keys(z.files)).toEqual(["1 Lettera.docx", "2 Penali e prove.xlsx", "3 Righe dai file GLS.txt"]);
    const doc = await (await JSZip.loadAsync(await z.file("1 Lettera.docx")!.async("uint8array"))).file("word/document.xml")!.async("string");
    expect(doc).toContain("PROVA &amp; FIGLI SRL"); expect(doc).toContain("Firma ___");
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(excel as never);
    const f = wb.getWorksheet("Penali")!; expect(f.rowCount).toBe(xs.length + 2); expect(f.getRow(f.rowCount).getCell(10).value).toMatchObject({ formula: "SUM(J2:J6)", result: 415 }); expect(wb.getWorksheet("Prove")!.rowCount).toBe(1 + xs.reduce((a, x) => a + (x.alleghiProve ? x.prove.length : 0), 0));
    const tutto = [testoEstratti(xs, es), doc, JSON.stringify(f.getSheetValues())].join("\n");
    for (const x of xs) for (const m of x.manca) expect(tutto).not.toContain(m.testo);
    expect(tutto).not.toContain("riga 848"); expect(testoEstratti([di("CC 9000000003")], es, true)).toContain("riga 848"); // la stampa del doppione resta tra noi
  });
  it("la prova salvata tiene file e riga, in ordine di giorno, senza ripetere il numero", () => {
    expect(provaDa([{ ...pr({ giorno: "2031-05-06" }), chiave: "X" }, { ...pr({}), chiave: "X" }]).map((r) => [r.giorno, "chiave" in r])).toEqual([["2031-05-04", false], ["2031-05-06", false]]);
  });
  it("pagina e pacchetto sono del titolare e di chi segue le penali", () => {
    for (const p of ["src/app/(app)/costi/gls/mandati/contesta/page.tsx", "src/app/api/gls/penali/route.ts"]) expect(readFileSync(p, "utf8")).toContain("await requirePenaliGls()");
  });
});
