import { describe, expect, it } from "vitest";
import { rifornimentiConConsuntivo } from "@/domain/fatture/spesaCarburante";

const q8 = [
  { ds: "PRV1", giorno: "2026-01-10", litri: 10, euro: 100 },
  { ds: "PRV1", giorno: "2026-02-10", litri: 10, euro: 200 },
  { ds: "PRV2", giorno: "2026-02-11", litri: 10, euro: 50 },
];
const nuovo = (ds: string, giorno: string, euro: number) => ({ ds, giorno, litri: 0, euro });

describe("rifornimentiConConsuntivo", () => {
  it("nei mesi con il consuntivo vale il costo contabile, al giorno 1", () => {
    const { righe, mesiContabili } = rifornimentiConConsuntivo(q8, [
      { mese: "2026-02", voce: "CARBURANTE", ds: "PRV1", importo: 180 },
      { mese: "2026-02", voce: "CARBURANTE", ds: "PRV2", importo: 70 },
      { mese: "2026-02", voce: "PEDAGGI", ds: "PRV1", importo: 999 },
    ], nuovo);
    expect(mesiContabili).toEqual(["2026-02"]);
    expect(righe.filter((r) => r.giorno.startsWith("2026-02"))).toEqual([nuovo("PRV1", "2026-02-01", 180), nuovo("PRV2", "2026-02-01", 70)]);
    expect(righe.filter((r) => r.giorno.startsWith("2026-01"))).toEqual([q8[0]]);
  });
  it("senza consuntivo restano i rifornimenti Q8", () => {
    expect(rifornimentiConConsuntivo(q8, [], nuovo)).toEqual({ righe: q8, mesiContabili: [] });
  });
});
