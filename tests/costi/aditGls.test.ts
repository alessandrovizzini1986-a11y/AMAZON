import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { SheetGrid } from "@/domain/presenze/grid";
import { costoAdit, leggiAdit, PROGETTO_GLS } from "@/domain/costi/adit";
import { aditGlsNonSalvata, bottoneAdit, esitoAdit, righeParteAdit, type PartiAdit } from "@/app/(app)/costi/consuntivo/sintesi";

// Dati inventati: nessuna persona vera.
const H = ["MeseCompetenza", "CodFiscale", "Asurname", "Aname", "InvoiceDescription", "Quantity", "NoTaxableIncome", "CDC", "STATION/PLANT/PV", "Progetto OF"];
const riga = (m: string, cf: string, voce: string, q: number, c: number, cdc: number, st: string, of: string) => [m, cf, "Prova", "Uno", voce, q, c, cdc, st, of];
const file = (righe: unknown[][], h = H) => [{ name: "Estrazione 01.01.31", rows: [h, ...righe] }] as unknown as SheetGrid[];
const AMZ = riga("2030-12", "AAA", "Stipendio", 100, 2000, 5569, "DER1", "Amazon");
const GLS = riga("2030-12", "BBB", "Stipendio", 50, 1000.5, 5565, "", PROGETTO_GLS);

describe("ADIT: Amazon e GLS Bologna separati", () => {
  it("le righe di Bologna si salvano a parte; le altre sedi GLS e gli altri clienti restano fuori", () => {
    const l = leggiAdit(file([AMZ, GLS, riga("2030-11", "BBB", "Straordinario 30%", 2, 40, 5565, "", PROGETTO_GLS), riga("2030-12", "CCC", "Stipendio", 9, 99, 5565, "", "GLS - Servizi di handling e distribuzione Altrove"), riga("2030-12", "DDD", "Stipendio", 9, 99, 5565, "", "Altro cliente")]));
    expect(l.meseFattura).toBe("2030-12");
    expect(l.righe.map((r) => r.cf)).toEqual(["AAA"]); // Amazon come prima
    expect(l.gls!.map((r) => [r.cf, r.voce, r.costo, r.residuo])).toEqual([["BBB", "STANDARD", 1000.5, false], ["BBB", "STR30", 40, true]]);
    expect(l.gls![0]).not.toHaveProperty("station");
    expect(costoAdit(l.gls!)).toBe(1040.5);
    expect(l.altriCdc).toBe(2);
  });
  it("il mese lo dicono le righe di Amazon, anche se quelle di GLS sono di più", () => {
    const g = riga("2030-11", "BBB", "Stipendio", 1, 1, 5565, "", PROGETTO_GLS);
    expect(leggiAdit(file([AMZ, g, g, g])).meseFattura).toBe("2030-12");
    expect(leggiAdit(file([g, g])).meseFattura).toBe("2030-11");
  });
  it("senza la colonna del progetto GLS è «non lo so», non zero", () => {
    const l = leggiAdit(file([AMZ.slice(0, 9), GLS.slice(0, 9)], H.slice(0, 9)));
    expect(l.gls).toBeNull(); expect(l.righe).toHaveLength(1); expect(l.altriCdc).toBe(1);
  });
});

describe("ADIT: le frasi", () => {
  const amazon = { righe: 10, persone: 3, costo: 1200 }, gls = { righe: 2, persone: 1, costo: 34.5 }, zero = { righe: 0, persone: 0, costo: 0 };
  const tutti: PartiAdit = { amazon, gls };
  it("due totali, mai la somma", () => {
    expect(righeParteAdit(tutti).map((x) => x.frase)).toEqual(["Amazon: 1.200,00 €, 3 persone.", "GLS: 34,50 €, 1 persona."]);
    expect(esitoAdit(tutti, "2030-12")).toBe("Fattura dell'agenzia di dicembre 2030 salvata ✓ Amazon 1.200,00 €, GLS 34,50 €.");
    expect(bottoneAdit(tutti, "2030-12")).toMatch(/Amazon e GLS$/);
    expect(bottoneAdit({ amazon, gls: zero }, "2030-12")).toMatch(/solo Amazon$/);
    expect(bottoneAdit({ amazon: zero, gls }, "2030-12")).toMatch(/solo GLS$/);
  });
  it("una parte che non c'è o non si riconosce si dice, e quella salvata resta", () => {
    expect(righeParteAdit({ amazon, gls: zero })[1].frase).toMatch(/nessuna riga.*resta com'è/);
    expect(righeParteAdit({ amazon, gls: null })[1].frase).toMatch(/Progetto OF.*resta com'è/);
    expect(esitoAdit({ amazon, gls: null }, "2030-12")).toMatch(/non si riconoscono: quella parte resta com'era/);
    expect(aditGlsNonSalvata("2030-12", true, "x.")).toMatch(/Amazon di dicembre 2030 è salvata, la parte GLS forse no: x\. /);
  });
  it("le righe GLS non finiscono mai nella tabella di Amazon", () => {
    const a = readFileSync("src/app/(app)/costi/actions.ts", "utf8"), f = a.slice(a.indexOf("export async function importaAditGls"), a.indexOf("export async function concludiImportAdit"));
    expect(f).toContain("db.aditGlsRiga.createMany"); expect(f).not.toContain("db.aditRiga"); expect(f).toContain('assertCan(user, "costi.run")');
  });
});
