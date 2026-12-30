import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { classificaTesto, consegnePerPda, controlliConsegne, controlliRitiriOrario, controlliRitiriPannello, decodificaGls, leggiConsegne, leggiRitiriOrario, leggiRitiriPannello, orariEsiti, ritiriPerZona } from "@/domain/gls/lettoriTxt";
import { classificaXlsx, controlliForecast, controlliLog, controlliReport, dataCella, interoCella, leggiForecastGls, leggiLogGiornaliero, leggiReportGiornaliero, leggiStatoParco, oraCella, reportCompilato, FOGLIO_DI, type Cella } from "@/domain/gls/lettoriXlsx";
import { CASELLE, caselleDeiGiorni, dataDelNome, fraseManca, fraseNomeDiverso, giorniAttesi, nomeAtteso, periodoScritto } from "@/domain/gls/fileGls";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";

// Controllo giornaliero GLS (docs/gls/SPECIFICA.md). Qui tutto è inventato: palmari, date del 2031, nessun nome vero.
// In fondo, le stesse prove sui file veri del pacchetto, che stanno fuori dal repo (docs/gls/esempi) e si saltano se mancano.

const enc = new TextEncoder();
/** Una riga a colonne fisse scritta in BYTE: `campi` = posizione in byte → testo (ASCII) o byte già pronti. */
function riga(lunga: number, campi: [number, string | number[]][]): number[] {
  const b = new Array<number>(lunga).fill(0x20);
  for (const [p, v] of campi) { const x = typeof v === "string" ? [...enc.encode(v)] : v; x.forEach((c, i) => { b[p + i] = c; }); }
  return b;
}
const testo = (s: string) => [...enc.encode(s)];
const file = (righe: number[][]) => new Uint8Array(righe.flatMap((r) => [...r, 0x0d, 0x0a]));

const C_TRATTINI = "--- --------- ----------- -------------------- -------------------- ----------- - ------ ---- ----------------------------------------";
/** Una spedizione: `dest` sono i byte del destinatario (per provare la lettera accentata in UTF-8 e in cp1252). */
const sped = (num: string, dest: number[], firmato: string, esito: string, ora: string) => riga(134, [[0, "E3"], [4, num.padStart(9)], [26, dest], [80, firmato], [94, esito], [129, ora]]);
function consegne(dest: number[]) {
  return file([
    testo("  Stampa PDX Autista"),
    testo("  Data: 05/03/31  Pag. 1"),
    testo("  Autista:   201  201,Prova                  Consegne del: 04/03/31"),
    testo("Sig  N. Sped.  Lettura"),
    testo(C_TRATTINI),
    sped("100001", dest, "S", "Consegnata", "09:10"),
    sped("100002", testo("Rossi"), "N", "ASSENTE AL PRIMO PASSAGGIO", "09:40"),
    testo("mv: cannot stat '/usr/dcom/X': No such file or directory"),
    sped("100003", testo("Bianchi"), " ", "Lasciata al GLS Point", "10:05"),
    sped("100004", testo("Verdi"), "S", "Consegnata", ":"),
    testo("  Totale PDX..................:      4"),
    testo("  Totale Sped. in Consegna....:      4"),
    testo("  Totale Consegnate...........:      2"),
    testo("  Totale da Incassare:        12,50"),
    testo("  Autista:   305  305,Prova                  Consegne del: 04/03/31"),
    testo(C_TRATTINI),
    sped("200001", testo("Neri"), "S", "Consegnata", "11:00"),
    testo("  Totale Sped. in Consegna....:      1"),
    testo("  Totale Consegnate...........:      1"),
  ]);
}

