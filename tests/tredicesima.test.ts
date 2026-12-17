import { describe, expect, it } from "vitest";
import { esitoTredicesima, mesiAttesi, mesiInForza } from "@/domain/personale/tredicesima";

describe("tredicesima: mesi attesi", () => {
  it("chi c'è tutto l'anno matura 12 mesi", () => {
    expect(mesiInForza(2026, "2019-04-01", null)).toBe(12);
    expect(mesiAttesi(2026, new Date("2019-04-01"), null, 0)).toBe(12);
  });
  it("un mese conta con almeno 15 giorni in forza", () => {
    expect(mesiInForza(2026, "2026-06-16", null)).toBe(7); // giugno: 15 giorni
    expect(mesiInForza(2026, "2026-06-17", null)).toBe(6); // giugno: 14 giorni
    expect(mesiInForza(2026, "2025-01-01", "2026-03-14")).toBe(2);
    expect(mesiInForza(2026, "2025-01-01", "2026-03-15")).toBe(3);
  });
  it("il part-time riduce i mesi come nel cedolino", () => {
    expect(mesiAttesi(2026, "2020-01-01", null, 61.54)).toBe(7.385);
    expect(mesiAttesi(2026, "2020-01-01", null, 80)).toBe(9.6);
    expect(mesiAttesi(2026, "2020-01-01", null, null)).toBe(12);
  });
  it("il confronto non inventa quello che manca", () => {
    expect(esitoTredicesima(12, 12)).toBe("in linea");
    expect(esitoTredicesima(7.385, 7.4)).toBe("in linea");
    expect(esitoTredicesima(8, 12)).toBe("meno mesi");
    expect(esitoTredicesima(10.8, 9.6)).toBe("più mesi");
    expect(esitoTredicesima(null, 12)).toBe("non confrontabile");
    expect(esitoTredicesima(12, null)).toBe("non confrontabile");
  });
});
