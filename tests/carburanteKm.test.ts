import { describe, expect, it } from "vitest";
import { carburanteKm, gruppoFatturato, q8FinoAlTaglio, taglioPerDs, type RigaFattura } from "@/domain/fatture/carburanteKm";

const fuel = (ds: string, data: string, km: number): RigaFattura => ({ ds, data, classe: "EXTRA_CARBURANTE", descrizione: "FuelAllowance - Diesel", quantita: km, avere: Math.round(km * 0.216 * 100) / 100 });
const rotta = (ds: string, data: string, n: number, euro: number): RigaFattura => ({ ds, data, classe: "ND_STANDARD", descrizione: "Standard Parcel - Block of 7h 48m", quantita: n, avere: euro });

describe("taglio delle fatture", () => {
  it("arriva al sabato della settimana Amazon dell'ultima riga di carburante", () => {
    // 2030-11-20 è un mercoledì: la settimana finisce sabato 23
    const t = taglioPerDs([fuel("PROVA1", "2030-11-20", 100), fuel("PROVA1", "2030-11-03", 100)], "2030-11", ["PROVA1", "PROVA2"]);
    expect(t).toEqual({ PROVA1: "2030-11-23", PROVA2: null });
  });
  it("non va oltre la fine del mese", () => {
    expect(taglioPerDs([fuel("PROVA1", "2030-11-29", 10)], "2030-11", ["PROVA1"]).PROVA1).toBe("2030-11-30");
  });
  it("ignora righe di altri mesi e righe che non sono km", () => {
    const r = [fuel("PROVA1", "2030-12-01", 10), { ...fuel("PROVA1", "2030-11-28", 0), descrizione: "Modifiche - Carburante" }];
    expect(taglioPerDs(r, "2030-11", ["PROVA1"]).PROVA1).toBeNull();
  });
});

describe("carburante e km", () => {
  const righe = [fuel("PROVA1", "2030-11-05", 1000), fuel("PROVA1", "2030-11-12", 1000), rotta("PROVA1", "2030-11-05", 10, 2800), rotta("PROVA1", "2030-11-28", 5, 1400),
    { ds: "PROVA1", data: "2030-11-06", classe: "EXTRA_PDR", descrizione: "Incentives - Premio di Risultato", quantita: 1, avere: 500 }];
  const q8 = [
    { ds: "PROVA1", giorno: "2030-11-04", litri: 120, euro: 216 },
    { ds: "PROVA1", giorno: "2030-11-14", litri: 130, euro: 234 },
    { ds: "PROVA1", giorno: "2030-11-20", litri: 500, euro: 900 }, // dopo il taglio (16/11): escluso
  ];
  const tel = [{ ds: "PROVA1", targa: "PR000AA", giorno: "2030-11-05", km: 800, litri: 100, fermoSec: 7200 }, { ds: "PROVA1", targa: "PR000AA", giorno: "2030-11-25", km: 800, litri: 100, fermoSec: 0 }];
  const c = carburanteKm("2030-11", righe, q8, tel, { PROVA1: 4 }, ["PROVA1"]);
  const r = c.righe[0];

  it("confronta Q8 e fatture fino allo stesso giorno", () => {
    expect(r.taglio).toBe("2030-11-16");
    expect(r.kmPagati).toBe(2000);
    expect(r.rimborso).toBe(432);
    expect(r.q8Euro).toBe(450);
    expect(r.q8Litri).toBe(250);
    expect(r.differenza).toBe(-18);
  });
  it("calcola costo al km, consumo e pareggio", () => {
    expect(r.euroKmPagato).toBe(0.216);
    expect(r.euroLitro).toBe(1.8);
    expect(r.q8EuroKm).toBe(0.225);
    expect(r.litri100).toBe(12.5);
    expect(r.pareggio100).toBe(12);
    expect(r.motivi[0]).toMatch(/sopra il pareggio/);
  });
  it("dà anche i km con un litro", () => {
    expect(r.kmLitro).toBe(8);
    expect(r.pareggioKmLitro).toBe(8.3);
    expect(r.tel.kmLitro).toBe(8);
    const k = carburanteKm("2030-11", righe, q8, tel, { PROVA1: 4 }, ["PROVA1"], "kml").righe[0];
    expect(k.motivi[0]).toMatch(/Con un litro si fanno 8,0 km pagati, sotto il pareggio di 8,3/);
    expect(k.motivi[1]).toMatch(/fanno davvero 8,0 km con un litro/);
  });
  it("conta il fatturato solo fino al taglio", () => {
    expect(r.fatturato.rotte).toBe(2800);
    expect(r.fatturato.nRotte).toBe(10);
    expect(r.fatturato.premi).toBe(500);
    expect(r.fatturato.carburante).toBe(432);
    expect(r.fatturato.totale).toBe(3732);
    expect(r.kmRotta).toBe(200);
  });
  it("usa la telematica dei soli giorni fatturati", () => {
    expect(r.tel).toMatchObject({ furgoni: 1, flotta: 4, km: 800, litri: 100, consumo100: 12.5, kmLitro: 8, oreFermo: 2 });
    expect(r.motivi.some((m) => /consumo dei mezzi/.test(m))).toBe(true);
  });
  it("divide per settimana Amazon", () => {
    expect(c.settimane.map((w) => w.week)).toEqual([45, 46]);
    expect(c.settimane[0].perDs.PROVA1).toMatchObject({ km: 1000, rimborso: 216, q8: 216, diff: 0 });
  });
  it("senza fatture non confronta", () => {
    const v = carburanteKm("2030-11", [], q8, [], {}, ["PROVA1"]).righe[0];
    expect(v.taglio).toBeNull();
    expect(v.q8Euro).toBe(0);
    expect(v.motivi[0]).toMatch(/non ancora arrivate/);
  });
});

describe("altro", () => {
  it("gruppi del fatturato", () => {
    expect(gruppoFatturato("SD_A")).toBe("rotte");
    expect(gruppoFatturato("EXTRA_INCENTIVI")).toBe("rimborsi");
    expect(gruppoFatturato("EXTRA_ABORT")).toBe("cancellazioni");
    expect(gruppoFatturato("EXTRA_TRAINING")).toBe("altro");
  });
  it("Q8 fino al taglio per il riepilogo dei rimborsi", () => {
    const q = [{ ds: "PROVA1", giorno: "2030-11-02", litri: 0, euro: 10 }, { ds: "PROVA1", giorno: "2030-11-29", litri: 0, euro: 99 }];
    expect(q8FinoAlTaglio(q, { PROVA1: "2030-11-16", PROVA2: null }, "2030-11")).toEqual({ PROVA1: 10, PROVA2: null });
  });
});
