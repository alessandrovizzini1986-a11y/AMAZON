import { describe, expect, it } from "vitest";
import { recapBuste, type RigaRecap } from "@/domain/personale/recapBuste";

const r = (mese: string, gruppo: string, station: string, teste: number, competenze = 0, entrati = 0, usciti = 0): RigaRecap => ({ mese, gruppo, station, teste, competenze, netto: competenze * 0.7, entrati, usciti });
const righe = [r("2030-01", "SIC", "PRV2", 40, 1000, 2, 1), r("2030-02", "SIC", "PRV2", 42, 1100), r("2030-01", "SIC", "PRV1", 50, 2000), r("2030-02", "SIC", "PRV1", 51, 2100, 1), r("2030-01", "STD", "PRV1", 30, 500), r("2030-02", "SIC", "ZZZ9", 3, 10)];

describe("recap dalle buste", () => {
  const s = recapBuste(righe, "SIC", ["PRV1", "PRV2"]);
  it("persone per mese e station, con i totali del mese", () => {
    expect(s.mesi).toEqual(["2030-01", "2030-02"]);
    expect(s.stations).toEqual(["PRV1", "PRV2", "ZZZ9"]);
    expect(s.celle.PRV2["2030-01"]).toMatchObject({ teste: 40, entrati: 2, usciti: 1, competenze: 1000 });
    expect(s.celle.ZZZ9["2030-01"].teste).toBe(0);
    expect(s.totali["2030-01"].teste).toBe(90);
    expect(s.totali["2030-02"]).toMatchObject({ teste: 96, competenze: 3210, entrati: 1 });
  });
  it("media dei mesi", () => {
    expect(s.media.PRV1).toBe(50.5);
    expect(s.mediaTotale).toBe(93);
  });
  it("un gruppo alla volta", () => {
    const t = recapBuste(righe, "STD");
    expect(t.stations).toEqual(["PRV1"]);
    expect(t.totali["2030-01"].teste).toBe(30);
    expect(recapBuste([], "SIC").mesi).toEqual([]);
  });
});
