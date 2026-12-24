import { describe, expect, it } from "vitest";
import { daNonCaricare, periodoDaNome, daPortareAltrove, riconosciLettura, stessaPagina, DESTINAZIONI } from "@/domain/riconosciFile";
import { GRUPPI } from "@/components/navModel";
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
    expect(pagina("mandato-gls")).toBe("GLS → Mandati GLS");
    expect(pagina("gls-verifica")).toBe("GLS → Presenze GLS");
    expect(pagina("gls-mese")).toBe("GLS → Costi GLS");
    expect(pagina("adit")).toBe("Soldi → Costo del personale → Consuntivo");
    expect(pagina("consuntivo")).toBe("Amazon → Fatture e fatturato → Rimborsi → Carica consuntivo contabile");
    expect(pagina("lista-targhe")).toBe("Mezzi → Aggiorna da Lista Targhe");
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
