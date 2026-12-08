import { describe, expect, it } from "vitest";
import { attivoNelMese, giorniA, scadenzaInterna, scadenzaPortale } from "@/domain/compliance/scadenze";
import { chiusa, colorePortale, mia, puoSpuntare, puoTogliereSpunta, scaduta, inValidazioneOltre, soloCompliance } from "@/domain/compliance/stato";
import { ARRETRATI, FAC_SIMILE, STATO_INIZIALE, TEMPLATE } from "@/domain/compliance/seed";
import { daIndirizzo, differenze, mancanti, perIndirizzo } from "@/domain/compliance/importa";
import { daChiedereOra, linkTeams, mailRichiesta, mailto, messaggioRapido, tempoRimasto } from "@/domain/compliance/mail";
import { can } from "@/lib/rbac";

describe("scadenze (casi della specifica)", () => {
  const casi: [number, number, string, string, string][] = [
    [2026, 10, "fine_M+1", "2026-11-30", "2026-11-23"], [2026, 10, "15_M+2", "2026-12-15", "2026-12-08"], [2026, 11, "fine_M+1", "2026-12-31", "2026-12-24"],
    [2026, 11, "15_M+2", "2027-01-15", "2027-01-08"], [2026, 12, "fine_M+1", "2027-01-31", "2027-01-25"], [2026, 10, "20_M+1", "2026-11-20", "2026-11-13"],
  ];
  for (const [a, m, regola, portale, interna] of casi) it(`${m}/${a} ${regola} → ${portale}, interna ${interna}`, () => {
    expect(scadenzaPortale(regola, a, m)).toBe(portale);
    expect(scadenzaInterna(portale)).toBe(interna);
  });
  it("manuale non calcola; i giorni mancanti sono di calendario", () => {
    expect(scadenzaPortale("manuale", 2026, 10)).toBeNull();
    expect(scadenzaInterna(null)).toBeNull();
    expect(giorniA("2026-11-30", "2026-11-27")).toBe(3);
    expect(giorniA("2026-11-20", "2026-11-27")).toBe(-7);
  });
  it("mesi attivi: vuoto = sempre, altrimenti solo quelli", () => {
    expect(attivoNelMese("", 3)).toBe(true);
    expect(attivoNelMese("1,4,7,10", 10)).toBe(true);
    expect(attivoNelMese("1,4,7,10", 11)).toBe(false);
  });
});

describe("stati e permessi", () => {
  it("chiusa: validato o non applicabile; i No workflow già a caricato", () => {
    expect(chiusa("VALIDATO", true)).toBe(true);
    expect(chiusa("CARICATO", true)).toBe(false);
    expect(chiusa("CARICATO", false)).toBe(true);
    expect(chiusa("NON_APPLICABILE", true)).toBe(true);
  });
  it("scaduta solo se aperta e oltre la scadenza del portale", () => {
    expect(scaduta({ stato: "RICHIESTO", scadenzaPortale: "2026-11-20" }, true, "2026-11-27")).toBe(true);
    expect(scaduta({ stato: "VALIDATO", scadenzaPortale: "2026-11-20" }, true, "2026-11-27")).toBe(false);
    expect(scaduta({ stato: "RICHIESTO", scadenzaPortale: "2026-11-30" }, true, "2026-11-30")).toBe(false);
    // caricato in attesa della validazione: non è scaduto (non c'è niente da fare), si conta a parte
    expect(scaduta({ stato: "CARICATO", scadenzaPortale: "2026-11-20" }, true, "2026-11-27")).toBe(false);
    expect(inValidazioneOltre({ stato: "CARICATO", scadenzaPortale: "2026-11-20" }, true, "2026-11-27")).toBe(true);
    expect(scaduta({ stato: "RESPINTO", scadenzaPortale: "2026-11-20" }, true, "2026-11-27")).toBe(true);
  });
  it("la spunta la toglie chi l'ha messa, l'admin tutte", () => {
    const r = { stato: "CARICATO", caricatoDaId: "u1" };
    expect(puoTogliereSpunta(r, { id: "u1", admin: false })).toBe(true);
    expect(puoTogliereSpunta(r, { id: "u2", admin: false })).toBe(false);
    expect(puoTogliereSpunta(r, { id: "u2", admin: true })).toBe(true);
    expect(puoSpuntare("DA_RICHIEDERE")).toBe(true);
    expect(puoSpuntare("VALIDATO")).toBe(false);
  });
  it("ruolo Compliance: vede e spunta, non gestisce, e non esce da /compliance", () => {
    expect(can({ role: "COMPLIANCE" }, "compliance.view")).toBe(true);
    expect(can({ role: "COMPLIANCE" }, "compliance.manage")).toBe(false);
    expect(can({ role: "COMPLIANCE" }, "home.view")).toBe(false);
    expect(can({ role: "ADMIN" }, "compliance.manage")).toBe(true);
    for (const p of ["/compliance", "/compliance/riga/abc", "/api/compliance/fac-simile/01", "/account"]) expect(soloCompliance(p)).toBe(true);
    for (const p of ["/home", "/vehicles", "/personale-buste", "/api/personale/buste", "/compliancex", "/users"]) expect(soloCompliance(p)).toBe(false);
  });
  it("\"Solo le mie\": un owner doppio è di entrambi", () => {
    expect(mia("Rossi / De Luca", { nome: "Paolo", cognome: "Rossi" })).toBe(true);
    expect(mia("Rossi / De Luca", { nome: "Franco", cognome: "De Luca" })).toBe(true);
    expect(mia("Mario Bianchi", { nome: "Franco", cognome: "De Luca" })).toBe(false);
    expect(mia("Anna", { nome: "Anna", cognome: "Verdi" })).toBe(true);
  });
});

