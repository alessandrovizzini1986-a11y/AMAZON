import { describe, expect, it } from "vitest";
import { PEAK_2026, rotteDaFatture, type RotteGiorno } from "@/lib/incentivi-peak";
import {
  applicaCorrezioni, consuntivoFinoA, crDelGiorno, dsIncentivo, fattureIncentivo, portaleUnito, righeServizio, rotteDaForecastInUso, rotteDaGiro,
  dataPortale, rotteDaHarmony, rotteIncentivi, settimaneProvvisorie,
} from "@/domain/incentivi/adattatori";

// Dati inventati: station vere, numeri di fattura e rotte finti.
const r = (data: string, ds: string, linea: "ND" | "SD", rotte: number, fonte: RotteGiorno["fonte"]): RotteGiorno => ({ data, ds, linea, rotte, fonte });

describe("DS della fattura", () => {
  it("DVN5, DVN6 e DLZ3 restano separate; senza DS della fattura vale quella del sito", () => {
    expect([dsIncentivo("DVN1", "DVN5"), dsIncentivo("DLZ2", "DLZ3"), dsIncentivo("DER1", null)]).toEqual(["DVN5", "DLZ3", "DER1"]);
    const s = rotteDaFatture(righeServizio([
      { ds: "DVN1", dsFattura: null, data: "2026-11-02", descrizione: "Standard Parcel - Block of 7 Hours 48 Minutes", quantita: 40 },
      { ds: "DVN1", dsFattura: "DVN5", data: "2026-11-02", descrizione: "Standard Parcel - Block of 7 Hours 48 Minutes", quantita: 6 },
    ]));
    expect(s.rotte.map((x) => [x.ds, x.rotte])).toEqual([["DVN1", 40], ["DVN5", 6]]);
  });
});

describe("fatture incentivo", () => {
  it("somma le righe della stessa fattura; data di emissione solo dai PDF", () => {
    const f = fattureIncentivo([
      { numero: "INV-X-1", ds: "DER1", dsFattura: "DER1", data: "2026-11-01", dataFattura: "2026-11-19", fonte: "PDF", avere: 1000, descrizione: "Incentivo stagionale" },
      { numero: "INV-X-1", ds: "DER1", dsFattura: "DER1", data: "2026-11-01", dataFattura: "2026-11-19", fonte: "PDF", avere: 250.5, descrizione: "Incentivo stagionale" },
      { numero: "INV-X-2", ds: "DVN1", dsFattura: null, data: "2026-10-04", dataFattura: "2026-10-04", fonte: "AGGREGATO", avere: 300, descrizione: "Incentivo stagionale" },
    ]);
    expect(f.map((x) => [x.numero, x.ds, x.importoNetto, x.dataEmissione])).toEqual([["INV-X-2", "DVN1", 300, null], ["INV-X-1", "DER1", 1250.5, "2026-11-19"]]);
  });
});

describe("Harmony e rotte del giro", () => {
  it("Harmony: tipi di servizio → linea; Training escluso; tipo sconosciuto segnalato", () => {
    const h = rotteDaHarmony([
      { data: "2026-12-14", stazione: "DER1", tipoServizio: "Standard Parcel", rotte: 40 },
      { data: "2026-12-14", stazione: "DER1", tipoServizio: "Nursery Route Level 4", rotte: 3 },
      { data: "2026-12-14", stazione: "DER1", tipoServizio: "MFN Pickup - Large Full Van", rotte: 17 },
      { data: "2026-12-14", stazione: "DER1", tipoServizio: "Training Day", rotte: 1 },
      { data: "2026-12-14", stazione: "DER1", tipoServizio: "Servizio Nuovo XYZ", rotte: 2 },
    ]);
    expect(h.rotte).toEqual([r("2026-12-14", "DER1", "ND", 60, "portale")]);
    expect(h.nonRiconosciuti).toEqual(["Servizio Nuovo XYZ"]);
  });
  it("giro: next + MFN = ND, same = SD; Harmony batte il giro per giorno e DS", () => {
    const giro = rotteDaGiro(new Map([["2026-12-14|DER1|next", 50], ["2026-12-14|DER1|mfn", 10], ["2026-12-14|DLO2|same", 30], ["2026-12-14|DLO2|next", 0]]));
    expect(giro.map((x) => [x.ds, x.linea, x.rotte])).toEqual([["DER1", "ND", 60], ["DLO2", "SD", 30]]);
    const u = portaleUnito([r("2026-12-14", "DER1", "ND", 58, "portale")], giro);
    expect(u.map((x) => [x.ds, x.linea, x.rotte])).toEqual([["DER1", "ND", 58], ["DLO2", "SD", 30]]);
  });
});