describe("stampa delle consegne", () => {
  it("le colonne si tagliano sui byte: una lettera accentata in UTF-8 non sposta l'ora", () => {
    const utf8 = consegne(testo("Società Coop")), cp = consegne([...testo("Societ"), 0xe0, ...testo(" Coop")]);
    expect(decodificaGls(utf8).codifica).toBe("utf-8"); expect(decodificaGls(cp).codifica).toBe("cp1252");
    for (const b of [utf8, cp]) {
      const o = leggiConsegne(b);
      expect(classificaTesto(decodificaGls(b).testo)).toBe("CONSEGNE");
      expect(o.data).toBe("2031-03-04"); expect(o.stampato_il).toBe("2031-03-05"); // il giorno è quello delle consegne, non quello della stampa
      expect(o.righe.map((r) => [r.pda, r.ora, r.consegnata])).toEqual([[201, 550, true], [201, 580, false], [201, 605, true], [201, null, true], [305, 660, true]]);
      expect(o.anomalie).toEqual({ ore_non_valide: 1, righe_di_sistema: 1 });
      expect(controlliConsegne(o).ok).toBe(true);
    }
  });
  it("il GLS Point vale consegnato; si salva per palmare, senza destinatari", () => {
    const o = leggiConsegne(consegne(testo("Uno")));
    const per = consegnePerPda(o);
    expect(per).toEqual([
      { data: "2031-03-04", pda: 201, esiti: 4, consegnate: 3, conOra: 3, prima: 550, meta: 580, fine95: 605, fasce: { "540": 1, "570": 1, "600": 1 }, point: 1, motivi: { assente1: 1 } },
      { data: "2031-03-04", pda: 305, esiti: 1, consegnate: 1, conOra: 1, prima: 660, meta: 660, fine95: 660, fasce: { "660": 1 }, point: 0, motivi: {} },
    ]);
    expect(JSON.stringify(per) + JSON.stringify(o.righe)).not.toMatch(/Rossi|Bianchi|Verdi|Neri/);
  });
  it("se le righe non sono quante il file dice nei suoi totali, il controllo non passa", () => {
    const b = consegne(testo("Uno")), t = new TextDecoder().decode(b).replace("Totale Sped. in Consegna....:      4", "Totale Sped. in Consegna....:      5");
    const c = controlliConsegne(leggiConsegne(enc.encode(t)));
    expect(c.ok).toBe(false); expect(c.falliti[0]).toContain("201");
  });
  it("colonne diverse da quelle attese: si ferma, non legge la colonna sbagliata", () => {
    const t = new TextDecoder().decode(consegne(testo("Uno"))).replace(C_TRATTINI, C_TRATTINI.replace("--- ---------", "---- --------"));
    expect(() => leggiConsegne(enc.encode(t))).toThrow(/colonne/);
  });
  it("la fine delle consegne è il 95% degli esiti, non l'ultimo", () => {
    const ore = Array.from({ length: 40 }, (_, i) => 600 + i * 5).concat([1140]); // 40 esiti in giro e uno chiuso in sede alle 19
    expect(orariEsiti(ore)).toEqual({ prima: 600, meta: 700, fine95: 790 });
    expect(orariEsiti([])).toEqual({ prima: null, meta: null, fine95: null });
  });
});

const R_TRATTINI = "-------------- ----------------- ----------------- ------------- ------------------ ---- ------- - --- --------------- -------- -------- ----------- ---------------- ---";
const R_POS = [...R_TRATTINI.matchAll(/-+/g)].map((m) => m.index!);
const ritiro = (num: string, zona: string, sn: string, data: string, ora: string, sp = "") => riga(R_TRATTINI.length, [[R_POS[0], num], [R_POS[1], "Cliente Prova"], [R_POS[3], zona === "Z10" ? "BOLOGNA" : "ROMA"], [R_POS[5], zona], [R_POS[7], sn], [R_POS[8], sn === "N" ? "08" : "00"], [R_POS[10], data], [R_POS[11], ora], [R_POS[13], sp]]);
const ritiriOrario = (totale: string) => file([
  testo("  Stampa Ritiri del Giorno"),
  testo("  Dal: 04/03/31  Al: 04/03/31"),
  testo("N.Ritiro       Rag. Sociale      Indirizzo"),
  testo(R_TRATTINI),
  ritiro("E3310304000001", "z10", "S", "04/03/31", "1015", "E3 500001"),
  riga(R_TRATTINI.length, [[R_POS[13], "E3 500002"]]), // un'altra spedizione dello stesso ritiro
  testo("** Impossibile visualizzare il valore -107535628 usando zzzzzzzzz. (74)"),
  ritiro("E3310304000001", "z10", "S", "04/03/31", "1015"), // la stampa ripete la riga dopo il messaggio di sistema
  ritiro("E3310304000002", "Z10", "N", "04/03/31", "..90"),
  ritiro("E3310304000003", "Z22", "S", "05/03/31", "0900"), // chiuso il giorno dopo: l'ora non è di questa giornata
  testo(`     ${totale}   Ritiri Totali`),
]);

