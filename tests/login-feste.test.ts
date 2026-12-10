import { describe, expect, it } from "vitest";
import { festaDelGiorno, mascheraVicina, pasqua } from "@/app/login/feste/calendario";

describe("feste della pagina di accesso", () => {
  it("Pasqua giusta negli anni", () => {
    expect([2026, 2027, 2028, 2030].map((a) => pasqua(a).toISOString().slice(0, 10))).toEqual(["2026-04-05", "2027-03-28", "2028-04-16", "2030-04-21"]);
  });
  it("Carnevale, Pasqua e Ferragosto nel 2027", () => {
    const f = (s: string) => festaDelGiorno(new Date(`${s}T12:00:00`));
    // Pasqua 28/3/2027: martedì grasso 9/2, giovedì grasso 4/2
    expect([f("2027-02-03"), f("2027-02-04"), f("2027-02-09"), f("2027-02-10")]).toEqual([null, "carnevale", "carnevale", null]);
    expect([f("2027-03-25"), f("2027-03-26"), f("2027-03-29"), f("2027-03-30")]).toEqual([null, "pasqua", "pasqua", null]);
    expect([f("2027-08-13"), f("2027-08-15"), f("2027-08-17")]).toEqual([null, "ferragosto", null]);
  });
  it("la maschera del posto più vicino", () => {
    expect(mascheraVicina(40.84, 14.25).nome).toBe("Pulcinella");
    expect(mascheraVicina(44.5, 11.3).nome).toBe("Balanzone");
    expect(mascheraVicina(45.44, 12.3).nome).toBe("Pantalone");
    expect(mascheraVicina(38.1, 13.4).nome).toBe("Peppe Nappa");
  });
});
