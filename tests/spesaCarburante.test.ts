import { describe, expect, it } from "vitest";
import { spesaCarburanteMese } from "@/domain/fatture/spesaCarburante";

// dati inventati
const ds = ["DER1", "DER2"];
const fuel = (d: string, data: string) => ({ ds: d, data, classe: "", descrizione: "FuelAllowance", quantita: 0, avere: 0 });
const rif = (d: string, giorno: string, euro: number) => ({ ds: d, giorno, litri: 0, euro });

describe("spesaCarburanteMese: una regola per Rimborsi e Conto economico", () => {
  it("il consuntivo contabile vale per primo, anche con i rifornimenti Q8", () => {
    const s = spesaCarburanteMese({ mese: "2026-03", dsList: ds, consuntivo: [{ mese: "2026-03", voce: "CARBURANTE", ds: "DER1", importo: 100.004 }, { mese: "2026-03", voce: "PEDAGGI", ds: "DER2", importo: 9 }], rifornimenti: [rif("DER1", "2026-03-02", 50)], righeFattura: [], run: null });
    expect(s.fonte).toBe("consuntivo");
    expect(s.perDs).toEqual({ DER1: 100, DER2: 0 });
  });
  it("senza consuntivo: rifornimenti Q8 fino all'ultimo giorno in fattura", () => {
    // ultima FuelAllowance mercoledì 11/03/2026 → taglio al sabato 14/03
    const s = spesaCarburanteMese({ mese: "2026-03", dsList: ds, consuntivo: [], rifornimenti: [rif("DER1", "2026-03-02", 40), rif("DER1", "2026-03-14", 10), rif("DER1", "2026-03-20", 99), rif("DER2", "2026-03-05", 7)], righeFattura: [fuel("DER1", "2026-03-11")], run: { totaliJson: { DER1: 1 }, nomeFile: "q8.xlsx" } });
    expect(s.fonte).toBe("q8-taglio");
    expect(s.perDs).toEqual({ DER1: 50, DER2: null });
  });
  it("senza rifornimenti: l'elaborazione Q8 del mese intero, altrimenti niente", () => {
    const s = spesaCarburanteMese({ mese: "2026-03", dsList: ds, consuntivo: [], rifornimenti: [rif("DER1", "2026-02-02", 40)], righeFattura: [], run: { totaliJson: { DER1: { w1: -20, w2: -5.5 } }, nomeFile: "q8.xlsx" } });
    expect(s.fonte).toBe("q8-mese");
    expect(s.perDs).toEqual({ DER1: 25.5, DER2: 0 });
    const n = spesaCarburanteMese({ mese: "2026-03", dsList: ds, consuntivo: [], rifornimenti: [], righeFattura: [], run: null });
    expect(n.fonte).toBe("nessuna");
    expect(n.perDs).toEqual({ DER1: null, DER2: null });
  });
});
