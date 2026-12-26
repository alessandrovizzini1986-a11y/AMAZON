import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { diCosaSono, fraseSenzaBuste } from "@/app/(app)/personale-buste/archivio/sintesi";
import { PERSONE_PER_MESE } from "@/domain/personale/recapBuste";

describe("Archivio buste: di cosa sono i numeri in testa", () => {
  it("dice gruppo, station e mese scelti", () => {
    expect(diCosaSono({ q: "", gruppo: "SIC", station: "", mese: "novembre 2026" })).toBe("Dipendenti (SIC), tutte le station, busta di novembre 2026");
    expect(diCosaSono({ q: "", gruppo: "STD", station: "DER2", mese: "ottobre 2026" })).toBe("Somministrati (STD), DER2, busta di ottobre 2026");
  });
  it("con la ricerca dice che i cedolini sono di tutti i mesi", () => {
    expect(diCosaSono({ q: "rossi", gruppo: "SIC", station: "", mese: "novembre 2026" })).toBe("Cedolini trovati cercando «rossi», in tutti i mesi");
  });
  it("la vista per mese ha lo stesso nome nelle pagine che ci portano", () => {
    for (const f of ["src/app/(app)/cruscotto/page.tsx", "src/app/(app)/personale-buste/DopoLeBuste.tsx", "src/lib/riconciliazione.ts"]) {
      const s = fs.readFileSync(f, "utf8");
      expect(s, f).toContain("PERSONE_PER_MESE");
      expect(s, f).not.toMatch(/\bRecap\b|recap mese per mese/);
    }
    expect(PERSONE_PER_MESE).toBe("Persone in busta, mese per mese");
  });
  it("se manca la station scelta lo dice con il suo nome, con i mesi che ci sono", () => {
    const mesi = [["2026-09", "SIC", "GLS"], ["2026-10", "SIC", "GLS"], ["2026-10", "SIC", "DER1"], ["2026-11", "SIC", "DER1"], ["2026-11", "STD", "DER1"]].map(([meseBusta, gruppo, station]) => ({ meseBusta, gruppo, station }));
    expect(fraseSenzaBuste({ mese: "2026-11", gruppo: "SIC", station: "GLS", mesi })).toBe("Per novembre 2026 non ci sono cedolini dei dipendenti di GLS. Ci sono per: settembre, ottobre.");
    expect(fraseSenzaBuste({ mese: "2026-11", gruppo: "STD", station: "GLS", mesi })).toBe("Per novembre 2026 non ci sono cedolini dei somministrati di GLS. Non ce ne sono per nessun mese.");
    expect(fraseSenzaBuste({ mese: "2027-01", gruppo: "SIC", station: "", mesi })).toBe("Per gennaio 2027 non ci sono cedolini dei dipendenti. Ci sono per: settembre 2026, ottobre 2026, novembre 2026.");
  });
});
