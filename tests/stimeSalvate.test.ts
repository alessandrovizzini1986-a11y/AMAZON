import { describe, expect, it } from "vitest";
import { MARCA_SIC_MESE } from "@/domain/costi/sic";
import { totaliStime, type TotaleStima } from "@/domain/costi/stimeSalvate";

const r = (mese: string, popolazione: string, creataIl: string, station: string, importo: number, marcata = true): TotaleStima => ({ mese, popolazione, creataIl, station, importo, versioneParametri: marcata ? `${MARCA_SIC_MESE} · parametri` : "parametri" });

describe("totali delle stime salvate, da una lettura sola", () => {
  const righe = [
    r("2026-10", "STD", "2026-11-01T10:00:00.000Z", "DER1", 100), r("2026-10", "STD", "2026-11-02T10:00:00.000Z", "DER1", 120), r("2026-10", "STD", "2026-11-02T10:00:00.000Z", "DVN1", 30), r("2026-10", "STD", "2026-11-01T10:00:00.000Z", "DLO4", 9),
    r("2026-09", "SIC", "2026-10-01T10:00:00.000Z", "DER1", 500, false), r("2026-11", "SIC", "2026-12-01T10:00:00.000Z", "DER1", 700), r("2026-11", "SIC", "2026-12-01T10:00:00.000Z", "DVN5", 70),
  ];
  it("del mese vale l'ultima stima salvata; con una station scelta, l'ultima che la contiene", () => {
    const t = totaliStime(righe);
    expect(t.delMese("2026-10", "STD")).toBe(150);
    expect(t.delMese("2026-12", "STD")).toBeNull();
    expect(totaliStime(righe, ["DVN1", "DVN5", "DVN6"]).delMese("2026-10", "STD")).toBe(30);
    expect(totaliStime(righe, ["DLO4"]).delMese("2026-10", "STD")).toBe(9);
    expect(totaliStime(righe, ["DLO4"]).mesi).toEqual(["2026-10"]);
  });
  it("busta SIC pagata nel mese: la stima con la regola nuova, altrimenti quella vecchia del mese prima", () => {
    const t = totaliStime(righe);
    expect(t.sicPagataNel("2026-11")).toBe(770);
    expect(t.sicPagataNel("2026-10")).toBe(500); // salvata a settembre con la regola di prima = busta di ottobre
    expect(t.sicPagataNel("2026-12")).toBeNull(); // quella di novembre ha la regola nuova: è la busta di novembre, non di dicembre
    expect(t.sicPagataNel("2026-01")).toBeNull();
    expect(totaliStime(righe, ["DVN1", "DVN5", "DVN6"]).sicPagataNel("2026-11")).toBe(70);
  });
});
