import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { daFermare, daNonCaricare, daNonCaricareDentro, periodoDaNome, daPortareAltrove, perChi, riconosciLettura, stessaPagina, DESTINAZIONI } from "@/domain/riconosciFile";
import type { Role } from "@prisma/client";
import { GRUPPI, pagineApribili, SOLO_SUPER } from "@/components/navModel";
import type { SheetGrid } from "@/domain/presenze/grid";

const foglio = (name: string, rows: unknown[][]): SheetGrid => ({ name, rows: rows as SheetGrid["rows"], formulas: new Set(), notes: new Map() });
const xlsx = (nome: string, ...fogli: SheetGrid[]) => riconosciLettura({ nome, fogli });

describe("riconoscimento dei file", () => {
  it("riconosce dal contenuto, non dal nome", () => {
    expect(xlsx("pippo.xlsx", foglio("Estrazione", [["MeseCompetenza", "Cognome"]]))?.id).toBe("adit");
    expect(xlsx("a.xlsx", foglio("Report", [["Codice Fiscale", "InvoiceDescription", "Quantità"]]))?.id).toBe("ore-adecco");
    expect(xlsx("b.xlsx", foglio("Det", [["CDC", "IMPORTO"]]))?.id).toBe("payroll");
    expect(xlsx("c.xlsx", foglio("SIC Amazon TR", [["x"]]))?.id).toBe("cdl");
    expect(xlsx("d.xlsx", foglio("Outsourcing", [["x"]]))?.id).toBe("consuntivo");
    expect(xlsx("e.xlsx", foglio("PROF", [["week"]]))?.id).toBe("forecast");
    expect(xlsx("f.xlsx", foglio("Attivi", [["Targa"]]), foglio("Cessati", [["Targa"]]))?.id).toBe("lista-targhe");
    expect(xlsx("Query STD-SL al 01.12.26.xlsx", foglio("Foglio1", [["CDC", "Matricola", "Cognome"]]))?.id).toBe("std");
  });
  it("CSV: Telepass, Area C; PDF: fattura Amazon", () => {
    expect(riconosciLettura({ nome: "x.csv", csv: "ID Transazione;ID Codificato;Movimento\n1;2;3" })?.id).toBe("telepass");
    expect(riconosciLettura({ nome: "fattura.pdf", pdf: "Fattura INV-IT3ABCD-0001234 Dettagli fattura" })?.id).toBe("fatture");
  });
  it("non indovina: un foglio qualunque non è riconosciuto", () => {
    expect(xlsx("conti.xlsx", foglio("Foglio1", [["A", "B"], [1, 2]]))).toBeNull();
    expect(riconosciLettura({ nome: "x.csv", csv: "a;b;c\n1;2;3" })).toBeNull();
  });
  it("periodo e station dal nome, solo come aiuto", () => {
    expect(periodoDaNome("Query STD-SL al 01.12.26.xlsx")).toBe("2026-12-01");
    expect(periodoDaNome("Report ore lavorate 11 2026.xlsx")).toBe("2026-11");
    expect(periodoDaNome("EUROPCAR NOVEMBRE 2026.xlsx")).toBe("2026-11");
    expect(periodoDaNome("LeogruppoCompleto_112026_.xlsx")).toBe("2026-11");
    expect(periodoDaNome("ADECCO_PS_2026_11.xlsx")).toBe("2026-11");
    expect(periodoDaNome("1126_Doc._emessi_ADIT_STD-SL.xlsx")).toBe("2026-11");
    expect(periodoDaNome("senza data.xlsx")).toBeNull();
    expect(xlsx("Tracking DLO4.xlsx", foglio("Estrazione", [["MeseCompetenza"]]))?.station).toBe("DLO4");
  });
  it("file da non caricare: si dice cosa farne", () => {
    expect(daNonCaricare("Ripartizioni Temps 11 2026.xlsx")?.cosa).toMatch(/non serve/);
    expect(daNonCaricare("SIC_DER1_Novembre.pdf")?.cosa).toMatch(/sessione/);
    expect(daNonCaricare("Report FER_PERM. 30.11.26.xlsx")?.cosa).toMatch(/stessi saldi/);
    expect(daNonCaricare("b128d4d8-Report_FER_PERM._30.11.26.xlsx")?.nonServe).toBe(true);
    expect(daNonCaricare("EUROPCAR NOVEMBRE 2026.xlsx")).toBeNull();
  });
  it("il posto dove si carica è scritto con i nomi del menu di oggi", () => {
    const pagina = (id: string) => DESTINAZIONI[id].pagina;
    expect(pagina("mandato-gls")).toBe("GLS → Carica i file GLS");
    expect(pagina("badgebox-gls")).toBe("GLS → Presenze GLS");
    expect(pagina("gls-verifica")).toBe("GLS → Presenze GLS");
    expect(pagina("gls-mese")).toBe("GLS → Costo del personale GLS");
    expect(pagina("adit")).toBe("Soldi → Costo del personale Amazon → Consuntivo");
    expect(pagina("consuntivo")).toBe("Amazon → Fatturato, fatture e rimborsi → Rimborsi → Carica consuntivo contabile");
    expect(pagina("lista-targhe")).toBe("Mezzi → Elenco dei furgoni → Aggiorna da Lista Targhe");
    // ogni destinazione comincia con un gruppo del menu
    const gruppi = GRUPPI.map((g) => g.label);
    for (const d of Object.values(DESTINAZIONI)) { expect(gruppi, d.id).toContain(d.pagina.split(" → ")[0]); expect(d.pagina.split(" → ").length, d.id).toBeGreaterThan(1); }
    expect(DESTINAZIONI["portale-json"].href).toBe("/portale-amazon#file");
  });
  it("stessa pagina: conta il percorso, non le schede", () => {
    expect(stessaPagina(DESTINAZIONI.std, "/personale-buste")).toBe(true);
    expect(stessaPagina(DESTINAZIONI.adit, "/costi/parametri")).toBe(false);
  });
  it("nella stessa pagina si ferma solo un file con un punto tutto suo", () => {
    // il file del vecchio estrattore sulla zona dello ZIP di Harmony: stessa pagina, ma lì darebbe solo un errore di lettura
    expect(stessaPagina(DESTINAZIONI["portale-json"], "/portale-amazon")).toBe(true);
    expect(daPortareAltrove(DESTINAZIONI["portale-json"], "/portale-amazon")).toBe(true);
    expect(daPortareAltrove(DESTINAZIONI.harmony, "/portale-amazon")).toBe(false);
    expect(daPortareAltrove(DESTINAZIONI.std, "/personale-buste")).toBe(false);
    expect(daPortareAltrove(DESTINAZIONI.adit, "/costi/parametri")).toBe(true);
  });
});

