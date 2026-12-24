import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SheetGrid } from "@/domain/presenze/grid";
import { candidatiPresenze, daAprireInVerifica, mesePresenzeDalNome } from "@/domain/gls/ultimiFile";
import { rispostaVerificaGls } from "@/app/(app)/presenze/gls/sintesi";
import { fraseCostiGls } from "@/app/(app)/costi/gls/sintesi";

// Un sito e un PC finti: quali file ci sono, quali sono già su questo PC, quanti se ne scaricano
type Finto = { hash: string; nome: string; pagina: string; sezione: string; caricatoIl: string; caricatoDa: string; mio: boolean; dentro: string };
const m = vi.hoisted(() => ({ sito: [] as unknown[], pc: new Set<string>(), scaricati: [] as string[], rotti: new Set<string>(), senzaArchivio: false }));
vi.mock("@/lib/fileCondivisiServer", () => ({ elencoFileCondivisi: async (p: string[]) => (m.sito as Finto[]).filter((x) => p.includes(x.pagina)) }));
const comeFile = (x: Finto) => ({ name: x.nome, arrayBuffer: async () => x.dentro });
vi.mock("@/lib/fileCondivisi", () => ({ scaricaCondiviso: async (x: Finto) => { m.scaricati.push(x.hash); if (m.rotti.has(x.hash)) throw new Error("errore 500"); return comeFile(x); } }));
vi.mock("@/lib/archivioFile", () => ({ archivia: async () => [], riprendi: async ([h]: string[]) => { if (m.senzaArchivio) throw new Error("no"); return m.pc.has(h) ? [comeFile((m.sito as Finto[]).find((x) => x.hash === h)!)] : []; } }));
// il contenuto finto dice che cos'è il file: «presenze 2026-11» oppure altro
vi.mock("@/lib/presenze/excelGrid", () => ({ workbookToGrids: async (b: string): Promise<SheetGrid[]> => {
  const mese = /^presenze (\d{4}-\d{2})$/.exec(b)?.[1];
  if (!mese) return [{ name: "Foglio1", rows: [] } as unknown as SheetGrid];
  const MESI = ["GENNAIO", "FEBBRAIO", "MARZO", "APRILE", "MAGGIO", "GIUGNO", "LUGLIO", "AGOSTO", "SETTEMBRE", "OTTOBRE", "NOVEMBRE", "DICEMBRE"];
  return [
    { name: "Anagrafica", rows: [["NOME", "COGNOME", "CODICE FISCALE", "SIC/STD", "ATTIVO/CESSATO"]] },
    { name: MESI[Number(mese.slice(5)) - 1], rows: [["Codice Fiscale", "Nome", "Mansione", "Valore", `${mese}-01`]] },
  ] as unknown as SheetGrid[];
} }));
const { riprendiPresenzeGls } = await import("@/lib/gls/ultimiFile");

const nome = (mese: string, anno = 2026) => `GLS Castel Maggiore - Presenze ${mese}_${anno}_Delivery.xlsx`;
let n = 0;
/** Un file del sito; si mettono dal più recente, come nell'elenco vero. */
const file = (nomeFile: string, dentro: string, pagina = "/presenze/gls", sezione = "File GLS del mese"): Finto => ({ hash: `h${++n}`, nome: nomeFile, pagina, sezione, dentro, caricatoIl: `2026-12-${String(20 - n).padStart(2, "0")}T09:12:00.000Z`, caricatoDa: "Utente di prova", mio: false });
beforeEach(() => { n = 0; m.sito = []; m.pc = new Set(); m.scaricati = []; m.rotti = new Set(); m.senzaArchivio = false; });

describe("quale file è, dal nome", () => {
  it("riconosce il file presenze Delivery e il suo mese; Magazzino e gli altri file no", () => {
    expect(mesePresenzeDalNome(nome("NOVEMBRE"))).toBe("2026-11");
    expect(mesePresenzeDalNome("GLS_Castel_Maggiore_-_Presenze_GENNAIO_2027_Delivery (1).xlsx")).toBe("2027-01");
    expect(mesePresenzeDalNome("Presenze GLS definitivo.xlsx")).toBeNull();
    for (const no of ["GLS Castel Maggiore - Presenze NOVEMBRE_2026_Magazzino.xlsx", "GLS_2026_11_Castelmaggiore_ Autisti.xlsm", "GLS_Log_Giornaliero.xlsx", "DB_CDL_base_1126_AmazonGLS_BO.xlsx", "Costi del personale PS_1126_.xlsx", "Tracking presenze DER1.xlsx", "Presenze GLS NOVEMBRE_2026.pdf"]) expect(mesePresenzeDalNome(no), no).toBeUndefined();
  });
  it("per un mese prova prima quelli che lo dicono nel nome, mai quelli di un altro mese", () => {
    const xs = [{ nome: "Presenze GLS ultimo.xlsx" }, { nome: nome("OTTOBRE") }, { nome: nome("NOVEMBRE") }];
    expect(candidatiPresenze(xs, "2026-11").map((x) => x.nome)).toEqual([nome("NOVEMBRE"), "Presenze GLS ultimo.xlsx"]);
  });
});