describe("stampe dei ritiri", () => {
  it("ritiri con l'orario: riga ripetuta, riga di sistema, ora illeggibile; si salva per zona", () => {
    const o = leggiRitiriOrario(ritiriOrario("3"));
    expect([o.data, o.righe.length, o.totale_dichiarato]).toEqual(["2031-03-04", 3, 3]);
    expect(o.anomalie).toEqual({ ore_non_valide: 1, righe_di_sistema: 1, righe_ripetute: 1 });
    expect(controlliRitiriOrario(o).ok).toBe(true);
    expect(ritiriPerZona(o)).toEqual([{ data: "2031-03-04", zona: "Z10", ritiri: 2, fatti: 1, ore: [615], motivi: { senzaMotivo: 1 }, localita: { Bologna: 1 } }, { data: "2031-03-04", zona: "Z22", ritiri: 1, fatti: 1, ore: [], motivi: {}, localita: {} }]);
    expect(controlliRitiriOrario(leggiRitiriOrario(ritiriOrario("4"))).ok).toBe(false); // il file dice 4 ritiri, ne ho letti 3
  });
  it("la stampa di un solo autista o di una sola zona si riconosce e non si legge", () => {
    expect(classificaTesto("  Stampa Ritiri del Giorno   Dal: 04/03/31\nN.Ritiro       Rag. Sociale      Indirizzo")).toBe("RITIRI_ORARIO");
    expect(classificaTesto("  Stampa Ritiri del Giorno   Autista: 201\nRitiro   Cliente")).toBe("RITIRI_ALTRA_STAMPA");
    expect(classificaTesto("un testo qualsiasi")).toBeNull();
    expect(classificaTesto("   MANDATO DI PAGAMENTO PREVENTIVO **")).toBe("MANDATO");
  });
  it("pannello: «???» resta mancante (non zero), la zona senza autista ha il palmare vuoto", () => {
    const P = "---- ---------- ---- --- --- --- --- --- ---- --- --- ------- ------- --------", pos = [...P.matchAll(/-+/g)].map((m) => m.index!);
    const r = (pda: string, zona: string, rit: string, eff: string, non: string) => riga(P.length, [[pos[0], pda.padStart(4)], [pos[1], "Prova"], [pos[2], zona], [pos[3], rit.padStart(3)], [pos[6], eff.padStart(3)], [pos[7], non.padStart(3)], [pos[11], "   12,5"]]);
    const o = leggiRitiriPannello(file([testo(" Stampa Pannello di Gestione"), testo("  Data: 04/03/31  Da PDA:    0 A PDA: 9999"), testo("PDA Autista    Zona Rit"), testo(P), r("201", "z10", "5", "4", "1"), r("", "Z99", "2", "", ""), r("305", "Z22", "???", "3", "")]));
    expect(o.data).toBe("2031-03-04");
    expect(o.righe).toEqual([{ pda: 201, zona: "Z10", rit: 5, eff: 4, non: 1 }, { pda: null, zona: "Z99", rit: 2, eff: 0, non: 0 }, { pda: 305, zona: "Z22", rit: null, eff: 3, non: 0 }]);
    expect(o.anomalie.valori_illeggibili).toBe(1);
    expect(controlliRitiriPannello(o).ok).toBe(true);
  });
});

