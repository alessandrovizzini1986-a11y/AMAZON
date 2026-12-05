import { describe, expect, it } from "vitest";
import { costoPerRotta, mesiCompleti, perPersona } from "@/domain/personale/costoRotta";

const p = (mesePaga: string, matr: string, componente: string, importo: number) => ({ mesePaga, matr, dipe: `P ${matr}`, station: "DXX1", componente, importo });

describe("costo per rotta", () => {
  it("un mese di lavoro è completo con la sua busta e quella dopo", () => {
    expect(mesiCompleti(["2026-03", "2026-09", "2026-10", "2026-12", "2027-01"])).toEqual(["2026-09", "2026-12"]);
  });
  it("costo del mese = parte fissa della sua busta + parte variabile della busta dopo; le assenze alzano il costo per rotta", () => {
    const payroll = [
      // A: sempre presente. Busta di settembre: base 2000 + ratei 300, oneri 690. Ottobre porta le trasferte di settembre (400, oneri 0 perché esenti? qui 100)
      p("2026-09", "A", "BASE", 2000), p("2026-09", "A", "RATEI_13_14", 300), p("2026-09", "A", "ONERI", 690), p("2026-09", "A", "TRASFERTA", 999),
      p("2026-10", "A", "BASE", 2000), p("2026-10", "A", "TRASFERTA", 400), p("2026-10", "A", "ONERI", 600),
      // B: stessa base, ma a settembre tante malattie: in ottobre carenza 400 e trattenuta delle assenze −500
      p("2026-09", "B", "BASE", 2000), p("2026-09", "B", "RATEI_13_14", 300), p("2026-09", "B", "ONERI", 690),
      p("2026-10", "B", "BASE", 2000), p("2026-10", "B", "CARENZA_INTEGR", 400), p("2026-10", "B", "ASSENZE", -500), p("2026-10", "B", "ONERI", 580),
      // C: dispatcher, escluso
      p("2026-09", "C", "BASE", 2500), p("2026-10", "C", "BASE", 2500),
    ];
    const anagrafica = [{ matricola: "A", mansione: "AUTISTA", pctPt: 0 }, { matricola: "B", mansione: "AUTISTA", pctPt: 0 }, { matricola: "C", mansione: "DISPATCHER", pctPt: 0 }];
    const assenze = [{ mese: "2026-09", codice: "B", ggLavorati: 10, ggMalattia: 8, ggInfortunio: 0, ggAltre: 2 }];
    const lavoro = [{ meseLavoro: "2026-09", codice: "A", oreOrdinarie: 176.4, ggFerie: 1, oreRol: 0, oreExf: 0 }, { meseLavoro: "2026-09", codice: "B", oreOrdinarie: 84, ggFerie: 0, oreRol: 8.4, oreExf: 0 }];
    const { righe, mesi, esclusi } = costoPerRotta({ payroll, lavoro, assenze, anagrafica });
    expect(mesi).toEqual(["2026-09"]);
    expect(esclusi).toBe(1);
    const a = righe.find((r) => r.matr === "A")!, b = righe.find((r) => r.matr === "B")!;
    // A: fisso 2300 + oneri 690×(2300/(2300+999)); variabile di ottobre 400 + oneri 600×(400/2400)
    expect(a.costo).toBeCloseTo(2300 + (690 * 2300) / 3299 + 400 + 100, 1);
    // rotte di A stimate dalle ore: 176,4 ÷ 8,4 (ritmo di B: 84 ÷ 10)
    expect(a).toMatchObject({ rotte: 21, rotteStimate: true, ggAssenze: 0, ggFerieRol: 1, costoAssenze: 0 });
    expect(b).toMatchObject({ rotte: 10, rotteStimate: false, ggAssenze: 10, ggFerieRol: 1 });
    expect(b.costo).toBeCloseTo(2300 + 690 - 100 + (580 * -100) / 1900, 1);
    expect(b.costoRotta! / a.costoRotta!).toBeGreaterThan(1.7);
    expect(b.costoAssenze).toBeCloseTo(b.costo / 2, 1);
    const tot = perPersona([...righe, { ...b, mese: "2026-10" }]).find((r) => r.matr === "B")!;
    expect(tot).toMatchObject({ rotte: 20, ggAssenze: 20 });
  });
});