describe("Costi GLS e Metà mese: il file presenze si riapre da solo", () => {
  it("mese e mese prima, da qualunque delle tre pagine, con chi e quando; gli altri file non si toccano", async () => {
    m.sito = [file("Costi del personale PS_1126_.xlsx", "payroll", "/costi/gls"), file("DB_CDL_base_1126.xlsx", "cdl", "/costi/gls"), file(nome("NOVEMBRE"), "presenze 2026-11", "/costi/meta-mese", "Tracking del mese e presenze GLS"), file(nome("OTTOBRE"), "presenze 2026-10"), file("Badgebox.xlsx", "badgebox", "/costi/gls")];
    const r = await riprendiPresenzeGls(["2026-11", "2026-10"]);
    expect(Object.keys(r.trovati)).toEqual(["2026-11", "2026-10"]);
    expect(r.trovati["2026-11"].chi).toMatch(/^da Utente di prova il 17\/12/);
    expect(m.scaricati).toEqual(["h3", "h4"]);
  });
  it("non scarica mai più di due file, e quelli già su questo PC non si scaricano", async () => {
    m.sito = [file("Presenze GLS a.xlsx", "altro"), file("Presenze GLS b.xlsx", "altro"), file("Presenze GLS c.xlsx", "altro"), file("Presenze GLS d.xlsx", "presenze 2026-11")];
    expect((await riprendiPresenzeGls(["2026-11", "2026-10"])).trovati).toEqual({});
    expect(m.scaricati.length).toBe(2);
    m.scaricati = []; m.pc = new Set(["h1", "h2", "h3", "h4"]);
    expect(Object.keys((await riprendiPresenzeGls(["2026-11", "2026-10"])).trovati)).toEqual(["2026-11"]);
    expect(m.scaricati).toEqual([]);
  });
  it("il mese lo dice il contenuto: un file con il nome sbagliato non passa", async () => {
    m.sito = [file(nome("NOVEMBRE"), "presenze 2026-10"), file(nome("NOVEMBRE"), "presenze 2026-11")];
    const r = await riprendiPresenzeGls(["2026-11"]);
    expect(r.trovati["2026-11"].dati.mese).toBe("2026-11");
    expect(m.scaricati).toEqual(["h1", "h2"]);
  });
  it("se il più recente non si apre lo dice, e non usa di nascosto la versione vecchia", async () => {
    m.sito = [file(nome("NOVEMBRE"), "presenze 2026-11"), file(nome("NOVEMBRE"), "presenze 2026-11")];
    m.rotti = new Set(["h1"]);
    expect(await riprendiPresenzeGls(["2026-11"])).toEqual({ trovati: {}, nonAperti: [nome("NOVEMBRE")] });
  });
  it("chi non vede i file riservati (elenco vuoto), o chi ha già i mesi, trova la pagina di sempre", async () => {
    expect(await riprendiPresenzeGls(["2026-11"])).toEqual({ trovati: {}, nonAperti: [] });
    m.sito = [file(nome("NOVEMBRE"), "presenze 2026-11")];
    expect(await riprendiPresenzeGls([])).toEqual({ trovati: {}, nonAperti: [] });
    expect(m.scaricati).toEqual([]);
  });
  it("dove il browser non tiene archivi il file si scarica lo stesso", async () => {
    m.senzaArchivio = true;
    m.sito = [file(nome("NOVEMBRE"), "presenze 2026-11")];
    expect(Object.keys((await riprendiPresenzeGls(["2026-11"])).trovati)).toEqual(["2026-11"]);
  });
});

describe("Verifica GLS: quali file aprire", () => {
  const apre = (xs: Finto[]) => daAprireInVerifica(xs, "/presenze/gls", "File GLS del mese", 8).map((x) => x.hash);
  it("i suoi, più un file presenze di un'altra pagina solo se è più avanti; mai payroll e anagrafica", () => {
    const payroll = file("Costi del personale PS.xlsx", "", "/costi/gls"), dicembre = file(nome("DICEMBRE"), "", "/costi/gls"), novembre = file(nome("NOVEMBRE"), "", "/costi/gls"), log = file("GLS_Log_Giornaliero.xlsx", ""), mio = file(nome("NOVEMBRE"), "");
    expect(apre([payroll, dicembre, novembre, log, mio])).toEqual([dicembre.hash, log.hash, mio.hash]);
    // stesso mese ma più nuovo: vale quello
    expect(apre([payroll, novembre, log, mio])).toEqual([novembre.hash, log.hash, mio.hash]);
  });
  it("un file di un mese prima trascinato dopo in Costi GLS non riporta indietro la verifica", () => {
    const ottobre = file(nome("OTTOBRE"), "", "/costi/gls"), mio = file(nome("NOVEMBRE"), "");
    expect(apre([ottobre, mio])).toEqual([mio.hash]);
  });
});