describe("file Excel", () => {
  const g = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 864e5) + 25569; // il numero seriale di Excel
  it("celle: una data è il seriale, vuoto è mancante e non zero, l'ora è la frazione del giorno", () => {
    expect(dataCella(g("2031-03-04"))).toBe("2031-03-04"); expect(dataCella(79)).toBeNull(); expect(dataCella("04/03/2031")).toBeNull();
    expect([interoCella(null), interoCella(""), interoCella(0), interoCella("1.250"), interoCella(12.6)]).toEqual([null, null, 0, 1250, 13]);
    expect([oraCella(0.375), oraCella("9:05"), oraCella("09.40"), oraCella(null), oraCella("boh")]).toEqual([540, 545, 580, null, null]);
  });
  it("si riconoscono dai fogli e dalle intestazioni, mai dal nome", () => {
    expect(classificaXlsx(["Q8", "LOG_GIORNALIERO"], [])).toBe("LOG_GIORNALIERO");
    expect(classificaXlsx(["Stato parco"], [])).toBe("STATO_PARCO");
    expect(classificaXlsx(["Foglio1"], [[null, null, "AUTISTI", null, "MEZZI USCITI"], ["DATA", "GIRI", "Autisti  indeterminati"]])).toBe("REPORT_GIORNALIERO");
    expect(classificaXlsx(["Foglio1"], [[null, "Previsione Volumi per data prevista consegna"]])).toBe("FORECAST_GLS");
    expect(classificaXlsx(["Foglio1"], [["Cliente", "Importo"]])).toBeNull();
    expect(FOGLIO_DI.REPORT_GIORNALIERO).toBe("Foglio1");
  });
  it("log: una riga per giorno, palmare e giro, senza il nome dell'autista", () => {
    const h: Cella[] = ["DATA", "COD", "DRIVER", "TARGA", "COD.ZONA", "GIRO", "ENTRATA 1", "USCITA 1", "ENTRATA 2", "USCITA 2", "DURATA GIRO", "TEMPO IN GIRO", "TEMPO CARICO", "KM"];
    const m: Cella[][] = [[0.5], ["legenda"], h,
      [g("2031-03-04"), 201, "Autista Inventato", "aa 111 bb", "z10", null, 0.375, 0.4, 0.7, 0.72, null, null, null, 15000],
      [g("2031-03-04"), 201, "Autista Inventato", "AA111BB", null, 2, "15:25", null, null, "18:55", null, null, null, null],
      [g("2031-03-04"), "TKS", "Altro Inventato", "CC222DD", null, 1, null, null, null, null, null, null, null, null],
      [g("2031-03-05"), 305, "Terzo Inventato", null, "Z22", 1, 0.38, 0.41, 0.69, 0.71, null, null, null, 800],
      [null, 999]];
    const o = leggiLogGiornaliero(m);
    expect(o.righe).toEqual([
      { data: "2031-03-04", pda: 201, giro: 1, targa: "AA111BB", zona: "Z10", e1: 540, u1: 576, e2: 1008, u2: 1037, km: 15000 },
      { data: "2031-03-04", pda: 201, giro: 2, targa: "AA111BB", zona: null, e1: 925, u1: null, e2: null, u2: 1135, km: null },
      { data: "2031-03-05", pda: 305, giro: 1, targa: null, zona: "Z22", e1: 547, u1: 590, e2: 994, u2: 1022, km: 800 },
    ]);
    expect(o.anomalie).toEqual({ senza_targa: 1, orari_non_validi: 0, cod_non_numerico: 1 });
    expect(JSON.stringify(o)).not.toContain("Inventato");
    expect(controlliLog(o).ok).toBe(true);
    expect(() => leggiLogGiornaliero([["DATA", "COD", "TARGA"]])).toThrow(/colonne/);
  });
  it("report: una riga per giorno; vuoto resta null; le righe future con i soli totali a zero non sono «compilate»", () => {
    const h: Cella[] = ["DATA", "GIRI", "AUTISTI INDETERMINATI", "AUTISTI DETERMINATI", "MALATTIE", "FERIE", "PERMESSI", "ALTRO", "TOT AUTISTI", "VAN L2H2", "CASSONATI", "SPONDA", "MOTRICI", "TOT MEZZI", "VAN L2H2", "CASSONATI", "SPONDA", "MOTRICI", "TOT MERCE USCITA", 9002, "MANCANZE", "NOTE", "USCITA", "RIENTRI"];
    const m: Cella[][] = [[null, null, "AUTISTI"], h,
      [g("2031-03-04"), 20, 15, 2, 1, 1, 0, 1, 20, 12, 5, 2, 1, 20, 900, 300, 40, 10, 1250, 3, null, "nota di prova", 1250, 90],
      [g("2031-03-05"), null, null, null, null, null, null, null, 0, null, null, null, null, 0, null, null, null, null, 0, null, null, null, null, null],
      [g("2031-03-06"), null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null]];
    const o = leggiReportGiornaliero(m);
    expect(o.righe.map((r) => r.data)).toEqual(["2031-03-04", "2031-03-05"]);
    expect([o.righe[0].backlog_9002, o.righe[0].malattie, o.righe[0].tot_autisti, o.righe[0].note, o.righe[1].malattie]).toEqual([3, 1, 20, "nota di prova", null]);
    expect(o.righe.map(reportCompilato)).toEqual([true, false]);
    expect(controlliReport(o)).toEqual({ ok: true, falliti: [], note: [] });
    const sbagliato = structuredClone(m); sbagliato[1][4] = "MALATI";
    expect(() => leggiReportGiornaliero(sbagliato)).toThrow(/MALATTIE/);
  });
  it("forecast: il file nuovo, senza titolo e con «SEDE PUNTO DEST»", () => {
    const m: Cella[][] = [[], ["TOTALE GRUPPO", null, null, "SPEDIZIONI", 900, 950], ["TOTALE GRUPPO", null, null, "TOTALE WEEK", 1850], [], ["", "", "", "", "lunedì", "martedì"],
      ["SEDE PUNTO DEST", "NOME SEDE PUNTO", "FRANCHISEE/ REGION", "DATA PREVISTA CONSEGNA", g("2027-01-04"), g("2027-01-05")],
      ["E301", "PUNTO", "X", "SPEDIZIONI", 90, 91], ["E3", "BOLOGNA", "X", "SPEDIZIONI", 100.4, 0]];
    expect(classificaXlsx(["51_10"], m)).toBe("FORECAST_GLS");
    expect(leggiForecastGls(m).righe).toEqual([{ data: "2027-01-04", fcast: 100 }, { data: "2027-01-05", fcast: 0 }]);
  });
  it("forecast: la riga della sede E3, una colonna per giorno", () => {
    const m: Cella[][] = [[null, null, null, null, "Previsione Volumi per data prevista consegna"], ["TOTALE GRUPPO", null, null, "x", 400000.2, 500000.7],
      ["SEDE PUNTO", "NOME SEDE PUNTO", "REGION", null, g("2031-03-04"), g("2031-03-05")], ["AB", "ALTRA", "x", "TOTALE SPEDIZIONI", 2000.4, 2100.6], ["E3", "BOLOGNA", "x", "TOTALE SPEDIZIONI", 4188.4, 5115.6]];
    const o = leggiForecastGls(m);
    expect(o.righe).toEqual([{ data: "2031-03-04", fcast: 4188 }, { data: "2031-03-05", fcast: 5116 }]);
    expect(controlliForecast(o).ok).toBe(true);
    expect(() => leggiForecastGls(m, "ZZ")).toThrow(/sede ZZ/);
  });
  it("stato parco: si leggono solo targa e tipo", () => {
    const m: Cella[][] = [["Stato parco"], ["N.RO", "COMPAGNIA", "VEICOLO", "TARGA", "PARK", "PIN"], [1, "X", "DAILY", "aa 111 bb", "furgone", "1234"], [2, "X", "TRANSIT", "CC222DD", "Boh", "5678"]];
    const o = leggiStatoParco(m);
    expect(o.righe).toEqual([{ targa: "AA111BB", tipo: "FURGONE" }, { targa: "CC222DD", tipo: null }]);
    expect(JSON.stringify(o)).not.toMatch(/1234|5678/);
  });
});

