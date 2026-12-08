import { describe, expect, it } from "vitest";
import { inForzaAl, inForzaPerStation } from "@/domain/personale/organico";

// dati inventati
const al = new Date("2026-12-08T00:00:00Z");
const p = (station: string, cess: string | null) => ({ station, dataCessazione: cess ? new Date(`${cess}T00:00:00Z`) : null });

describe("SIC in forza: una regola per Cruscotto e incroci dell'organico", () => {
  it("in forza = senza cessazione o con la cessazione dopo la data", () => {
    expect(inForzaAl(p("A", null), al)).toBe(true);
    expect(inForzaAl(p("A", "2026-12-08"), al)).toBe(false);
    expect(inForzaAl(p("A", "2026-12-09"), al)).toBe(true);
  });
  it("conta per station, anche accorpando", () => {
    const org = [p("A", null), p("A5", null), p("A", "2026-01-01"), p("B", "2027-01-31")];
    expect(inForzaPerStation(org, al)).toEqual({ A: 1, A5: 1, B: 1 });
    expect(inForzaPerStation(org, al, (s) => (s === "A5" ? "A" : s))).toEqual({ A: 2, B: 1 });
  });
});
