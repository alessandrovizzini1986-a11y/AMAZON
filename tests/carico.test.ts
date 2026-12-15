import { describe, expect, it } from "vitest";
import { carico } from "@/domain/carico";

describe("carico delle scadenze", () => {
  it("conta per settimana e tipo, e segna il collo di bottiglia", () => {
    const sett = ["2026-12-13", "2026-12-20", "2026-12-27", "2027-01-03"];
    const ev = [
      ...Array.from({ length: 30 }, () => ({ giorno: "2026-12-31", tipo: "std" as const })),
      { giorno: "2026-12-14", tipo: "mezzi" as const }, { giorno: "2026-12-21", tipo: "compliance" as const }, { giorno: "2027-01-05", tipo: "sic" as const },
    ];
    const r = carico(ev, sett);
    expect(r.map((x) => x.totale)).toEqual([1, 1, 30, 1]);
    expect(r.map((x) => x.collo)).toEqual([false, false, true, false]);
    expect(r[2].perTipo.std).toBe(30);
  });
});
