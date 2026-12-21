import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { altriCostiAmazon, MESI_PER_STIMA } from "@/domain/conto/altriCosti";

// Dati inventati. Titolare 21/12/2026: gli «altri costi» della contabilità entrano nel Conto economico di Amazon.
const riga = (mese: string, ds: string, gruppo: string, importo: number) => ({ mese, ds, gruppo, importo });
const cont = [
  riga("2026-01", "DER1", "ALTRO", 100), riga("2026-01", "DER1", "ALTRO", 50), riga("2026-01", "DER2", "FURGONI", 900), riga("2026-01", "", "ALTRO", 999),
  riga("2026-02", "DER1", "ALTRO", 300), riga("2026-02", "DER2", "ALTRO", 30),
  riga("2026-03", "DER1", "PERSONALE_SIC", 5000),
  riga("2026-04", "DER1", "ALTRO", 600),
];

describe("altri costi di Amazon nel Conto economico", () => {
  const di = altriCostiAmazon(cont);
  it("nei mesi con la contabilità vale lei; una DS senza righe ha speso zero, ed è un dato vero", () => {
    expect(di("2026-01", "DER1")).toEqual({ valore: 150, stima: false, mesi: ["2026-01"] });
    expect(di("2026-01", "DER2")).toEqual({ valore: 0, stima: false, mesi: ["2026-01"] });
    expect(di("2026-03", "DER1").valore).toBe(0); // il mese ha la contabilità (il personale), ma nessun altro costo
  });
  it("le righe senza DS non si assegnano a nessuno", () => {
    expect(["DER1", "DER2"].reduce((t, d) => t + (di("2026-01", d).valore ?? 0), 0)).toBe(150);
  });
  it("un mese senza contabilità è una stima dichiarata: la media degli ultimi mesi che ce l'hanno", () => {
    expect(MESI_PER_STIMA).toBe(3);
    expect(di("2026-05", "DER1")).toEqual({ valore: 300, stima: true, mesi: ["2026-02", "2026-03", "2026-04"] }); // (300 + 0 + 600) / 3
    expect(di("2026-06", "DER2")).toEqual({ valore: 10, stima: true, mesi: ["2026-02", "2026-03", "2026-04"] });
  });
  it("prima del primo mese con la contabilità il dato manca: null, non zero", () => {
    expect(di("2025-12", "DER1")).toEqual({ valore: null, stima: false, mesi: [] });
    expect(altriCostiAmazon([])("2026-01", "DER1").valore).toBeNull();
  });
  it("il Conto economico li usa per Amazon e li dichiara tra le stime quando lo sono", () => {
    const dati = readFileSync("src/lib/conto/dati.ts", "utf8");
    expect(dati).toContain("altriCostiAmazon(contAmazon)");
    expect(dati).not.toContain('altri: { valore: null, fonte: "" }');
    expect(dati).toContain("altri costi (media dei mesi con la contabilità)");
    expect(readFileSync("src/lib/conto/perRotta.ts", "utf8")).toContain("riga.costi.altri.valore === null ? {} : { altri: riga.costi.altri.valore }");
  });
});
