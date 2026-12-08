import { describe, expect, it } from "vitest";
import { mezziPerMese } from "@/domain/conto/mezziMese";

describe("mezziPerMese: contabilità dove il mese c'è, altrimenti canoni", () => {
  it("sceglie la fonte mese per mese", () => {
    const r = mezziPerMese(
      [{ mese: "2026-01", ds: "PRV1", gruppo: "FURGONI", importo: 50 }, { mese: "2026-01", ds: "PRV1", gruppo: "DANNI", importo: 5 }, { mese: "2026-01", ds: "PRV1", gruppo: "CARBURANTE", importo: 99 }],
      [{ mese: "2026-01", ds: "PRV1", importo: 40 }, { mese: "2026-02", ds: "PRV1", importo: 41 }],
    );
    expect(r).toEqual([
      { mese: "2026-01", ds: "PRV1", importo: 50, certo: true },
      { mese: "2026-01", ds: "PRV1", importo: 5, certo: true },
      { mese: "2026-02", ds: "PRV1", importo: 41 },
    ]);
  });
});
