import { describe, expect, it } from "vitest";
import { avvisiDovuti, chiaveAvviso, scadenzeDeiMezzi, sogliaRaggiunta, testoAvviso } from "@/domain/flotta/scadenze";

describe("scadenze dei mezzi", () => {
  it("soglie: un mese, 2 settimane, 1 settimana, 1 giorno, scaduta", () => {
    expect(sogliaRaggiunta("2026-12-01", "2027-01-15")).toBeNull();
    expect(sogliaRaggiunta("2026-12-01", "2026-12-31")).toBe(30);
    expect(sogliaRaggiunta("2026-12-17", "2026-12-31")).toBe(14);
    expect(sogliaRaggiunta("2026-12-24", "2026-12-31")).toBe(7);
    expect(sogliaRaggiunta("2026-12-30", "2026-12-31")).toBe(1);
    expect(sogliaRaggiunta("2026-12-31", "2026-12-31")).toBe(1);
    expect(sogliaRaggiunta("2027-01-01", "2026-12-31")).toBe(-1);
  });
  it("un avviso per soglia, solo il più recente se si salta un giorno", () => {
    const s = { vehicleId: "v1", targa: "PR000VA", station: "PRV1", tipo: "BOLLO" as const, scadenza: "2026-12-31" };
    expect(avvisiDovuti("2026-12-20", [s], new Set()).map((a) => a.soglia)).toEqual([14]);
    expect(avvisiDovuti("2026-12-20", [s], new Set([chiaveAvviso(s, 14)]))).toEqual([]);
    expect(testoAvviso({ ...s, giorni: 11 })).toBe("Bollo di PR000VA (PRV1) scade tra 11 giorni, il 31/12/2026");
    expect(testoAvviso({ ...s, tipo: "REVISIONE", giorni: -2 })).toBe("Revisione di PR000VA (PRV1) è scaduta il 31/12/2026");
  });
  it("quali scadenze contano: niente dismessi, revisione solo dei mezzi di proprietà", () => {
    const x = { id: "v1", targa: "PR000VA", station: "PRV1", stato: "ATTIVO", proprieta: false, scadenzaBollo: null, prossimaRevisione: "2027-03-01", scadenzaAssicurazione: "2027-02-01" };
    expect(scadenzeDeiMezzi([x]).map((s) => s.tipo)).toEqual(["ASSICURAZIONE"]);
    expect(scadenzeDeiMezzi([{ ...x, proprieta: true }])).toEqual([
      { vehicleId: "v1", targa: "PR000VA", station: "PRV1", tipo: "REVISIONE", scadenza: "2027-03-01" }, { vehicleId: "v1", targa: "PR000VA", station: "PRV1", tipo: "ASSICURAZIONE", scadenza: "2027-02-01" }]);
    expect(scadenzeDeiMezzi([{ ...x, stato: "DISMESSO" }])).toEqual([]);
  });
});
