import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { impacchetta, spacchetta } from "@/domain/forecast/impacchetta";

describe("letture del forecast in cache", () => {
  const righe = [
    { chiave: ["f1", "DER1", "CYCLE_1", "ND_STANDARD"], data: "2026-03-28", valori: [10, 12345] },
    { chiave: ["f1", "DER1", "CYCLE_1", "ND_STANDARD"], data: "2026-03-30", valori: [0, -250] }, // il cambio dell'ora in mezzo
    { chiave: ["f1", 'DER1","x', "", "ND|STANDARD"], data: "2026-01-01", valori: [1, 2] }, // niente separatori che si confondono
    { chiave: ["f2", "DLO2", "CYCLE_1", "ND_STANDARD"], data: "2026-03-28", valori: [7, 1] },
  ];
  it("impacchettare e spacchettare ridà le stesse righe, in fila per giorno, anche passando da JSON", () => {
    const dopo = spacchetta(JSON.parse(JSON.stringify(impacchetta(righe, 2))));
    expect(dopo).toHaveLength(4);
    expect(dopo).toEqual(expect.arrayContaining(righe));
    expect(dopo.map((r) => r.data)).toEqual(["2026-01-01", "2026-03-28", "2026-03-28", "2026-03-30"]);
    expect(spacchetta(impacchetta([], 1))).toEqual([]);
  });
  it("la forma corta resta lontana dai 2 MB della cache con le righe di un anno di forecast", () => {
    const tante = Array.from({ length: 50_000 }, (_, i) => ({ chiave: [`file-${i % 90}-abcdefghijklmno`, `DS${i % 10}`, "CYCLE_SD_A", `ND_${i % 4}`], data: new Date(Date.UTC(2026, 0, 1 + (i % 365))).toISOString().slice(0, 10), valori: [i % 90] }));
    expect(JSON.stringify({ body: JSON.stringify(impacchetta(tante, 1)) }).length).toBeLessThan(1_000_000);
  });
  it("Forecast e Storico passano dalla lettura sommata, mai dalle righe intere", () => {
    for (const f of ["dati.ts", "storico/dati.ts"]) {
      const s = readFileSync(`src/app/(app)/fatture-amazon/forecast/${f}`, "utf8");
      expect(s).not.toMatch(/(forecastRoute|amazonInvoiceLine)\.findMany/);
      expect(s).toContain("lettureForecast(");
    }
    // un forecast caricato a metà (file creato, righe ancora in arrivo) non deve restare in cache
    expect(readFileSync("src/lib/versioneDati.ts", "utf8")).toContain('count(*) from "ForecastRoute"');
  });
});
