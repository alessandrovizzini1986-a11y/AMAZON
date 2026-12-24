import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { fraseCostoConto, fraseDistanza, mesiCostoConto, totaleCostoConto, type RigaCostoConto } from "../src/app/(app)/personale-buste/sintesi";

/** Buste paga, scheda Costo dei dipendenti Amazon: in testa il costo del Conto economico, sotto la stima dalle buste (titolare 24/12/2026). Numeri inventati. */
const mese = (m: string, importo: number, fonte: RigaCostoConto["fonte"], senza: string[] = []): RigaCostoConto[] => DS_FATTURATO.filter((d) => !senza.includes(d)).map((ds) => ({ mese: m, ds, importo, fonte }));
const righe = [...mese("2026-09", 1000, "contabilità"), { mese: "2026-09", ds: "", importo: -500, fonte: "contabilità" as const }, ...mese("2026-10", 1000, "consuntivo"), ...mese("2026-11", 1000, "stima"), ...mese("2026-12", 1000, "stima", ["DER1"])];
const stime = [{ mese: "2026-09", stima: 7350 }, { mese: "2026-10", stima: 6300 }, { mese: "2026-11", stima: 7000 }];

describe("Buste paga: il costo del Conto economico e la stima dalle buste", () => {
  const m = mesiCostoConto(righe, stime, "TUTTE");
  it("mese per mese: la somma delle sette station, da dove viene e quanto dista la stima; una riga senza station resta fuori", () => {
    expect(m.map((x) => [x.mese, x.costo, x.fonte, x.stima, x.differenza])).toEqual([["2026-09", 7000, "contabilità", 7350, 350], ["2026-10", 7000, "consuntivo", 6300, -700], ["2026-11", 7000, "stima", 7000, 0], ["2026-12", null, null, null, null]]);
    expect(m[0].pct).toBeCloseTo(5); expect(m[3].mancano).toEqual(["DER1"]); // manca una station: il totale manca, non è più basso
    expect(totaleCostoConto(m)).toEqual({ mesi: ["2026-09", "2026-10", "2026-11"], costo: 21000, stima: 20650 });
    expect(totaleCostoConto([m[3]])).toBeNull();
  });
  it("con una station scelta vale il costo di quella station", () => {
    const d = mesiCostoConto(righe, [{ mese: "2026-12", stima: 900 }], "DLO2");
    expect(d.find((x) => x.mese === "2026-12")).toMatchObject({ costo: 1000, differenza: -100 });
    expect(mesiCostoConto(righe, [], "DER1").find((x) => x.mese === "2026-12")!.costo).toBeNull();
  });
  it("la frase dice il costo e da dove viene; quello che manca o non si legge non è zero", () => {
    expect(fraseCostoConto(m[0], "TUTTE", true)).toBe("A settembre 2026 i dipendenti Amazon sono costati 7.000 €: lo dice la contabilità.");
    expect(fraseCostoConto(m[1], "DER1", true)).toBe("A ottobre 2026 i dipendenti di DER1 sono costati 7.000 €: lo dice il consuntivo, dal report delle paghe.");
    expect(fraseCostoConto(m[2], "TUTTE", true)).toBe("A novembre 2026 i dipendenti Amazon costano circa 7.000 €: è ancora una stima, il consuntivo di quel mese non c'è.");
    expect(fraseCostoConto(m[3], "TUTTE", true)).toBe("Quanto sono costati a dicembre 2026 i dipendenti Amazon il Conto economico non lo sa ancora (manca DER1). Qui sotto c'è la stima dalle buste.");
    expect(fraseCostoConto(null, "TUTTE", false)).toMatch(/non si legge/);
    for (const f of [fraseCostoConto(m[3], "TUTTE", true), fraseCostoConto(null, "TUTTE", false)]) expect(f).not.toContain("€");
  });
  it("quanto distano i due per quel mese", () => {
    expect(fraseDistanza(m[1])).toBe("La stima dalle buste di ottobre 2026 è 6.300 €: 700 € in meno del costo del Conto economico (−10,0%).");
    expect(fraseDistanza(m[0])).toBe("La stima dalle buste di settembre 2026 è 7.350 €: 350 € in più del costo del Conto economico (+5,0%).");
    expect(fraseDistanza(m[2])).toBe("La stima dalle buste di novembre 2026 è uguale al costo del Conto economico. Sono due stime fatte in modo diverso: nessuna delle due è il costo vero.");
    expect(fraseDistanza(m[3])).toBeNull(); expect(fraseDistanza(null)).toBeNull();
  });
  it("solo per i dipendenti Amazon: GLS e somministrati restano com'erano, e una lettura caduta è null", () => {
    const c = readFileSync("src/app/(app)/personale-buste/BusteClient.tsx", "utf8"), p = readFileSync("src/app/(app)/personale-buste/page.tsx", "utf8");
    expect(c).toContain('!gls && g === "SIC" && dati.costoConto !== undefined');
    expect(p).toContain('serve("costo") && !gls ? costoPersonaleAmazon('); expect(p).toContain("{ rilancia: true }"); expect(p).toContain('x.pop === "SIC"');
    // dove in testa c'è il Conto economico la pagina non manda a cercare un altro «costo vero»; per GLS il testo resta quello di prima
    expect(c.match(/costo vero è/g)).toHaveLength(2); expect(c.match(/conConto \? "[iI]l costo è quello del Conto economico, qui sopra\." : "[iI]l costo vero è/g)).toHaveLength(2);
  });
});
