import { describe, expect, it } from "vitest";
import { costoStdPersone, driverPerCf, pacchiPerTarga } from "@/domain/costoPacco/voci";
import { kmPagatiPerRotta } from "@/domain/fatture/kmRotta";

describe("costo per pacco, secondo giro", () => {
  it("STD: la fattura ADIT vince sulle ore; senza fattura ore × tariffe", () => {
    const t = { STANDARD: 20, STR30: 26, SUPP18: 23.6, CTRB_H: 0.5 };
    const x = costoStdPersone(
      [{ meseCompetenza: "2026-10", cf: "PRVMRA", cognome: "PROVA", nome: "MARIO", costo: 2000 }, { meseCompetenza: "2026-10", cf: "PRVMRA", cognome: "PROVA", nome: "MARIO", costo: 150.5 }],
      [{ mese: "2026-10", cf: "PRVMRA", nome: "PROVA MARIO", lavoro: 100, straord: 0, suppl: 0 }, { mese: "2026-11", cf: "PRVMRA", nome: "PROVA MARIO", lavoro: 100, straord: 2, suppl: 1 }],
      t,
    );
    expect(x.find((r) => r.mese === "2026-10")).toMatchObject({ costo: 2150.5, fonte: "fattura", nome: "PROVA MARIO" });
    expect(x.find((r) => r.mese === "2026-11")).toMatchObject({ costo: 100 * 20 + 2 * 26 + 23.6 + 103 * 0.5, fonte: "ore" });
    expect(costoStdPersone([], [{ mese: "2026-11", cf: "X", nome: "X", lavoro: 8, straord: 0, suppl: 0 }], null)).toEqual([]);
  });

  it("codice fiscale → driver solo se nome e driver sono unici", () => {
    const m = driverPerCf([{ cf: "A", nome: "PROVA MARIO" }, { cf: "B", nome: "PROVA LUCA" }, { cf: "C", nome: "Luca Prova" }], [{ transporterId: "T1", nomi: ["Mario Prova"] }, { transporterId: "T2", nomi: ["PROVA LUCA"] }, { transporterId: "T3", nomi: ["PROVA MARIO"] }]);
    expect(m.has("A")).toBe(false); // due driver con lo stesso nome
    expect(m.has("B")).toBe(false); // due persone con lo stesso nome
    expect(driverPerCf([{ cf: "A", nome: "PROVA MARIO" }], [{ transporterId: "T1", nomi: ["Mario Prova", "PROVA MARIO"] }]).get("A")).toBe("T1");
  });

  it("pacchi per furgone: autista della telematica = driver del portale, stesso giorno", () => {
    const m = pacchiPerTarga(
      [{ targa: "PR000VA", giorno: "2026-11-02", autista: "Prova Mario", km: 100 }, { targa: "PR000VA", giorno: "2026-11-03", autista: "Sconosciuto", km: 80 }, { targa: "PR111VA", giorno: "2026-11-02", autista: null, km: 50 }],
      [{ data: "2026-11-02", transporterId: "T1", spediti: 210 }, { data: "2026-11-03", transporterId: "T1", spediti: 190 }],
      new Map([["T1", "MARIO PROVA"]]),
    );
    expect(m.get("PR000VA")).toEqual({ pacchi: 210, giorniAbbinati: 1, kmAbbinati: 100 });
    expect(m.has("PR111VA")).toBe(false);
  });

  it("km pagati per rotta: km FuelAllowance ÷ rotte fatturate, DS accorpate", () => {
    const r = kmPagatiPerRotta([
      { ds: "DVN1", data: "2026-11-02", descrizione: "FuelAllowance", classe: "EXTRA_CARBURANTE", quantita: 1200, avere: 240 },
      { ds: "DVN5", data: "2026-11-02", descrizione: "FuelAllowance", classe: "EXTRA_CARBURANTE", quantita: 300, avere: 60 },
      { ds: "DVN1", data: "2026-11-02", descrizione: "Next Day", classe: "ND_STANDARD", quantita: 10, avere: 0 },
      { ds: "DVN1", data: "2026-11-02", descrizione: "Same Day A", classe: "SD_A", quantita: 2, avere: 0 },
      { ds: "DVN1", data: "2026-11-02", descrizione: "Same Day B", classe: "SD_B", quantita: 3, avere: 0 },
    ], (d) => d.slice(0, 7));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ ds: "DVN1", chiave: "2026-11", km: 1500, rotte: 15, kmPerRotta: 100, euroPerKm: 0.2 });
  });
});

import { riepilogoMese } from "@/domain/costoPacco/voci";
describe("riepilogo del mese e da inizio anno", () => {
  const r = (periodo: string, stazione: string, spediti: number, costo: number, ricavo: number, ok = true, fatt = true) => ({ periodo, stazione, completo: ok, costiCompleti: true, rotteComplete: fatt, spediti, consegnati: spediti, rotte: 1, costo, ricavo, cppSpediti: costo / spediti, ricavoPerPacco: fatt ? ricavo / spediti : null, marginePerPacco: null });
  const righe = [r("2026-09", "TOTALE", 100, 150, 180), r("2026-09", "DER1", 100, 150, 180), r("2026-10", "TOTALE", 100, 170, 200), r("2026-10", "DER1", 100, 170, 200), r("2026-11", "TOTALE", 100, 160, 120, true, false), r("2026-11", "DER1", 100, 160, 120, true, false)];
  it("senza mese prende l'ultimo completo; da inizio anno solo i mesi completi", () => {
    const x = riepilogoMese(righe)!;
    expect(x.mese).toBe("2026-10");
    expect(x.ytd.cpp).toBeCloseTo(1.6);
    expect(x.ytd.marginePerPacco).toBeCloseTo(0.3);
    expect(x.inArrivo).toEqual({ mese: "2026-11", cpp: 1.6, spediti: 100 });
  });
  it("con un mese scelto incompleto: il mese si vede, da inizio anno lo esclude", () => {
    const x = riepilogoMese(righe, "2026-11")!;
    expect(x.completo).toBe(false);
    expect(x.esclusi).toEqual(["2026-11"]);
    expect(x.inclusi).toEqual(["2026-09", "2026-10"]);
  });
});
