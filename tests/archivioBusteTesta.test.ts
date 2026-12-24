import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { diCosaSono, PERSONE_PER_MESE } from "@/app/(app)/personale-buste/archivio/sintesi";

describe("Archivio buste: di cosa sono i numeri in testa", () => {
  it("dice gruppo, station e mese scelti", () => {
    expect(diCosaSono({ q: "", gruppo: "SIC", station: "", mese: "novembre 2026" })).toBe("Dipendenti (SIC), tutte le station, busta di novembre 2026");
    expect(diCosaSono({ q: "", gruppo: "STD", station: "DER2", mese: "ottobre 2026" })).toBe("Somministrati (STD), DER2, busta di ottobre 2026");
  });
  it("con la ricerca dice che i cedolini sono di tutti i mesi", () => {
    expect(diCosaSono({ q: "rossi", gruppo: "SIC", station: "", mese: "novembre 2026" })).toBe("Cedolini trovati cercando «rossi», in tutti i mesi");
  });
  it("la vista per mese ha lo stesso nome nelle pagine che ci portano", () => {
    for (const f of ["src/app/(app)/cruscotto/page.tsx", "src/app/(app)/personale-buste/DopoLeBuste.tsx", "src/lib/riconciliazione.ts"]) expect(fs.readFileSync(f, "utf8"), f).toContain(PERSONE_PER_MESE);
  });
});
