import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { backtestPersone, fabbisogno, falsiAllarmi, fattureDal, leve, sogliaAllarme } from "@/domain/personale/fabbisogno";

describe("persone per le rotte", () => {
  it("le rotte in fattura si leggono da un anno prima: il 1° gennaio la risposta non diventa «non so»", () => {
    expect(fattureDal("2027-01-01")).toBe("2026-01-01"); expect(fattureDal("2026-12-24")).toBe("2025-12-01");
    expect(readFileSync("src/lib/personale/fabbisogno.ts", "utf8")).not.toContain("-01-01T00:00:00Z");
  });
  it("necessari, disponibili, rinnovi e mancanza vera", () => {
    const [r] = fabbisogno({ settimane: [{ settimana: "2027-01-10", rotte: 400 }], k: 0.25, inForza: 100, uscite: [
      { giorno: "2026-12-31", gruppo: "STD" }, { giorno: "2026-12-31", gruppo: "STD" }, { giorno: "2027-01-05", gruppo: "SIC" }, { giorno: "2027-02-01", gruppo: "STD" },
    ] });
    expect(r.necessari).toBe(100);
    expect(r.disponibili).toBe(97);
    expect(r.daRinnovare).toBe(2);
    expect(r.rinnoviNecessari).toBe(2);
    expect(r.mancanoConRinnovi).toBe(1);
  });
  it("backtest con le persone per rotta del mese prima, soglia e falsi allarmi", () => {
    const bt = backtestPersone([{ ds: "A", mese: "2026-09", persone: 100, rotteSettimana: 400 }, { ds: "A", mese: "2026-10", persone: 105, rotteSettimana: 440 }]);
    expect(bt).toEqual([{ ds: "A", mese: "2026-10", previste: 110, vere: 105, errore: 5 }]);
    expect(sogliaAllarme([5, -1])).toBe(6);
    expect(sogliaAllarme([])).toBe(3);
    expect(falsiAllarmi(bt, 5)).toBe(1);
    expect(falsiAllarmi(bt, 6)).toBe(0);
  });
  it("leve: prima gli spostamenti (costo zero), poi nuove somministrazioni", () => {
    expect(leve({ mancano: 5.2, costoStdMese: 1500, surplusAltre: [{ ds: "B", persone: 2 }] })).toEqual([
      { leva: "Spostare persone da altre station", persone: 2, costoMese: 0, nota: "in più nella stessa settimana: B 2" },
      { leva: "Nuove somministrazioni", persone: 4, costoMese: 6000, nota: "costo medio di un STD attivo della station" },
    ]);
    expect(leve({ mancano: -3, costoStdMese: 1500, surplusAltre: [] })).toEqual([]);
  });
});