describe("la risposta in testa alla Verifica GLS", () => {
  const tutto = { righe: 0, persone: 0, compilato: true, conLog: true, conTimbrature: true, conOrari: true, malattia: "ok" as const };
  it("«Sì» solo quando sono stati fatti tutti i controlli", () => {
    expect(rispostaVerificaGls(tutto)).toEqual({ tono: "si", frase: "Sì, tornano: non c'è niente da correggere", nota: null });
    for (const x of [{ conLog: false }, { conTimbrature: false }, { conOrari: false }, { malattia: "no" as const }, { malattia: "attesa" as const }]) {
      const r = rispostaVerificaGls({ ...tutto, ...x });
      expect(r.tono).toBe("forse"); expect(r.nota).not.toBeNull(); expect(r.frase).not.toMatch(/^Sì/);
    }
    expect(rispostaVerificaGls({ ...tutto, conLog: false, conTimbrature: false }).nota).toBe("Non ho controllato chi era in giro e chi timbra.");
    expect(rispostaVerificaGls({ ...tutto, compilato: false }).frase).toMatch(/^Non so dirlo/);
  });
  it("«No» con quante righe e di quante persone, al singolare e al plurale", () => {
    expect(rispostaVerificaGls({ ...tutto, righe: 12, persone: 5 }).frase).toBe("No, ci sono 12 righe da guardare, di 5 persone");
    expect(rispostaVerificaGls({ ...tutto, righe: 1, persone: 1 }).frase).toBe("No, c'è una riga da guardare, di una persona");
  });
  it("la zona è una sola, tiene il suo titolo e cambia posto solo alla vista", () => {
    const t = fs.readFileSync("src/app/(app)/presenze/gls/VerificaGlsClient.tsx", "utf8");
    expect(t.match(/<Dropzone/g)).toHaveLength(1);
    expect(t).toContain('const ZONA = "File GLS del mese"');
    expect(t).toContain('${inFondo ? "" : "order-first"}');
    // sopra la risposta: errori, Zucchetti vuoto, mesi diversi, log e timbrature che non si leggono, malattia ma in giro
    const risposta = t.indexOf('<section id="risposta"');
    for (const x of ["rifErrori}", "è ancora vuoto", "{zAltroMese &&", "non trovo righe di", "Non riesco a leggere le timbrature", "Da verificare subito"]) expect(t.indexOf(x), x).toBeLessThan(risposta);
    expect(t.indexOf("<Dropzone")).toBeGreaterThan(risposta);
  });
});

describe("Costi GLS: il mese è già salvato?", () => {
  const salvati = { il: "2026-12-05T09:12:00.000Z", da: "Utente di prova", nota: "payroll 11/2026" };
  it("dice quando, da chi e da dove viene la busta, senza nessun importo", () => {
    expect(fraseCostiGls({ mese: "2026-11", salvati, contabilita: false })).toEqual({ salvati: true, frase: "Sì, i costi di GLS di novembre 2026 sono già salvati: il 05/12/2026 alle 10:12 da Utente di prova, con la busta presa dal payroll." });
    expect(fraseCostiGls({ mese: "2026-11", salvati: { ...salvati, nota: "stima busta dalle presenze" }, contabilita: true }).frase).toMatch(/con la busta stimata\. Nel Conto economico per questo mese vale comunque la contabilità\.$/);
    expect(fraseCostiGls({ mese: "2026-11", salvati, contabilita: false }).frase).not.toContain("€");
  });
  it("non salvato e lettura non riuscita sono due frasi diverse", () => {
    expect(fraseCostiGls({ mese: "2026-12", salvati: null, contabilita: false })).toEqual({ salvati: false, frase: "No, i costi di GLS di dicembre 2026 non sono ancora salvati." });
    expect(fraseCostiGls({ mese: "2026-12", salvati: undefined, contabilita: false }).salvati).toBeNull();
  });
  it("la pagina legge l'ultima versione salvata e dopo il salvataggio si aggiorna; i file non «restano in questo browser»", () => {
    const pagina = fs.readFileSync("src/app/(app)/costi/gls/page.tsx", "utf8"), aiuto = fs.readFileSync("src/content/aiuto.ts", "utf8");
    expect(pagina).toContain('popolazione: "GLS" }, orderBy: { creataIl: "desc" }');
    expect(pagina).not.toContain("restano in questo browser"); expect(aiuto).not.toContain("I file non si salvano, tranne le righe GLS");
    expect(fs.readFileSync("src/app/(app)/costi/actions.ts", "utf8")).toContain('revalidatePath("/conto-economico"); revalidatePath("/costi/gls");');
  });
});
