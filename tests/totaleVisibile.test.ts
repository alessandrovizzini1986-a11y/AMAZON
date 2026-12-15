import { describe, expect, it } from "vitest";
import { coppieTotale, eTotale } from "@/domain/totaleVisibile";

describe("totale sempre visibile", () => {
  it("riconosce la riga del totale", () => {
    expect(eTotale("Totale")).toBe(true);
    expect(eTotale("Totale Amazon")).toBe(true);
    expect(eTotale("TOT. mese")).toBe(true);
    expect(eTotale("DER1")).toBe(false);
  });
  it("abbina i valori alle colonne, anche con celle su più colonne, e salta i vuoti", () => {
    expect(coppieTotale(["Station", "Teste", "Ore", "Costo €"], [{ testo: "Totale", colSpan: 1 }, { testo: "", colSpan: 2 }, { testo: "94.350,00", colSpan: 1 }])).toEqual([{ colonna: "Costo €", valore: "94.350,00" }]);
    expect(coppieTotale(["DS", "Ricavi", "Margine"], [{ testo: "Totale", colSpan: 1 }, { testo: "1.000", colSpan: 1 }, { testo: "—", colSpan: 1 }])).toEqual([{ colonna: "Ricavi", valore: "1.000" }]);
  });
});
