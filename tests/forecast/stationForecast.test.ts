import { describe, expect, it } from "vitest";
import { stationForecast } from "@/domain/forecast/mappa";
import { settimane } from "@/domain/forecast/storico";

describe("forecast", () => {
  it("OTC5 va in DLO5, le altre station restano", () => {
    expect(stationForecast("otc5 ")).toBe("DLO5");
    expect(stationForecast("PRV1")).toBe("PRV1");
  });
  it("giorno della rotta massima con next, cargo bike e same day", () => {
    const g = (data: string, nd: number, ndFurgone: number, sdA: number) => ({ station: "PRV1", data, nd, ndFurgone, swa: 0, swaSimulate: 0, sdA, sdB: 0, sdC: 0 });
    const [w] = settimane([g("2026-12-07", 60, 55, 3), g("2026-12-09", 82, 77, 0), g("2026-12-10", 70, 65, 15)]);
    expect(w.piccoStessoGiorno).toBe(80);
    expect(w.giornoPicco).toEqual({ data: "2026-12-10", next: 65, cargo: 5, same: 15 });
  });
});