describe("pagina File GLS: nomi attesi e cosa manca", () => {
  it("il nome che il file di solito ha, già con la data giusta", () => {
    expect(nomeAtteso("CONSEGNE", "2031-03-04")).toBe("consegne 04.03.31.txt");
    expect(nomeAtteso("RITIRI_ORARIO", "2031-03-04")).toBe("ritiri orario 04.03.31.txt");
    expect(nomeAtteso("RITIRI_PANNELLO", "2031-03-04")).toBe("ritiri pannello 04.03.31.txt");
    expect(nomeAtteso("MANDATO", "2031-03-04")).toBe("E3_A_040331.txt");
    expect(fraseManca("CONSEGNE", "2031-03-04")).toEqual({ nome: "consegne 04.03.31.txt", cosa: "è la stampa «Stampa PDX Autista» del 04/03/2031" });
  });
  it("la data del nome non comanda: se è diversa da quella dentro, lo si dice e vale il contenuto", () => {
    expect(dataDelNome("consegne 06.03.31.txt")).toBe("2031-03-06");
    expect(dataDelNome("E3_AL_300431.txt")).toBe("2031-04-30");
    expect(dataDelNome("consegne.txt")).toBeNull(); expect(dataDelNome("consegne 31.02.31.txt")).toBeNull();
    expect(fraseNomeDiverso("consegne 06.03.31.txt", "2031-03-05")).toBe("Il nome dice 06/03, dentro c'è il 05/03: caricato come 05/03.");
    expect(fraseNomeDiverso("consegne 05.03.31.txt", "2031-03-05")).toBeNull(); expect(fraseNomeDiverso("consegne.txt", "2031-03-05")).toBeNull();
    expect(periodoScritto("2031-03-04", "2031-03-04")).toBe("del 04/03/2031"); expect(periodoScritto("2031-03-04", "2031-03-20")).toBe("dal 04/03/2031 al 20/03/2031");
  });
  it("giorni attesi: da lunedì a venerdì fino a ieri, senza festivi; il sabato solo se ha almeno un file", () => {
    // marzo 2031: l'1 è sabato, il 3 lunedì. Oggi è martedì 11.
    const g = giorniAttesi("2031-03", "2031-03-11", new Set(["2031-03-08"]), new Set(["2031-03-05"]));
    expect(g).toEqual(["2031-03-03", "2031-03-04", "2031-03-06", "2031-03-07", "2031-03-08", "2031-03-10"]);
    const presenti = Object.fromEntries(CASELLE.map((c) => [c, new Set<string>(c === "LOG_GIORNALIERO" ? [] : ["2031-03-03"])])) as Record<(typeof CASELLE)[number], Set<string>>;
    const c = caselleDeiGiorni(g.slice(0, 2), presenti);
    expect(c[0].manca).toEqual(["LOG_GIORNALIERO"]); expect(c[1].manca).toEqual([...CASELLE]);
  });
});

