import { describe, expect, it } from "vitest";
import { fraseRiconsegne, riconsegneInBreve } from "@/domain/flotta/riconsegne";

const r = (giorno: string, station: string, quantita: number, stato: "DA_FARE" | "FATTO" | "PROBLEMA" = "DA_FARE", tipo: "RESTITUZIONE" | "SPOSTAMENTO" = "RESTITUZIONE") => ({ giorno, station, quantita, stato, tipo, fatti: null });
const OGGI = "2026-12-21";

describe("riconsegne in una riga (titolare 21/12/2026: «la pagina della restituzione non la vedo»)", () => {
  const piano = [r("2026-12-19", "DER2", 4, "FATTO"), r("2026-12-19", "DLO4", 3), r(OGGI, "DER2", 3), r(OGGI, "DER2", 2, "DA_FARE", "SPOSTAMENTO"), r("2026-12-22", "DER2", 2), r("2026-12-22", "DLZ2", 5), r("2026-12-24", "DLO2", 11)];
  it("conta oggi, gli arretrati senza esito e il prossimo giorno; gli spostamenti e le righe già fatte restano fuori", () => {
    expect(riconsegneInBreve(piano, OGGI)).toEqual({ oggi: 3, arretrati: 3, prossimo: { giorno: "2026-12-22", furgoni: 7 }, restano: 24 });
  });
  it("con una station conta solo la sua", () => {
    expect(riconsegneInBreve(piano, OGGI, "DER2")).toEqual({ oggi: 3, arretrati: 0, prossimo: { giorno: "2026-12-22", furgoni: 2 }, restano: 5 });
    expect(riconsegneInBreve(piano, OGGI, "DVN1").restano).toBe(0);
  });
  it("la frase è quella che direbbe chi segue i mezzi; senza niente da restituire non c'è frase", () => {
    expect(fraseRiconsegne(riconsegneInBreve(piano, OGGI))).toBe("Oggi tornano ai noleggiatori 3 furgoni. Di 3 furgoni dei giorni scorsi nessuno ha ancora scritto se sono tornati. Poi martedì 22 dicembre: 7 furgoni.");
    expect(fraseRiconsegne(riconsegneInBreve(piano, "2026-12-23"))).toContain("Il prossimo rientro è giovedì 24 dicembre: 11 furgoni.");
    expect(fraseRiconsegne(riconsegneInBreve([r(OGGI, "DER2", 1)], OGGI))).toBe("Oggi torna ai noleggiatori 1 furgone.");
    expect(fraseRiconsegne(riconsegneInBreve([r("2026-12-19", "DER2", 4, "FATTO")], OGGI))).toBeNull();
    expect(fraseRiconsegne(riconsegneInBreve([], OGGI))).toBeNull();
  });
});