// dati inventati: nessuna persona, targa o numero veri
describe("i file di GLS del giorno vanno in Carica i file GLS", () => {
  const testo = (nome: string, csv: string) => riconosciLettura({ nome, csv });
  it("consegne, ritiri con l'orario e pannello: dal testo, senza passare dall'archivio del PC", () => {
    const r = [testo("consegne 03.03.31.txt", "GLS  Stampa PDX Autista\nriga"), testo("a.txt", "Stampa Ritiri del Giorno\nN.Ritiro       Rag. Sociale   x"), testo("b.txt", "Stampa Pannello di Gestione\nx")];
    expect(r.map((x) => [x?.id, x?.nome])).toEqual([["file-gls", "Consegne di GLS"], ["file-gls", "Ritiri con l'orario di GLS"], ["file-gls", "Pannello dei ritiri di GLS"]]);
    expect(r[0]).toMatchObject({ periodo: "2031-03-03", station: "GLS", zona: null, pagina: "GLS → Carica i file GLS" });
    expect(r[0]?.anche).toBeUndefined();
  });
  it("report e forecast: dalle intestazioni del primo foglio", () => {
    expect(xlsx("a.xlsx", foglio("Foglio1", [["", "ORGANICO"], ["DATA", "GIRI", "AUTISTI INDETERMINATI"], ["MEZZI USCITI"]]))).toMatchObject({ id: "file-gls", nome: "Report giornaliero di GLS" });
    expect(xlsx("b.xlsx", foglio("Foglio1", [["Previsione Volumi per data prevista consegna"]]))).toMatchObject({ id: "file-gls", nome: "Forecast di GLS" });
  });
  it("la stampa sbagliata dei ritiri e lo Stato parco non si caricano: si dice perché", () => {
    expect(daNonCaricareDentro({ nome: "r.txt", csv: "Stampa Ritiri del Giorno\nAutista 200" })?.cosa).toMatch(/solo autista/);
    expect(riconosciLettura({ nome: "r.txt", csv: "Stampa Ritiri del Giorno\nAutista 200" })).toBeNull();
    expect(daNonCaricareDentro({ nome: "x.xlsx", fogli: [foglio("Stato parco", [])] })?.cosa).toMatch(/PIN/);
    expect(daNonCaricareDentro({ nome: "x.xlsx", fogli: [foglio("LOG_GIORNALIERO", []), foglio("Stato parco", [])] })).toBeNull(); // il log del deposito resta il log
    expect(daNonCaricareDentro({ nome: "consegne.txt", csv: "Stampa PDX Autista" })).toBeNull();
  });
});