describe("porte: chi carica e chi scarica", () => {
  const leggi = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
  it("ogni azione di caricamento chiede chi è; conferma e originali sono del solo titolare", () => {
    const a = leggi("src/app/(app)/gls/file/actions.ts");
    for (const f of ["fileGiaCaricati", "caricaParteGls", "fineCaricamentoGls"]) expect(a.slice(a.indexOf(`function ${f}`)).slice(0, 400)).toContain("requireFileGls()");
    expect(a.slice(a.indexOf("function confermaFile")).slice(0, 300)).toContain("requireSuperAdmin()");
    expect(leggi("src/app/api/gls/file/[id]/route.ts")).toContain("requireSuperAdmin()");
    expect(leggi("src/app/(app)/gls/file/page.tsx")).toContain("requireFileGls()");
  });
  it("il sito decide dal contenuto: il tipo detto dal browser non arriva nemmeno", () => {
    expect(leggi("src/app/(app)/gls/file/actions.ts")).not.toMatch(/dati\.get\("tipo"\)/);
    expect(leggi("src/lib/gls/file.ts")).toContain("sha(bytes) !== x.sha256");
  });
});

// ── I file veri del pacchetto (fuori dal repo): gli stessi numeri di docs/gls/riferimento/valori_controllo.json ──
const ES = path.join(process.cwd(), "docs", "gls", "esempi");
const veri = fs.existsSync(path.join(ES, "consegne 22.12.26.txt"));
describe.skipIf(!veri)("file veri del pacchetto (prova di accettazione 4)", () => {
  const b = (f: string) => new Uint8Array(fs.readFileSync(path.join(ES, f)));
  const attesi = JSON.parse(fs.readFileSync(path.join(process.cwd(), "docs", "gls", "riferimento", "valori_controllo.json"), "utf8")).esempi as Record<string, { righe: number; data: string; anomalie: Record<string, number>; consegnate?: number; con_ora?: number; autisti?: number; totale_dichiarato?: number | null; rit?: number; eff?: number; non?: number }>;
  it("consegne: righe, consegnate, ore e anomalie come il lettore di riferimento", () => {
    for (const f of ["consegne 22.12.26.txt", "casi_difficili/consegne 02.10.26.txt", "casi_difficili/consegne 30.07.26.txt"]) {
      const o = leggiConsegne(b(f)), a = attesi[f];
      expect([o.data, o.righe.length, o.anomalie, o.righe.filter((r) => r.consegnata).length, o.righe.filter((r) => r.ora !== null).length, new Set(o.righe.map((r) => r.pda)).size, controlliConsegne(o).ok]).toEqual([a.data, a.righe, a.anomalie, a.consegnate, a.con_ora, a.autisti, true]);
    }
  });
  it("ritiri: orario e pannello come il lettore di riferimento; la stampa sbagliata si rifiuta", () => {
    for (const f of ["ritiri orario 22.12.26.txt", "casi_difficili/ritiri orario 11.05.26.txt"]) {
      const o = leggiRitiriOrario(b(f)), a = attesi[f];
      expect([o.data, o.righe.length, o.totale_dichiarato, o.anomalie, controlliRitiriOrario(o).ok]).toEqual([a.data, a.righe, a.totale_dichiarato, a.anomalie, true]);
    }
    for (const f of ["ritiri pannello 22.12.26.txt", "casi_difficili/ritiri pannello 10.04.26.txt"]) {
      const o = leggiRitiriPannello(b(f)), a = attesi[f], s = (k: "rit" | "eff" | "non") => o.righe.reduce((t, r) => t + (r[k] ?? 0), 0);
      expect([o.data, o.righe.length, o.anomalie, s("rit"), s("eff"), s("non"), controlliRitiriPannello(o).ok]).toEqual([a.data, a.righe, a.anomalie, a.rit, a.eff, a.non, true]);
    }
    expect(classificaTesto(decodificaGls(b("casi_difficili/ritiri orario 13.05.26.txt")).testo)).toBe("RITIRI_ALTRA_STAMPA");
  });
  it("log, report e forecast come il lettore di riferimento", async () => {
    const log = b("GLS_Log_Giornaliero.xlsx");
    expect(classificaXlsx(await fogliDelFile(log), [])).toBe("LOG_GIORNALIERO");
    const o = leggiLogGiornaliero(await matriceFoglio(log, "LOG_GIORNALIERO"));
    expect([o.righe.length, o.anomalie]).toEqual([13939, { senza_targa: 97, orari_non_validi: 0, cod_non_numerico: 5 }]);
    const rep = leggiReportGiornaliero(await matriceFoglio(b("REPORT GIORNALIERO.xlsx"), "Foglio1"));
    const d = rep.righe.find((r) => r.data === "2026-12-22")!;
    expect([rep.righe.length, d.giri_report, d.backlog_9002, d.malattie, d.ferie, d.permessi, d.altro, d.tot_autisti, d.mezzi_van, d.mezzi_cassonati, d.mezzi_sponda, d.mezzi_motrici]).toEqual([260, 79, 5, 5, 3, 2, 12, 101, 52, 19, 6, 2]);
    const fc = leggiForecastGls(await matriceFoglio(b("forecast_GLS_week_6-13.xlsx"), "Foglio1"));
    expect([fc.righe.length, fc.righe[0].data, fc.righe[fc.righe.length - 1].data, fc.righe.reduce((t, r) => t + r.fcast, 0)]).toEqual([40, "2026-02-02", "2026-03-27", 177158]);
  }, 60_000);
});

