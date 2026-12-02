import { describe, it, expect } from "vitest";
import { periodoNatale } from "@/components/natale/periodo";

const d = (a: number, m: number, g: number) => new Date(a, m - 1, g, 12);

describe("addobbi di Natale", () => {
  it("albero dall'8 dicembre al 6 gennaio", () => {
    expect([periodoNatale(d(2026, 12, 7), null), periodoNatale(d(2026, 12, 8), null), periodoNatale(d(2026, 12, 31), null), periodoNatale(d(2027, 1, 6), null)]).toEqual([null, "albero", "albero", "albero"]);
  });
  it("dal 7 gennaio la Befana, una volta sola, entro il 14", () => {
    expect(periodoNatale(d(2027, 1, 7), null)).toBe("befana");
    expect(periodoNatale(d(2027, 1, 10), 2027)).toBeNull();
    expect(periodoNatale(d(2027, 1, 15), null)).toBeNull();
    expect(periodoNatale(d(2027, 1, 7), 2026)).toBe("befana"); // quella dell'anno prima non conta
  });
  it("niente nel resto dell'anno", () => {
    expect([periodoNatale(d(2027, 3, 1), null), periodoNatale(d(2027, 11, 30), null)]).toEqual([null, null]);
  });
});
