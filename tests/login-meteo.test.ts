import { describe, expect, it } from "vitest";
import { copiaValida, daCodice, daRisposta, meteoDiProva, temaDi, urlMeteo } from "@/app/login/meteo/meteo";

describe("meteo della pagina di accesso", () => {
  it("dai codici WMO al meteo della pagina", () => {
    expect([0, 1, 2, 3, 45, 48, 51, 61, 65, 71, 75, 80, 82, 85, 95, 96, 99].map((c) => daCodice(c).tipo)).toEqual(
      ["sole", "sole", "nuvole", "nuvole", "nebbia", "nebbia", "pioggia", "pioggia", "pioggia", "neve", "neve", "pioggia", "pioggia", "neve", "temporale", "grandine", "grandine"]);
  });
  it("legge la risposta di Open-Meteo e la notte", () => {
    expect(daRisposta({ current: { weather_code: 63, is_day: 0, temperature_2m: 7.4, wind_speed_10m: 22 } }, "Bologna")).toMatchObject({ tipo: "pioggia", notte: true, temperatura: 7.4, vento: 22, dove: "Bologna" });
    expect(daRisposta({ error: true }, "Bologna")).toBeNull();
  });
  it("coordinate arrotondate a 2 decimali, mai di più", () => {
    expect(urlMeteo(44.493812, 11.342675)).toContain("latitude=44.49&longitude=11.34");
  });
  it("copia del meteo valida 30 minuti e solo per lo stesso posto", () => {
    expect(copiaValida({ ora: 0, dove: "Bologna" }, "Bologna", 29 * 60_000)).toBe(true);
    expect(copiaValida({ ora: 0, dove: "Bologna" }, "Bologna", 31 * 60_000)).toBe(false);
    expect(copiaValida({ ora: 0, dove: "Bologna" }, "dove sei", 60_000)).toBe(false);
  });
  it("link di prova e tema di luce", () => {
    expect(meteoDiProva("pioggia-notte")).toMatchObject({ tipo: "pioggia", notte: true });
    expect(meteoDiProva("boh")).toBeNull();
    expect(["sole", "nuvole", "pioggia", "grandine", "temporale", "neve", "nebbia", "notte"].map((x) => temaDi(meteoDiProva(x)!))).toEqual(["sole", "nuvole", "pioggia", "pioggia", "pioggia", "neve", "nebbia", "notte"]);
  });
});