import { caselleDeiGiorni as caselle, chiaveAssente, erroreAssente, eSabato, NON_ATTESI_IL_SABATO, CASELLE as TUTTE } from "@/domain/gls/fileGls";

describe("file che non ci sono (titolare 23/12/2026)", () => {
  const vuoti = () => Object.fromEntries(TUTTE.map((c) => [c, new Set<string>()])) as Record<(typeof TUTTE)[number], Set<string>>;
  it("il sabato consegne e ritiri non si aspettano: con mandato, log e report il giorno è completo", () => {
    expect(eSabato("2026-12-19")).toBe(true); expect(eSabato("2026-12-18")).toBe(false);
    const p = vuoti(); for (const c of ["MANDATO", "LOG_GIORNALIERO", "REPORT_GIORNALIERO"] as const) { p[c].add("2026-12-19"); p[c].add("2026-12-18"); }
    const [ven, sab] = caselle(["2026-12-18", "2026-12-19"], p);
    expect(sab.manca).toEqual([]); expect(sab.nonPrevisti).toEqual([...NON_ATTESI_IL_SABATO]); expect(sab.nonCe).toEqual([]);
    // lo stesso buco di venerdì manca davvero
    expect(ven.manca).toEqual(["CONSEGNE", "RITIRI_ORARIO", "RITIRI_PANNELLO"]); expect(ven.nonPrevisti).toEqual([]);
    // il mandato di sabato si aspetta come gli altri giorni
    const q = vuoti(); q.LOG_GIORNALIERO.add("2026-12-19");
    expect(caselle(["2026-12-19"], q)[0].manca).toEqual(["MANDATO", "REPORT_GIORNALIERO"]);
  });
  it("un sabato in cui le stampe arrivano: valgono, e non c'è niente di «non previsto»", () => {
    const p = vuoti(); for (const c of TUTTE) p[c].add("2026-12-19");
    const [g] = caselle(["2026-12-19"], p);
    expect(g.manca).toEqual([]); expect(g.nonPrevisti).toEqual([]); expect(Object.values(g.ha).every(Boolean)).toBe(true);
  });
  it("un file segnato «non c'è» non manca più; se poi arriva vale il file; tolta la segnatura torna a mancare", () => {
    const p = vuoti(); for (const c of ["MANDATO", "LOG_GIORNALIERO", "REPORT_GIORNALIERO", "RITIRI_PANNELLO"] as const) p[c].add("2026-12-18");
    const segnati = new Set([chiaveAssente("2026-12-18", "CONSEGNE")]);
    let [g] = caselle(["2026-12-18"], p, segnati);
    expect(g.nonCe).toEqual(["CONSEGNE"]); expect(g.manca).toEqual(["RITIRI_ORARIO"]);
    // ogni casella sta in un posto solo: c'è, manca, non c'è, non previsto
    for (const c of TUTTE) expect([g.ha[c], g.manca.includes(c), g.nonCe.includes(c), g.nonPrevisti.includes(c)].filter(Boolean)).toHaveLength(1);
    p.CONSEGNE.add("2026-12-18");
    [g] = caselle(["2026-12-18"], p, segnati);
    expect(g.ha.CONSEGNE).toBe(true); expect(g.nonCe).toEqual([]);
    p.CONSEGNE.delete("2026-12-18");
    [g] = caselle(["2026-12-18"], p);
    expect(g.manca).toEqual(["CONSEGNE", "RITIRI_ORARIO"]);
    // la segnatura è di quel giorno e di quel file, non degli altri
    expect(caselle(["2026-12-17"], vuoti(), segnati)[0].manca).toHaveLength(6);
  });
  it("si segna solo un giorno passato e solo una casella vera", () => {
    expect(erroreAssente("2026-12-19", ["CONSEGNE"], "2026-12-23")).toBeNull();
    expect(erroreAssente("2026-12-23", ["CONSEGNE"], "2026-12-23")).toMatch(/passato/);
    expect(erroreAssente("19/12/2026", ["CONSEGNE"], "2026-12-23")).not.toBeNull();
    expect(erroreAssente("2026-12-19", [], "2026-12-23")).not.toBeNull();
    expect(erroreAssente("2026-12-19", ["FORECAST_GLS"], "2026-12-23")).not.toBeNull();
  });
});
