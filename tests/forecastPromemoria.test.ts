import { describe, expect, it } from "vitest";
import { PASSI_FORECAST, promemoriaForecast } from "@/domain/forecast/promemoria";

describe("promemoria forecast del venerdì", () => {
  it("solo il venerdì (ora di Roma), con i nomi della settimana dopo", () => {
    expect(promemoriaForecast(new Date("2026-12-03T10:00:00Z"))).toBeNull(); // giovedì
    const p = promemoriaForecast(new Date("2026-12-04T07:00:00Z"))!; // venerdì
    expect([p.settimana, p.next, p.same, p.anno]).toEqual([50, "PROF_50_next", "PROF_50_same", 2026]);
    expect(promemoriaForecast(new Date("2026-11-20T09:00:00Z"))!.next).toBe("PROF_48_next");
    expect(p.testo).toContain("settimana 50");
    expect(p.testo).toContain("PROF_50_next e PROF_50_same");
    // nell'avviso solo cosa fare: il resto sta nella pagina, in «Come si fa»
    expect(p.testo.length).toBeLessThan(200);
    const passi = PASSI_FORECAST.join(" ");
    for (const x of ["[DSP Forecast] Next Day", "[DSP Forecast] Sub Same Day", "13 settimane", "passcode", "SharePoint"]) expect(passi).toContain(x);
  });
  it("a cavallo d'anno la cartella è quella dell'anno della settimana", () => {
    const p = promemoriaForecast(new Date("2027-01-01T08:00:00Z"))!;
    expect([p.settimana, p.anno, p.next]).toEqual([1, 2027, "PROF_1_next"]);
  });
  it("notte tra giovedì e venerdì: alle 2 di Roma è già venerdì", () => {
    expect(promemoriaForecast(new Date("2026-12-04T01:15:00Z"))?.settimana).toBe(50);
  });
});
