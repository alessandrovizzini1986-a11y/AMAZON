import { describe, expect, it } from "vitest";
import { spiegaMargine } from "@/domain/conto/perche";

const NOMI = { personale: "Personale", mezzi: "Mezzi" };

describe("perché si muove il margine", () => {
  it("i pezzi sommati danno la differenza del margine", () => {
    const s = spiegaMargine("DS1", { ricavi: 100_000, costi: { personale: 60_000, mezzi: 20_000 }, rotte: 400 }, { ricavi: 92_000, costi: { personale: 57_000, mezzi: 19_000 }, rotte: 352 }, NOMI)!;
    expect(s.delta).toBe(-4_000);
    expect(s.pezzi.reduce((a, p) => a + p.effetto, 0)).toBeCloseTo(s.delta, 6);
  });
  it("rotte in calo a costi per rotta uguali: la frase dà la colpa alle rotte", () => {
    const s = spiegaMargine("DS1", { ricavi: 100_000, costi: { personale: 60_000, mezzi: 20_000 }, rotte: 400 }, { ricavi: 88_000, costi: { personale: 52_800, mezzi: 17_600 }, rotte: 352 }, NOMI)!;
    expect(s.frase).toBe("Il margine di DS1 è sceso di 2.400 € perché rotte −12%, da 400 a 352 (−2.400 €), a costo del personale per rotta quasi invariato.");
  });
  it("costo del personale per rotta in salita", () => {
    const s = spiegaMargine("DS1", { ricavi: 100_000, costi: { personale: 60_000 }, rotte: 400 }, { ricavi: 100_000, costi: { personale: 66_000 }, rotte: 400 }, NOMI)!;
    expect(s.pezzi[0].chiave).toBe("personale");
    expect(s.frase).toMatch(/^Il margine di DS1 è sceso di 6.000 € perché personale per rotta \+10% \(−6.000 €\)\.$/);
  });
  it("quello che spinge al contrario non finisce tra i motivi", () => {
    // il margine sale grazie al personale, anche se i mezzi costano di più
    const s = spiegaMargine("DS1", { ricavi: 100_000, costi: { personale: 70_000, mezzi: 10_000 }, rotte: 400 }, { ricavi: 100_000, costi: { personale: 60_000, mezzi: 14_000 }, rotte: 400 }, NOMI)!;
    expect(s.frase).toBe("Il margine di DS1 è salito di 6.000 € perché personale per rotta −14% (+10.000 €). In senso contrario: mezzi per rotta +40% (−4.000 €).");
  });
  it("margine uguale: nessun perché", () => {
    const s = spiegaMargine("DS1", { ricavi: 100_000, costi: { personale: 70_000, mezzi: 10_000 }, rotte: 400 }, { ricavi: 100_000, costi: { personale: 60_000, mezzi: 20_000 }, rotte: 400 }, NOMI)!;
    expect(s.frase).toBe("Il margine di DS1 è rimasto uguale.");
  });
  it("senza rotte non scrive niente", () => {
    expect(spiegaMargine("DS1", { ricavi: 1, costi: {}, rotte: 0 }, { ricavi: 1, costi: {}, rotte: 3 }, NOMI)).toBeNull();
  });
});
