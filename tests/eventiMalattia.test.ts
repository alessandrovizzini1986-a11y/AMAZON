import { describe, expect, it } from "vitest";
import { eMalattia, eventiMalattia, type GiornoLul } from "@/domain/personale/eventiMalattia";

const g = (n: number, ore = 0, ...cod: string[]): GiornoLul => ({ g: n, ore, giust: cod.map((c) => [c, 8]) });

describe("eventi di malattia dal calendario", () => {
  it("giorni di fila sono un evento, anche con il riposo in mezzo", () => {
    expect(eventiMalattia([g(1, 8), g(2, 0, "MA"), g(3, 0, "MA"), g(4), g(5), g(6, 0, "MA"), g(7, 8)])).toEqual({ eventi: 1, giorni: 3 });
  });
  it("un giorno lavorato o un'altra assenza spezzano l'evento", () => {
    expect(eventiMalattia([g(1, 0, "MA"), g(2, 8), g(3, 0, "MA"), g(4, 0, "FE"), g(5, 0, "MAL")])).toEqual({ eventi: 3, giorni: 3 });
  });
  it("mese senza malattia e codici", () => {
    expect(eventiMalattia([g(1, 8), g(2, 0, "FE")])).toEqual({ eventi: 0, giorni: 0 });
    expect(eMalattia("MA")).toBe(true);
    expect(eMalattia("MAL")).toBe(true);
    expect(eMalattia("MAT")).toBe(false);
    expect(eMalattia("MF")).toBe(false);
  });
});