describe("seed", () => {
  it("36 folder, nomi unici per entità e area, fac-simile in elenco", () => {
    expect(TEMPLATE.filter((t) => t.entita === "PS" && t.area === "Giuslavoro")).toHaveLength(17);
    expect(TEMPLATE.filter((t) => t.entita === "ADECCO")).toHaveLength(15);
    expect(TEMPLATE.filter((t) => t.area === "Fiscale")).toHaveLength(4);
    expect(new Set(TEMPLATE.map((t) => `${t.entita}|${t.area}|${t.folder}`)).size).toBe(TEMPLATE.length);
    for (const t of TEMPLATE) if (t.facSimile) expect(FAC_SIMILE[t.facSimile]?.length, `${t.folder}: fac-simile ${t.facSimile}`).toBeGreaterThan(0);
  });
  it("stato iniziale e arretrati puntano a folder che esistono", () => {
    for (const x of [...STATO_INIZIALE, ...ARRETRATI]) expect(TEMPLATE.some((t) => t.entita === x.entita && t.area === (x.area ?? "Giuslavoro") && t.folder === x.folder), `${x.entita} ${x.folder}`).toBe(true);
  });
});

describe("import dal portale", () => {
  const reg = [
    { id: "a", entita: "PS", area: "Giuslavoro", anno: 2026, mese: 10, folder: "UNIEMENS", stato: "DA_RICHIEDERE" as const, scadenzaPortale: "2026-12-15" },
    { id: "b", entita: "PS", area: "Giuslavoro", anno: 2026, mese: 10, folder: "TRC payroll file", stato: "CARICATO" as const, scadenzaPortale: "2026-11-30" },
    { id: "c", entita: "PS", area: "Giuslavoro", anno: 2026, mese: 9, folder: "LUL_Riepilogo LUL", stato: "CARICATO" as const, scadenzaPortale: "2026-11-30" },
  ];
  const p = (x: object) => ({ entita: "PS", area: "Giuslavoro", anno: 2026, mese: 10, folder: "UNIEMENS", stato_portale: "OPEN" as const, ...x });
  it("folder inesistente: avviso, nessuna riga creata", () => {
    const r = differenze([p({ folder: "Folder che non c'è" })], reg);
    expect(r.diff).toEqual([]);
    expect(r.nonTrovati).toHaveLength(1);
  });
  it("spunta messa ma folder vuoto sul portale: incongruenza, lo stato non cambia", () => {
    const [d] = differenze([p({ folder: "TRC payroll file" })], reg).diff;
    expect(d.statoDopo).toBeNull();
    expect(d.avviso).toContain("Incongruenza");
  });
  it("validato, in validazione, respinto e nuova scadenza", () => {
    expect(differenze([p({ stato_portale: "VALIDATED" })], reg).diff[0].statoDopo).toBe("VALIDATO");
    expect(differenze([p({ stato_portale: "VALIDATION_IN_PROGRESS" })], reg).diff[0].statoDopo).toBe("CARICATO");
    const [x] = differenze([p({ mese: 9, folder: "LUL_Riepilogo LUL", file: [{ nome: "x.pdf", nota: "FileNonConforme" }], scadenza_portale: "2026-12-04" })], reg).diff;
    expect(x).toMatchObject({ statoDopo: "RESPINTO", motivo: "FileNonConforme", scadenzaDopo: "2026-12-04", scadenzaInterna: "2026-11-27" });
    expect(differenze([p({})], reg).diff).toEqual([]);
  });
});

