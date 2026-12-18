import { describe, expect, it } from "vitest";
import { RIGHE_SOGLIA, RIGHE_VISIBILI, daAccorciare, eRigaTotale, etichettaComando } from "@/domain/tabelleCorte";

describe("tabelle lunghe: le prime righe e «mostra tutte»", () => {
  it("si accorcia solo oltre la soglia: una tabella di 12 mesi o di 17 righe resta intera", () => {
    expect(daAccorciare(12)).toBe(false);
    expect(daAccorciare(17)).toBe(false);
    expect(daAccorciare(RIGHE_SOGLIA)).toBe(false);
    expect(daAccorciare(RIGHE_SOGLIA + 1)).toBe(true);
    expect(RIGHE_VISIBILI).toBeLessThan(RIGHE_SOGLIA);
  });
  it("la riga dei totali in fondo al corpo si riconosce e resta in vista", () => {
    for (const t of ["Totale", "TOTALE Amazon", " Totali", "La più alta", "Il più basso", "In tutto"]) expect(eRigaTotale(t), t).toBe(true);
    for (const t of ["DER1", "Totalmente", "Mario Rossi", ""]) expect(eRigaTotale(t), t).toBe(false);
  });
  it("il pulsante dice quante righe ci sono", () => {
    expect(etichettaComando(12345, false)).toBe("Mostra tutte le 12.345 righe");
    expect(etichettaComando(45, false)).toBe("Mostra tutte le 45 righe");
    expect(etichettaComando(1234, true)).toBe(`Mostra solo le prime ${RIGHE_VISIBILI}`);
  });
});