describe("file GLS che servono in due pagine", () => {
  const log = xlsx("log.xlsx", foglio("LOG_GIORNALIERO", []))!;
  const badgebox = xlsx("export.xlsx", foglio("Quantità verticali", [["Gruppo"]]), foglio("Timbrature verticali", [["Codice", "V"]]))!;
  const zucchetti = (e1: unknown) => xlsx("GLS_2031_03_Castelmaggiore__Autisti.xlsm", foglio("ORARI", [["MATR", "CODICE FISCALE", "COGNOME NOME", "%PT", "VERSO", "2031-03-03"], ["1", "AAAAAA00A00A000A", "PROVA UNO", "", "E1", e1], ["1", "AAAAAA00A00A000A", "PROVA UNO", "", "U1", e1 === null ? null : 0.7]]))!;
  it("Badgebox (timbrature): solo la verifica delle presenze, dove si controlla chi timbra", () => {
    expect(badgebox).toMatchObject({ id: "badgebox-gls", nome: "Badgebox (timbrature) di GLS", href: "/presenze/gls", zona: "File GLS del mese" });
    expect(badgebox.anche).toBeUndefined();
    // anche l'export con le sole timbrature, senza il foglio delle ore
    expect(xlsx("t.xlsx", foglio("Timbrature verticali", [["Codice", "V"]]))?.id).toBe("badgebox-gls");
    // le presenze senza il foglio che la verifica legge vanno solo nei costi; con quel foglio in tutte e due
    const pres = [foglio("Anagrafica", [["CODICE FISCALE"]]), foglio("MARZO", [])];
    expect(xlsx("p.xlsx", ...pres)).toMatchObject({ id: "gls-mese" });
    expect(xlsx("p.xlsx", ...pres)?.anche).toBeUndefined();
    expect(xlsx("p.xlsx", ...pres, foglio("Presenze", [["Codice fiscale", "Ore lavorate"]]))?.anche?.id).toBe("gls-verifica");
  });
  it("Zucchetti di GLS: Presenze GLS; se è vuoto anche la pagina che lo compila", () => {
    expect([zucchetti(0.35).id, zucchetti(0.35).anche]).toEqual(["gls-verifica", undefined]);
    expect([zucchetti(null).id, zucchetti(null).anche?.id, zucchetti(null).anche?.href]).toEqual(["gls-verifica", "zucchetti-gls", "/presenze/gls/zucchetti"]);
    // quello di Amazon si riconosce dal nome e resta alle presenze di Amazon
    expect(xlsx("Amazon_2031_03_Rimini.xlsx", foglio("ORARI", [["MATR", "VERSO"]]))?.id).toBe("presenze");
  });
  it("una zona ferma un file di un'altra pagina, ma non uno che serve anche lì", () => {
    const verifica = ["gls-verifica", "gls-mese", "badgebox-gls"], costi = ["gls-mese", "cdl", "payroll"];
    expect(daFermare(log, verifica, "/presenze/gls")).toBe(false);
    expect(daFermare(log, ["gls-verifica"], "/costi/gls/mandati")).toBe(false);
    expect(daFermare(badgebox, verifica, "/presenze/gls")).toBe(false);
    expect(daFermare(riconosciLettura({ nome: "c.txt", csv: "Stampa PDX Autista" })!, verifica, "/presenze/gls")).toBe(true);
    expect([log, zucchetti(null)].map((r) => daFermare(r, costi, "/costi/gls"))).toEqual([true, true]);
    // in Costo del personale GLS il Badgebox si ferma e si porta nella Verifica; lo prende ancora la zona di chi la Verifica non la apre
    expect(daFermare(badgebox, costi, "/costi/gls")).toBe(true);
    expect(daFermare(badgebox, [...costi, "badgebox-gls"], "/costi/gls")).toBe(false);
    for (const ok of [xlsx("b.xlsx", foglio("Det", [["CDC", "IMPORTO"]]))!, xlsx("c.xlsx", foglio("SIC Amazon TR", [["x"]]))!]) expect(daFermare(ok, costi, "/costi/gls"), ok.id).toBe(false);
  });
});

