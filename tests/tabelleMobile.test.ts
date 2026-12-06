import { describe, expect, it } from "vitest";
import { etichetteColonne } from "@/domain/tabelleMobile";

describe("etichette delle colonne per le tabelle su telefono", () => {
  it("intestazione semplice", () => {
    expect(etichetteColonne([[{ testo: "Targa" }, { testo: " Stato " }]])).toEqual(["Targa", "Stato"]);
  });
  it("gruppi su due righe, con celle unite in verticale e in orizzontale", () => {
    const e = etichetteColonne([
      [{ testo: "DS", rowSpan: 2 }, { testo: "Capacità", colSpan: 2 }, { testo: "Rotte", colSpan: 2 }],
      [{ testo: "Furgoni" }, { testo: "SIC" }, { testo: "2026" }, { testo: "Forecast" }],
    ]);
    expect(e).toEqual(["DS", "Capacità · Furgoni", "Capacità · SIC", "Rotte · 2026", "Rotte · Forecast"]);
  });
  it("cella vuota sopra e gruppo che si ripete", () => {
    expect(etichetteColonne([[{ testo: "" }, { testo: "Costo", colSpan: 2 }], [{ testo: "Mese" }, { testo: "costo" }, { testo: "rimb." }]])).toEqual(["Mese", "Costo · costo", "Costo · rimb."]);
  });
  it("senza intestazione non dà etichette", () => {
    expect(etichetteColonne([])).toEqual([]);
  });
});
