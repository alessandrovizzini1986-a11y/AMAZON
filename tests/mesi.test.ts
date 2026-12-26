import { describe, it, expect } from "vitest";
import { aMese, etichettaMese, meseDaUsare, meseScritto, meseSpostato, mesiTra, periodoMesi, settimanaScritta } from "@/lib/mesi";

describe("mesi", () => {
  it("etichette in italiano e spostamenti tra anni", () => {
    expect(etichettaMese("2026-10")).toBe("Ottobre 2026");
    expect(meseSpostato("2026-01", -1)).toBe("2025-12");
    expect(meseSpostato("2026-12", 1)).toBe("2027-01");
    expect(mesiTra("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
  it("mesi e settimane come si dicono, dentro una frase", () => {
    expect([meseScritto("2026-11"), aMese("2026-11"), aMese("2026-04")]).toEqual(["novembre 2026", "a novembre 2026", "ad aprile 2026"]);
    expect([settimanaScritta("2026-W52"), settimanaScritta("2027-W01")]).toEqual(["sett. 52", "sett. 1"]);
    expect(settimanaScritta("2026-W52", "2026-12-20", "2026-12-26")).toBe("sett. 52, dal 20 al 26 dicembre");
    expect(settimanaScritta("2027-W01", "2026-12-27", "2027-01-02")).toBe("sett. 1, dal 27 dicembre al 2 gennaio");
    expect(settimanaScritta("2026-W45", "2026-11-01", "2026-11-08")).toBe("sett. 45, dal 1 all'8 novembre");
  });
  it("i mesi contati davvero, con i buchi", () => {
    expect(periodoMesi(["2026-01", "2026-02", "2026-03"])).toBe("gennaio–marzo");
    expect(periodoMesi(["2026-01", "2026-02", "2026-04"], true)).toBe("gen–feb e apr");
    expect(periodoMesi(["2026-01", "2026-03", "2026-05", "2026-06"])).toBe("gennaio, marzo e maggio–giugno");
    expect([periodoMesi(["2026-11"], true), periodoMesi([])]).toEqual(["novembre", ""]);
  });
  it("mese della pagina: indirizzo, poi mese ricordato, poi predefinito", () => {
    expect(meseDaUsare("2026-09", "2026-07", "2026-10")).toBe("2026-09");
    expect(meseDaUsare(undefined, "2026-07", "2026-10")).toBe("2026-07");
    expect(meseDaUsare("2026-13", "x", "2026-10")).toBe("2026-10");
  });
});