describe("arrivo dal segnalibro del portale", () => {
  it("i dati viaggiano nell'indirizzo dopo il cancelletto, accenti compresi", () => {
    const j = JSON.stringify({ letto_il: "2026-11-27T16:10:00", righe: [{ folder: "Varie – WHC", nota: "è già lì" }] });
    const h = perIndirizzo(j);
    expect(h).toMatch(/^#import=[A-Za-z0-9_-]+$/);
    expect(daIndirizzo(h)).toBe(j);
    expect(daIndirizzo("#altro")).toBeNull();
    expect(daIndirizzo("")).toBeNull();
    expect(daIndirizzo("#import=%%%")).toBeNull();
  });
  it("il folder \"Varie\" del portale è la riga \"Varie – WHC\" del registro", () => {
    const reg = [{ id: "w", entita: "PS", area: "Giuslavoro", anno: 2026, mese: 11, folder: "Varie – WHC", stato: "DA_RICHIEDERE" as const, scadenzaPortale: null }];
    const r = differenze([{ entita: "PS", area: "Giuslavoro", anno: 2026, mese: 11, folder: "Varie", stato_portale: "OPEN_NOWORKFLOW_HASFILES" }], reg);
    expect(r.nonTrovati).toEqual([]);
    expect(r.diff[0].statoDopo).toBe("CARICATO");
  });
});

describe("righe che nel registro mancano", () => {
  const tpl = [
    { id: "t1", entita: "PS", area: "Giuslavoro", folder: "Visura camerale", regolaScadenza: "fine_M+1", usato: true },
    { id: "t2", entita: "PS", area: "Giuslavoro", folder: "Dilazioni", regolaScadenza: "manuale", usato: false },
    { id: "t3", entita: "PS", area: "Giuslavoro", folder: "Varie – WHC", regolaScadenza: "fine_M+1", usato: true },
  ];
  const p = (folder: string, stato_portale: "OPEN" | "VALIDATED" | "OPEN_NOWORKFLOW_HASFILES") => ({ entita: "PS", area: "Giuslavoro", anno: 2026, mese: 9, folder, stato_portale });
  it("crea solo i folder che usiamo: le Dilazioni restano fuori", () => {
    const r = mancanti([p("Visura camerale", "VALIDATED"), p("Dilazioni", "OPEN"), p("Varie", "OPEN_NOWORKFLOW_HASFILES"), p("Mai visto", "OPEN")], [], tpl);
    expect(r.daCreare.map((c) => [c.templateId, c.stato])).toEqual([["t1", "VALIDATO"], ["t3", "CARICATO"]]);
    expect(r.daCreare[0].scadenzaPortale).toBe("2026-10-31");
    expect(r.ignorati).toHaveLength(1);
    expect(r.sconosciuti).toHaveLength(1);
  });
  it("chi ha già la riga non viene creato di nuovo", () => {
    const reg = [{ id: "x", entita: "PS", area: "Giuslavoro", anno: 2026, mese: 9, folder: "Visura camerale", stato: "DA_RICHIEDERE" as const, scadenzaPortale: null }];
    expect(mancanti([p("Visura camerale", "OPEN")], reg, tpl).daCreare).toEqual([]);
  });
});

describe("messaggi rapidi", () => {
  const r = (folder: string, stato: string, scad: string | null, mese = 10, extra = {}) => ({ entita: "PS", anno: 2026, mese, folder, stato, scadenzaPortale: scad, motivoRifiuto: null, usato: true, ...extra });
  it("entrano solo le righe da chiedere adesso, in ordine di scadenza", () => {
    const q = daChiedereOra([r("DM10", "DA_RICHIEDERE", "2026-12-15"), r("F24", "CARICATO", "2026-11-30"), r("Visura", "RICHIESTO", "2026-11-30"), r("Futuro", "DA_RICHIEDERE", "2027-01-31", 12), r("Dilazioni", "DA_RICHIEDERE", "2026-11-30", 10, { usato: false }), r("LUL", "RESPINTO", "2027-02-28", 8), r("TRC", "DA_RICHIEDERE", null, 10), r("TRC dopo", "DA_RICHIEDERE", null, 11)], "2026-11-30");
    expect(q.map((x) => x.folder)).toEqual(["Visura", "DM10", "LUL", "TRC"]);
  });
  it("dice quanto tempo resta", () => {
    expect(tempoRimasto("2026-11-30", "2026-11-30")).toBe("chiude OGGI alle 23:59");
    expect(tempoRimasto("2026-12-01", "2026-11-30")).toBe("chiude DOMANI");
    expect(tempoRimasto("2026-12-15", "2026-11-30")).toBe("chiude il 15/12/2026, mancano 15 giorni");
    expect(tempoRimasto("2026-11-20", "2026-11-30")).toBe("scaduto il 20/11/2026");
    expect(tempoRimasto(null, "2026-11-30")).toBe("senza scadenza sul portale");
  });
  it("il messaggio saluta per nome e resta corto", () => {
    const t = messaggioRapido({ owner: "Mario Rossi / Anna Bianchi", entita: "ADECCO", oggi: "2026-11-30", righe: [r("DM10 virtuale", "DA_RICHIEDERE", "2026-12-15"), r("UNIEMENS", "RESPINTO", "2026-12-01", 9, { motivoRifiuto: "altra società" })] });
    expect(t.split("\n")[0]).toBe("Ciao Mario, ciao Anna, per il Compliance Tool Amazon (Adecco S.p.a.-Prof) mi mancano ancora questi 2 documenti:");
    expect(t).toContain("• DM10 virtuale – ottobre 2026: chiude il 15/12/2026, mancano 15 giorni");
    expect(t).toContain("• UNIEMENS – settembre 2026: RESPINTO da Amazon (altra società), chiude DOMANI");
    expect(t.split("\n").at(-1)).toBe("Riesci a mandarmeli oggi? Grazie!");
    expect(linkTeams("a@x.it / b@x.it", "ciao")).toBe("https://teams.microsoft.com/l/chat/0/0?users=a%40x.it%2Cb%40x.it&message=ciao");
  });
  it("i colori sono quelli del portale", () => {
    expect([colorePortale("DA_RICHIEDERE", true), colorePortale("RESPINTO", true), colorePortale("CARICATO", true), colorePortale("VALIDATO", true), colorePortale("CARICATO", false), colorePortale("NON_APPLICABILE", true)]).toEqual(["ROSSO", "ROSSO", "GIALLO", "VERDE", "VERDE_PIENO", "GRIGIO"]);
  });
});

describe("mail", () => {
  it("la richiesta elenca le righe con la scadenza interna e si apre come mailto", () => {
    const m = mailRichiesta({ nome: "Mario", entita: "PS", anno: 2026, mese: 10, link: "https://x/compliance", righe: [{ folder: "UNIEMENS", area: "Giuslavoro", documento: "Ricevuta", formato: "PDF", nomeFileStandard: "Ricevuta_<protocollo>_AAAA-MM.pdf", scadenzaInterna: "2026-12-08", scadenzaPortale: "2026-12-15", dataRichiesta: null }] });
    expect(m.oggetto).toBe("Compliance Tool Amazon – documenti Ottobre 2026 – Professional Solutions Srl");
    expect(m.testo).toContain("1. Ricevuta (PDF)");
    // chi riceve la risposta deve sapere in quale folder caricare il file
    expect(m.testo).toContain("Folder del portale: Professional Solutions Srl → Giuslavoro → Ottobre 2026 → «UNIEMENS»");
    expect(m.testo).toContain("Nome del file: Ricevuta_<protocollo>_AAAA-MM.pdf");
    expect(m.testo).toContain("Entro il 08/12/2026");
    expect(mailto("a@b.it", m)).toMatch(/^mailto:a%40b\.it\?subject=Compliance%20Tool/);
  });
});
