import { describe, expect, it } from "vitest";
import { confrontoSettimane, versoStation } from "@/domain/forecast/confrontoSettimane";
import { confronta, prevedi, type Backtest } from "@/domain/forecast/previsione";
import { addGiorni } from "@/domain/forecast/settimane";
import type { Calibrazione, RigaCalibrazione } from "@/domain/forecast/tariffe";

const r = (ds: string, settimana: string, previsto: number, reale: number): Backtest => ({ ds, settimana, week: 1, previsto, reale, erroreTot: 0, rottePreviste: 0, rotteFatturate: 0, erroreRotte: 0 });
const w = (i: number) => addGiorni("2026-09-06", 7 * i);

describe("«Ci abbiamo preso?»", () => {
  it("guarda le ultime dodici settimane, con il segno giusto, e trova la più sbagliata", () => {
    const c = confrontoSettimane([r("DER1", addGiorni("2026-09-06", -7), 100, 500), ...Array.from({ length: 12 }, (_, i) => r("DER1", w(i), 100, i === 3 ? 90 : 101))], null)!;
    expect(c.settimane).toHaveLength(12);
    expect([c.previsto, c.fatturato, c.diff]).toEqual([1200, 1201, 1]);
    expect([c.peggiore.settimana, c.peggiore.diff]).toEqual([w(3), -10]);
    expect(c.medio).toBeCloseTo((11 * 1 + 10) / 12);
    expect(c.giudizio).toBe("si");
    expect(c.fascia!.su).toBe(13);
    expect(c.fascia!.da).toBeCloseTo(1.01);
  });
  it("station per station: chi sbaglia di più davanti, e gli errori opposti si compensano solo nel totale", () => {
    const c = confrontoSettimane([0, 1, 2].flatMap((i) => [r("DER1", w(i), 100, 110), r("DLO2", w(i), 100, 90), r("DVN1", w(i), 100, 100)]), null)!;
    expect(c.medio).toBe(0);
    expect(c.station.map((x) => x.ds)).toEqual(["DER1", "DLO2", "DVN1"]);
    expect(versoStation(c.station[0])).toBe("entra di più: 3 volte su 3");
    expect(versoStation(c.station[1])).toBe("entra di meno: 3 volte su 3");
    expect(c.fascia).toBeNull(); // tre settimane non bastano per una forchetta
    expect(confrontoSettimane([r("DER1", w(0), 100, 80)], "DER1")!.giudizio).toBe("no");
    expect(confrontoSettimane([], null)).toBeNull();
  });
  it("le rotte previste si contano come in fattura: B e C dello stesso giorno le fa un furgone solo", () => {
    const cal = { tariffe: [], extraPerRotta: {}, extra: [], sdMedia: {}, settimane: {}, nonPreviste: [] } as unknown as Calibrazione;
    const t = ["ND_STD", "SD_A", "SD_B", "SD_C"].map((classe) => ({ ds: "DLO2", classe, rotte: 1, tariffa: 100, avere: 100 }));
    (cal as { tariffe: unknown }).tariffe = t;
    const righe = [["ND_STD", 10], ["SD_A", 2], ["SD_B", 5], ["SD_C", 4]] as const;
    const p = prevedi(righe.map(([classe, routes]) => ({ data: "2026-09-07", station: "DLO2", classe, routes })), cal);
    expect(p[0].rotteSD).toBe(11);
    expect(p[0].rotteContate).toBe(17);
    const [x] = confronta(p, righe.map(([classe, quantita]) => ({ ds: "DLO2", data: "2026-09-07", classe, quantita, avere: 1 })) as unknown as RigaCalibrazione[]);
    expect([x.rottePreviste, x.rotteFatturate, x.erroreRotte]).toEqual([17, 17, 0]);
  });
});
