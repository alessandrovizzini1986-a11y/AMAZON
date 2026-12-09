import { describe, expect, it } from "vitest";
import { furgoniDisponibili } from "@/domain/flotta/stati";

describe("furgoniDisponibili", () => {
  it("il sostitutivo copre un guasto rimasto «in servizio»: non si somma", () => {
    expect(furgoniDisponibili({ attivi: 81, officina: 0, sostitutivi: 15 })).toBe(81);
  });
  it("se il guasto è segnato in officina, il sostitutivo prende il suo posto", () => {
    expect(furgoniDisponibili({ attivi: 78, officina: 3, sostitutivi: 15 })).toBe(81);
    expect(furgoniDisponibili({ attivi: 80, officina: 4, sostitutivi: 1 })).toBe(81);
  });
  it("senza sostitutivi contano solo quelli in servizio", () => {
    expect(furgoniDisponibili({ attivi: 50, officina: 2, sostitutivi: 0 })).toBe(50);
  });
});