describe("forecast e consuntivo", () => {
  it("forecast in uso: station fuori perimetro scartate, zeri tolti", () => {
    const f = rotteDaForecastInUso([{ station: "DER1", data: "2026-12-20", routes: 45 }, { station: "DXX9", data: "2026-12-20", routes: 9 }, { station: "DLO4", data: "2026-12-20", routes: 0 }], "ND", PEAK_2026.stazioni);
    expect(f.rotte).toEqual([r("2026-12-20", "DER1", "ND", 45, "forecast")]);
    expect(f.scartate).toEqual(["stazione DXX9 (forecast ND)"]);
  });
  it("consuntivoFinoA = il più piccolo degli ultimi giorni fatturati delle DS con baseline; null se ne manca una", () => {
    const ultimi = { DER1: "2026-12-12", DER2: "2026-12-12", DLO2: "2026-12-05", DLO4: "2026-12-12", DLO5: "2026-12-12", DLZ2: "2026-12-12", DVN1: "2026-12-12", DVN5: "2026-10-17" };
    expect(consuntivoFinoA(ultimi, PEAK_2026)).toBe("2026-12-05");
    expect(consuntivoFinoA({ ...ultimi, DLO2: undefined }, PEAK_2026)).toBeNull();
    // DLZ3 (baseline 0 same day) ha fatture solo ogni tanto: non tira indietro il consuntivo
    expect(consuntivoFinoA({ ...ultimi, DLZ3: "2026-11-13" }, PEAK_2026)).toBe("2026-12-05");
  });
  it("settimane provvisorie dalle fatture in revisione (data di emissione = sabato della settimana servita)", () => {
    expect(settimaneProvvisorie([{ ds: "DER1", data: "12/12/2026", lettaIl: "2026-12-16" }, { ds: "DER1", data: "12/12/2026", lettaIl: "2026-12-16" }, { ds: "DLO2", data: null, lettaIl: "2026-12-16" }])).toEqual([{ ds: "DER1", inizio: "2026-12-06" }]);
    // le date all'americana del portale (dal 22 al 24/12/2026 fermavano la pagina degli incentivi)
    expect(settimaneProvvisorie([{ ds: "DER1", data: "12/19/2026", lettaIl: "2026-12-23" }, { ds: "DLO2", data: "99/99/2026", lettaIl: "2026-12-23" }])).toEqual([{ ds: "DER1", inizio: "2026-12-13" }]);
    expect([["19/12/2026", "2026-12-23"], ["01/02/2027", "2027-01-05"], ["01/09/2027", "2027-01-12"], ["02/01/2027", "2027-02-05"], ["2026-12-19", "2026-12-23"], ["", "2026-12-23"]].map(([d, l]) => dataPortale(d, l)))
      .toEqual(["2026-12-19", "2027-01-02", "2027-01-09", "2027-02-01", "2026-12-19", null]);
  });
});

describe("rotte per il calcolo", () => {
  const ultimoPerDs = { DER1: "2026-12-12", DLO2: "2026-12-05" };
  it("un giorno fatturato resta della fattura (anche a 0); dopo, portale; dopo consuntivoFinoA, forecast dove non c'è altro", () => {
    const rotte = rotteIncentivi({
      fatture: [r("2026-12-07", "DER1", "ND", 40, "fattura")],
      portale: [r("2026-12-08", "DER1", "ND", 99, "portale"), r("2026-12-13", "DER1", "ND", 41, "portale"), r("2026-12-07", "DLO2", "ND", 30, "portale")],
      forecast: [r("2026-12-09", "DER1", "ND", 77, "forecast"), r("2026-12-14", "DER1", "ND", 42, "forecast"), r("2026-12-13", "DER1", "ND", 50, "forecast"), r("2026-12-08", "DLO2", "ND", 31, "forecast")],
      ultimoPerDs, consuntivoFinoA: "2026-12-05", correzioni: [],
    });
    expect(rotte.map((x) => [x.data, x.ds, x.rotte, x.fonte])).toEqual([
      ["2026-12-07", "DER1", 40, "fattura"],
      ["2026-12-07", "DLO2", 30, "portale"],
      ["2026-12-08", "DLO2", 31, "forecast"],
      ["2026-12-13", "DER1", 41, "portale"],
      ["2026-12-14", "DER1", 42, "forecast"],
    ]);
  });
  it("le correzioni a mano vincono e l'ultima conta", () => {
    const c = applicaCorrezioni([r("2026-12-07", "DER1", "ND", 40, "fattura")], [
      { data: "2026-12-07", ds: "DER1", linea: "ND", rotte: 41, creatoIl: "2026-12-16T10:00:00Z" },
      { data: "2026-12-07", ds: "DER1", linea: "ND", rotte: 42, creatoIl: "2026-12-16T11:00:00Z" },
    ]);
    expect(c).toEqual([r("2026-12-07", "DER1", "ND", 42, "manuale")]);
  });
  it("CR: vale l'ultima inserita per giorno, DS e linea", () => {
    expect(crDelGiorno([
      { data: "2026-12-07", ds: "DER1", linea: "ND", cr100: false, creatoIl: "2026-12-16T10:00:00Z" },
      { data: "2026-12-07", ds: "DER1", linea: "ND", cr100: true, creatoIl: "2026-12-16T12:00:00Z" },
      { data: "2026-12-07", ds: "DER1", linea: "XX", cr100: false, creatoIl: "2026-12-16T12:00:00Z" },
    ])).toEqual([{ data: "2026-12-07", ds: "DER1", linea: "ND", cr100: true }]);
  });
});