describe("RMPP, form DPI e censimento SIM: con le funzioni delle loro pagine", () => {
  it("si riconoscono dalle colonne", () => {
    expect(xlsx("RMPP_MARZO_31.xlsx", foglio("Foglio1", [["N. RAPPORTO", "TARGA", "DS"], ["1", "XX000XX", "DER1"]]))).toMatchObject({ id: "rmpp", periodo: "2031-03" });
    expect(xlsx("inv.xlsx", foglio("Sheet1", [["Id", "Ora di completamento", "DS", "Data", "Gilet"]]))?.id).toBe("dpi-form");
    expect(xlsx("sim.xlsx", foglio("DER1", [["Titolo"], ["Numero", "Uso"], ["3330000001", ""]]))?.id).toBe("censimento-sim");
  });
  it("un file di telefoni di una station non è il censimento, e un form vuoto non si indovina", () => {
    expect(xlsx("DER1_GESTIONE_BYOD.xlsx", foglio("DER1", [["TAG BYOD", "MODELLO", "IMEI", "NUMERO"], ["A", "B", "1", "3330000001"]]))).toBeNull();
    expect(xlsx("x.xlsx", foglio("Foglio1", [["Id", "DS"]]))).toBeNull();
  });
});

describe("zone di caricamento e destinazioni", () => {
  const file = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? file(p) : p.endsWith(".tsx") ? [p] : []; });
  const pagine = file("src/app").map((p) => readFileSync(p, "utf8"));
  it("ogni «Portalo lì» trova una zona con lo stesso titolo", () => {
    for (const d of Object.values(DESTINAZIONI)) if (d.zona && d.id !== "harmony" && d.id !== "presenze") expect(pagine.some((s) => s.includes(`"${d.zona}"`)), d.id).toBe(true);
  });
  it("i tipi scritti nelle zone esistono", () => {
    const tipi = pagine.flatMap((s) => [...s.matchAll(/tipi=\{\[([^\]]+)\]\}/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1])));
    expect(tipi.length).toBeGreaterThan(20);
    for (const t of tipi) expect(Object.keys(DESTINAZIONI)).toContain(t);
  });
  const utente = (role: Role, nascosti: string[] = [], fuoriMenu: string[] = []) => ({ role, nascosti: [...nascosti, ...SOLO_SUPER], fuoriMenu });
  it("tutte le destinazioni sono pagine che il sito sa a chi si aprono: il titolare le apre tutte", () => {
    const apre = pagineApribili({ role: "ADMIN", superAdmin: true }, true);
    for (const d of Object.values(DESTINAZIONI)) expect(perChi(d, apre), d.id).toEqual({ ...d, chiusa: false });
  });
  it("chi non apre Carica i file GLS il mandato lo porta in Penali e mandati GLS; i file del giorno restano a chi segue quella pagina", () => {
    for (const u of [utente("ADMIN", [], ["/gls/file"]), utente("CONTROLLO")]) {
      const apre = pagineApribili(u, false);
      expect(perChi(DESTINAZIONI["mandato-gls"], apre)).toMatchObject({ id: "mandato-gls", href: "/costi/gls/mandati#carica", zona: "Trascina qui il mandato GLS del mese", pagina: "GLS → Penali e mandati GLS", chiusa: false });
      expect(perChi(DESTINAZIONI["file-gls"], apre)).toEqual({ ...DESTINAZIONI["file-gls"], chiusa: true });
    }
    // chi è nell'elenco la apre, anche se la voce nel suo menu non c'è
    expect(perChi(DESTINAZIONI["mandato-gls"], pagineApribili(utente("CONTROLLO"), true))).toEqual({ ...DESTINAZIONI["mandato-gls"], chiusa: false });
  });
  it("chi non apre le Presenze il Badgebox lo porta in Costo del personale GLS; senza nemmeno quella, nessun pulsante", () => {
    const badgebox = xlsx("export.xlsx", foglio("Timbrature verticali", [["Codice", "V"]]))!;
    expect(perChi(badgebox, pagineApribili(utente("ADMIN", ["/presenze"]), false))).toMatchObject({ id: "badgebox-gls", href: "/costi/gls", zona: "File GLS del mese", pagina: "GLS → Costo del personale GLS", perche: badgebox.perche, chiusa: false });
    expect(perChi(badgebox, pagineApribili(utente("ADMIN", ["/presenze", "/costi/gls"]), false)).chiusa).toBe(true);
  });
  it("chi non apre «Costo del personale Amazon» porta payroll e anagrafica CDL in Costo del personale GLS; senza nemmeno quella, nessun pulsante", () => {
    for (const id of ["payroll", "cdl"]) for (const ruolo of ["ADMIN", "CONTROLLO"] as const) {
      expect(perChi(DESTINAZIONI[id], pagineApribili(utente(ruolo, ["/costi"]), false)), `${id} ${ruolo}`).toEqual({ ...DESTINAZIONI[id], href: "/costi/gls", zona: "File GLS del mese", pagina: "GLS → Costo del personale GLS", chiusa: false });
      expect(perChi(DESTINAZIONI[id], pagineApribili(utente(ruolo, ["/costi", "/costi/gls"]), false)), `${id} ${ruolo}`).toEqual({ ...DESTINAZIONI[id], chiusa: true });
      // chi la apre va nella pagina di sempre
      expect(perChi(DESTINAZIONI[id], pagineApribili(utente(ruolo), false))).toEqual({ ...DESTINAZIONI[id], chiusa: false });
    }
    // la zona di Costo del personale GLS li prende tutti e due, per chiunque
    expect(readFileSync("src/app/(app)/costi/gls/GlsClient.tsx", "utf8").match(/\["gls-mese", "cdl", "payroll"/g)).toHaveLength(2);
  });
  it("chi non apre Costo del personale GLS porta il file presenze di GLS in Presenze GLS, che lo prende anche lei", () => {
    expect(perChi(DESTINAZIONI["gls-mese"], pagineApribili(utente("ADMIN", ["/costi/gls"]), false))).toEqual({ ...DESTINAZIONI["gls-mese"], href: "/presenze/gls", zona: "File GLS del mese", pagina: "GLS → Presenze GLS", chiusa: false });
    expect(perChi(DESTINAZIONI["gls-mese"], pagineApribili(utente("ADMIN", ["/costi/gls", "/presenze"]), false)).chiusa).toBe(true);
    expect(readFileSync("src/app/(app)/presenze/gls/VerificaGlsClient.tsx", "utf8")).toMatch(/titolo=\{ZONA\} tipi=\{\[[^\]]*"gls-mese"/);
  });
  it("vale per ogni file: chi carica in Consuntivo non viene mandato in una pagina che lo rimanda indietro", () => {
    const chiuse = (u: ReturnType<typeof utente>) => { const apre = pagineApribili(u, false); return Object.keys(DESTINAZIONI).filter((id) => perChi(DESTINAZIONI[id], apre).chiusa); };
    // il consuntivo contabile vuole un permesso suo, anche se la voce sopra (Rimborsi) si apre
    expect(chiuse(utente("CONTROLLO"))).toEqual(expect.arrayContaining(["consuntivo", "forecast", "lista-targhe", "certificati-malattia", "leogruppo", "std", "file-gls", "harmony"]));
    expect(chiuse(utente("CONTROLLO"))).not.toEqual(expect.arrayContaining(["payroll"]));
    expect(chiuse(utente("ADMIN", [], ["/gls/file", "/portale-amazon"])).sort()).toEqual(["certificati-malattia", "file-gls", "harmony", "leogruppo", "portale-json", "std"]);
    // anche l'altra pagina dello stesso file
    const log = xlsx("log.xlsx", foglio("LOG_GIORNALIERO", []))!;
    expect(perChi(log, pagineApribili(utente("ADMIN", ["/presenze"]), true))).toMatchObject({ chiusa: false, anche: { id: "gls-verifica", chiusa: true } });
  });
  it("lo sa la Dropzone da sola, per tutte le zone: nessuna pagina lo deve ripetere", () => {
    expect(pagine.filter((s) => s.includes("nonApribili"))).toEqual([]);
    const zona = readFileSync("src/components/Dropzone.tsx", "utf8");
    expect(zona).not.toContain("nonApribili"); expect(zona).toContain("perChi(e.r, apribili)");
    expect(readFileSync("src/components/AppShell.tsx", "utf8")).toContain("apribili={pagineApribili(user, fileGls)}");
    expect(readFileSync("src/app/(app)/layout.tsx", "utf8")).toContain("fileGls={await apreFileGls(user)}");
  });
  it("mandato e log si caricano in File GLS; in Mandati la zona resta solo a chi File GLS non la può aprire", () => {
    expect(DESTINAZIONI["mandato-gls"]).toMatchObject({ href: "/gls/file#carica", zona: "Trascina qui i file di GLS" });
    // le due zone di riserva esistono davvero
    expect(pagine.some((s) => s.includes('<Dropzone titolo="Trascina qui il mandato GLS del mese"'))).toBe(true);
    expect(readFileSync("src/app/(app)/costi/gls/GlsClient.tsx", "utf8")).toMatch(/titolo="File GLS del mese" tipi=\{p\.puoVerifica \? \[[^\]]*\] : \[[^\]]*"badgebox-gls"\]\}/);
    const mandati = readFileSync("src/app/(app)/costi/gls/mandati/page.tsx", "utf8");
    expect(mandati).toContain('const zonaQui = !puoFile && can(user, "costi.run")');
    expect(mandati.match(/<Carica(?:Mandato|Log)/g)).toHaveLength(2);
    expect(mandati).toMatch(/zonaQui \? <CaricaMandato \/>/); expect(mandati).toMatch(/zonaQui \? <CaricaLog /);
    for (const id of ["carica", "furgoni"]) expect(mandati).toContain(`id="${id}"`);
  });
});
