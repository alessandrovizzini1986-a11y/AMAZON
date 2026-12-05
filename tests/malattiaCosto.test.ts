import { describe, expect, it } from "vitest";
import { costoMalattia, meseLavoroDi, quotaTop, tipoVoce } from "@/domain/personale/malattiaCosto";

const r = (matr: string, mesePaga: string, descrizione: string, importo: number, componente = "CARENZA_INTEGR") => ({ mesePaga, matr, dipe: `Persona ${matr}`, station: "DXX1", descrizione, componente, importo });

describe("costo della malattia a carico azienda", () => {
  it("riconosce le voci del payroll", () => {
    expect(tipoVoce("Carenza malattia 100%", "CARENZA_INTEGR")).toBe("CARENZA");
    expect(tipoVoce("Carenza malattia", "CARENZA_INTEGR")).toBe("CARENZA");
    expect(tipoVoce("Carenza malattia 50%", "CARENZA_INTEGR")).toBe("CARENZA_RIDOTTA");
    expect(tipoVoce("Integr.malattia", "CARENZA_INTEGR")).toBe("INTEGRAZIONE");
    expect(tipoVoce("Integr.ricovero", "ALTRO_VOCI")).toBe("INTEGRAZIONE");
    expect(tipoVoce("Carenza infortunio", "CARENZA_INTEGR")).toBe("INFORTUNIO");
    expect(tipoVoce("Integrazione infortunio", "CARENZA_INTEGR")).toBe("INFORTUNIO");
    expect(tipoVoce("INPS-Malattia", "ONERI")).toBeNull();
    expect(tipoVoce("Assenza per malattia", "ASSENZE")).toBeNull();
    expect([meseLavoroDi("2026-10"), meseLavoroDi("2026-01")]).toEqual(["2026-09", "2025-12"]);
  });
  it("tanti eventi brevi costano più di una malattia lunga; giorni di carenza dalla paga del giorno", () => {
    const righe = [
      // A: 4 eventi da 3 giorni (12 giorni di carenza a 70 €), di cui uno ridotto al 50%
      r("A", "2026-10", "Carenza malattia 100%", 630), r("A", "2026-10", "Carenza malattia 50%", 105), r("A", "2026-10", "Assenza per malattia", -840, "ASSENZE"),
      // B: una malattia di 30 giorni: 3 di carenza + integrazione
      r("B", "2026-10", "Carenza malattia 100%", 210), r("B", "2026-10", "Integr.malattia", 300), r("B", "2026-10", "Assenza per malattia", -2100, "ASSENZE"),
      r("C", "2026-10", "Carenza infortunio", 100),
    ];
    const assenze = [{ mese: "2026-09", codice: "A", ggMalattia: 12, eventiMalattia: 4 }, { mese: "2026-09", codice: "B", ggMalattia: 30, eventiMalattia: null }];
    const { persone, perMese } = costoMalattia(righe, assenze, 1.3);
    const [a, b] = [persone.find((p) => p.matr === "A")!, persone.find((p) => p.matr === "B")!];
    expect(a).toMatchObject({ malattia: 735, giorni: 12, ggCarenza: 12, eventi: 4, eventiMin: 4, ripetitore: true, totaleConOneri: 955.5 });
    expect(b).toMatchObject({ malattia: 510, giorni: 30, ggCarenza: 3, eventi: null, eventiMin: 1, ripetitore: false, euroGiorno: 17 });
    expect(persone[0].matr).toBe("A");
    expect(persone.find((p) => p.matr === "C")).toMatchObject({ infortunio: 100, malattia: 0, totaleConOneri: 130 });
    expect(perMese).toEqual([{ mesePaga: "2026-10", meseLavoro: "2026-09", carenza: 840, ridotta: 105, integrazione: 300, infortunio: 100, persone: 3, giorni: 42 }]);
    expect(quotaTop(persone, 0.2)).toBeCloseTo(955.5 / (955.5 + 663 + 130), 3);
  });
});
