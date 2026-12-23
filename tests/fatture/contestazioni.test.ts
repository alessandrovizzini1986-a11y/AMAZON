import { describe, expect, it } from "vitest";
import { blocchiDaFattura, bloccoScritto, erroreContestazione, fraseBlocchi, perBlocco, sommaAperte } from "@/domain/fatture/contestazioni";

const buona = { ds: "DER1", giorno: "2026-12-17", titolo: "Sei rotte con il blocco sbagliato", cosa: "Sei rotte fatturate corte invece che lunghe.", testo: "Chiediamo la correzione di sei rotte.", importo: 100, chiestaDa: null };
const DS = ["DER1", "DER2"];

describe("contestazioni segnate a mano", () => {
  it("scrive la durata del blocco come la dice chi lavora", () => {
    expect(bloccoScritto(348)).toBe("5h48");
    expect(bloccoScritto(540)).toBe("9h");
    expect(bloccoScritto(468)).toBe("7h48");
    expect(bloccoScritto(245)).toBe("4h05");
    expect(bloccoScritto(null)).toBe("durata non scritta");
  });

  it("somma le rotte per durata, dal blocco più lungo, e non perde rotte", () => {
    const righe = [{ minuti: 468, rotte: 36 }, { minuti: 348, rotte: 7 }, { minuti: 540, rotte: 4 }, { minuti: 468, rotte: 3 }, { minuti: null, rotte: 1 }];
    const r = perBlocco(righe);
    expect(r).toEqual([{ minuti: 540, rotte: 4 }, { minuti: 468, rotte: 39 }, { minuti: 348, rotte: 7 }, { minuti: null, rotte: 1 }]);
    expect(r.reduce((a, x) => a + x.rotte, 0)).toBe(righe.reduce((a, x) => a + x.rotte, 0));
    expect(fraseBlocchi(righe)).toBe("4 da 9h · 39 da 7h48 · 7 da 5h48 · 1 da durata non scritta");
  });

  it("legge la durata dalla voce della fattura", () => {
    expect(perBlocco(blocchiDaFattura([
      { descrizione: "Standard Parcel - Block of 5 Hours 48 Minutes", quantita: 7 },
      { descrizione: "Nursery Route Level 4 - Block of 9 Hours", quantita: 3 },
      { descrizione: "Standard Parcel - Block of 9 Hours", quantita: 4 },
    ]))).toEqual([{ minuti: 540, rotte: 7 }, { minuti: 348, rotte: 7 }]);
  });

  it("non salva una contestazione a cui manca qualcosa", () => {
    expect(erroreContestazione(buona, DS, "2026-12-23")).toBeNull();
    expect(erroreContestazione({ ...buona, importo: null }, DS, "2026-12-23")).toBeNull();
    expect(erroreContestazione({ ...buona, ds: "GLS" }, DS, "2026-12-23")).toMatch(/station/);
    expect(erroreContestazione({ ...buona, giorno: "17/12/2026" }, DS, "2026-12-23")).toMatch(/giorno/);
    expect(erroreContestazione({ ...buona, giorno: "2026-12-24" }, DS, "2026-12-23")).toMatch(/futuro/);
    expect(erroreContestazione({ ...buona, titolo: "  " }, DS, "2026-12-23")).not.toBeNull();
    expect(erroreContestazione({ ...buona, cosa: "boh" }, DS, "2026-12-23")).not.toBeNull();
    expect(erroreContestazione({ ...buona, testo: "" }, DS, "2026-12-23")).not.toBeNull();
    expect(erroreContestazione({ ...buona, importo: 0 }, DS, "2026-12-23")).toMatch(/importo/);
  });

  it("somma solo gli importi scritti: una senza importo si conta, non vale zero", () => {
    expect(sommaAperte([{ importo: 100.1 }, { importo: null }, { importo: 20.25 }])).toEqual({ euro: 120.35, senzaImporto: 1 });
    expect(sommaAperte([])).toEqual({ euro: 0, senzaImporto: 0 });
  });
});
