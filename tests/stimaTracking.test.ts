import { describe, expect, it } from "vitest";
import { meseTrackingPerStima, stimaSaldo } from "@/domain/personale/confronto";

describe("stima dei saldi con il tracking", () => {
  it("SIC: stesso mese della busta; STD: il mese dopo, anche a cavallo d'anno", () => {
    expect(meseTrackingPerStima("SIC", "2026-11")).toBe("2026-11");
    expect(meseTrackingPerStima("STD", "2026-10")).toBe("2026-11");
    expect(meseTrackingPerStima("STD", "2026-12")).toBe("2027-01");
  });
  it("STD in ore: dal saldo si tolgono le ore godute nel tracking", () => {
    expect(stimaSaldo({ ferieUnita: "ORE", ferieSaldo: 40, rolSaldo: 10, exfestSaldo: null }, { ggFerie: 2, oreFerie: 16, oreRol: 4, oreExf: 8 })).toEqual({ ferie: 24, rol: 6, exfest: null });
  });
});
