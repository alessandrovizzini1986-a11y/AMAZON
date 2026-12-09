import { describe, expect, it } from "vitest";
import { canoniConFatture, leggiFatturaEuropcar, meseDaNome } from "@/domain/flotta/fattureNoleggio";
import { canoniMese } from "@/domain/conto/economico";

describe("fattura del mese del noleggiatore", () => {
  it("legge imponibile, CDC e DS scritta in fattura", () => {
    const r = leggiFatturaEuropcar([
      [null, "Fattura", "TARGA", "DESCRIZIONE", "Imponibile", "CDC"],
      [null, "100", "pr 001 aa", null, 1000, "5569"],
      [null, "101", "PR002AA", "PRV2", -200, "5569.0"],
      [null, "102", "PR003AA", null, 500, "5565"],
      [null, "103", "PR004AA", null, 300, "5534"],
      [null, null, null, null, null, null],
    ]);
    expect(r.map((x) => [x.targa, x.appalto, x.importo, x.ds])).toEqual([["PR001AA", "AMAZON", 1000, null], ["PR002AA", "AMAZON", -200, "PRV2"], ["PR003AA", "GLS", 500, null], ["PR004AA", "ALTRO", 300, null]]);
    expect(meseDaNome("EUROPCAR  NOVEMBRE 2026.xlsx")).toBe("2026-11");
  });
  it("nel mese con la fattura i canoni del noleggiatore lasciano il posto agli importi fatturati", () => {
    const periodi = [
      { station: "PRV1", da: "2026-01-01", a: null, canone: 900, sostitutivo: false, compagnia: "Europcar" },
      { station: "PRV1", da: "2026-01-01", a: null, canone: 500, sostitutivo: false, compagnia: "ALD" },
    ];
    const fatture = [{ mese: "2026-11", fornitore: "Europcar", station: "PRV1", appalto: "AMAZON", importo: 1100 }, { mese: "2026-11", fornitore: "Europcar", station: null, appalto: "AMAZON", importo: 50 }];
    expect(canoniConFatture("2026-11", periodi, fatture, canoniMese)).toEqual({ PRV1: 1600 }); // 500 ALD + 1100 fatturati
    expect(canoniConFatture("2026-10", periodi, fatture, canoniMese)).toEqual({ PRV1: 1400 }); // senza fattura: i canoni
  });
});
