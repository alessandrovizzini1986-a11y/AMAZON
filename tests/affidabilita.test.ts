import { describe, expect, it } from "vitest";
import { affidabilita, intervallo, scomponi, type ErroreMese } from "@/domain/forecast/affidabilita";

const e = (mese: string, ds: string, previsto: number, reale: number): ErroreMese => ({ mese, ds, previsto, reale });

describe("affidabilità del forecast", () => {
  it("errore medio assoluto, scarto con il segno e livello con le soglie dichiarate", () => {
    const a = affidabilita([e("2026-09", "DER1", 102, 100), e("2026-10", "DER1", 98, 100), e("2026-11", "DER1", 104, 100)]);
    const der1 = a.find((x) => x.ds === "DER1")!;
    expect(der1.mae).toBe(2.7);
    expect(der1.scarto).toBe(1.3);
    expect(der1.livello).toBe("alta");
    expect(der1.perche).toContain("2,7%");
  });
  it("con meno di 3 mesi non si giudica", () => {
    const a = affidabilita([e("2026-10", "DLO2", 120, 100), e("2026-11", "DLO2", 80, 100)]);
    expect(a.find((x) => x.ds === "DLO2")!.livello).toBe("nd");
  });
  it("il totale somma le station mese per mese (gli errori opposti si compensano)", () => {
    const a = affidabilita(["09", "10", "11"].flatMap((m) => [e(`2026-${m}`, "A", 110, 100), e(`2026-${m}`, "B", 90, 100)]));
    expect(a.find((x) => x.ds === "A")!.livello).toBe("bassa");
    expect(a.find((x) => x.ds === "Totale")!.mae).toBe(0);
  });
  it("intervallo solo sulla parte prevista; scomposizione dello scostamento che torna", () => {
    expect(intervallo(1000, 2000, 5)).toEqual({ basso: 2900, alto: 3100 });
    expect(intervallo(1000, 2000, null)).toBeNull();
    const s = scomponi({ previsto: 1000, rotte: 10 }, { reale: 1200, rotte: 11 })!;
    expect(s.effettoRotte).toBe(100);
    expect(s.effettoPrezzo).toBe(100);
    expect(s.effettoRotte + s.effettoPrezzo).toBe(s.scostamento);
  });
});
