import { describe, expect, it } from "vitest";
import { cinqueDelMese, cinqueDelPeriodo, mesiPerPacco, pacchiPerMese } from "@/domain/gls/perPacco";
import { perRotta, periodo, type MeseCosti } from "@/domain/conto/perRotta";

const mese = (m: string, x: Partial<MeseCosti> = {}): MeseCosti => ({
  mese: m, rotte: 1000, intero: true, ricavi: 120_000, costi: { personale: 60_000, furgoni: 20_000, carburante: 10_000, pedaggi: 2_000, parcheggi: 0, altri: 8_000 },
  elettriche: 100, normali: 900, mancanti: [], stime: [], ...x,
});

describe("costo per pacco di GLS", () => {
  it("i pacchi del mese sono la somma dei giorni del mandato", () => {
    const p = pacchiPerMese([
      { data: "2026-10-01", affidate: 100, consegnate: 90, ritiriFatti: 10 }, { data: "2026-10-02", affidate: 50, consegnate: 45, ritiriFatti: 5 },
      { data: "2026-11-03", affidate: 30, consegnate: 30, ritiriFatti: 0 },
    ]);
    expect(p).toEqual([{ mese: "2026-10", affidati: 150, consegnati: 135, ritiri: 15 }, { mese: "2026-11", affidati: 30, consegnati: 30, ritiri: 0 }]);
  });

  it("i cinque numeri di un mese: stessi costi, due divisori; il consegnato costa di più dell'affidato", () => {
    const c = cinqueDelMese(mese("2026-10"), { mese: "2026-10", affidati: 50_000, consegnati: 40_000, ritiri: 3_000 })!;
    expect(c.costoAffidato).toBe(2); expect(c.costoConsegnato).toBe(2.5);
    expect(c.ricavoAffidato).toBe(2.4); expect(c.ricavoConsegnato).toBe(3);
    expect(c.margine).toBe(0.5); expect(c.marginePct).toBe(16.7); expect(c.consegnatoPct).toBe(80);
    // prova del nove: costo per pacco × pacchi = il costo del mese, con tutti e due i divisori
    expect(c.costoAffidato! * c.affidati).toBe(100_000); expect(c.costoConsegnato! * c.consegnati).toBe(100_000);
  });

  it("le voci per pacco sommano al costo per pacco, come per le rotte", () => {
    const [m] = mesiPerPacco([mese("2026-10")], [{ mese: "2026-10", affidati: 50_000, consegnati: 40_000, ritiri: 0 }], "consegnati");
    const x = perRotta(m);
    expect(Object.values(x.voci).reduce((t: number, v) => t + (v ?? 0), 0)).toBeCloseTo(x.totale!, 2);
    expect(x.carburanteNormale).toBeNull(); expect(x.elettricitaElettrica).toBeNull();
  });

  it("mancante non è zero: senza mandato, con una voce che manca o con il mese a metà il costo per pacco non si dice", () => {
    const p = { mese: "2026-10", affidati: 50_000, consegnati: 40_000, ritiri: 0 };
    expect(cinqueDelMese(mese("2026-10"), undefined)).toBeNull();
    expect(cinqueDelMese(mese("2026-10"), { ...p, consegnati: 0 })).toBeNull();
    expect(cinqueDelMese(mese("2026-10", { costi: { personale: null, furgoni: 1, carburante: 1, pedaggi: 1, parcheggi: 0 }, mancanti: ["personale"] }), p)).toBeNull();
    expect(cinqueDelMese(mese("2026-10", { intero: false }), p)).toBeNull();
    // i ricavi possono mancare: il costo si dice lo stesso, il margine no
    const senza = cinqueDelMese(mese("2026-10", { ricavi: null }), p)!;
    expect(senza.costoConsegnato).toBe(2.5); expect(senza.ricavoConsegnato).toBeNull(); expect(senza.margine).toBeNull(); expect(senza.marginePct).toBeNull();
  });

  it("il periodo è costi sommati ÷ pacchi sommati (non la media delle medie) e conta solo i mesi buoni", () => {
    const mesi = [mese("2026-09"), mese("2026-10", { costi: { personale: 120_000, furgoni: 40_000, carburante: 20_000, pedaggi: 4_000, parcheggi: 0, altri: 16_000 }, ricavi: 240_000 }), mese("2026-11", { intero: false })];
    const pacchi = [{ mese: "2026-09", affidati: 50_000, consegnati: 40_000, ritiri: 0 }, { mese: "2026-10", affidati: 150_000, consegnati: 120_000, ritiri: 0 }, { mese: "2026-11", affidati: 10_000, consegnati: 9_000, ritiri: 0 }];
    const c = cinqueDelPeriodo(mesi, pacchi)!;
    expect(c.mesi).toEqual(["2026-09", "2026-10"]);
    expect(c.affidati).toBe(200_000); expect(c.consegnati).toBe(160_000);
    expect(c.costoAffidato).toBe(1.5); // 300.000 ÷ 200.000; la media delle medie darebbe (2 + 1,33) ÷ 2
    expect(c.costoConsegnato).toBe(1.88);
    expect(c.ricavoConsegnato).toBe(2.25); expect(c.marginePct).toBe(16.7);
    // gli stessi mesi del costo per rotta sono buoni anche qui
    expect(periodo(mesi).mesi).toEqual(c.mesi);
    expect(cinqueDelPeriodo([mese("2026-11", { intero: false })], pacchi)).toBeNull();
  });

  it("un mese senza ricavo entra nel costo, non nel margine: ricavo e margine si fanno sui mesi che ce l'hanno", () => {
    const mesi = [mese("2026-09"), mese("2026-10", { ricavi: null, costi: { personale: 200_000, furgoni: 0, carburante: 0, pedaggi: 0, parcheggi: 0 } })];
    const pacchi = [{ mese: "2026-09", affidati: 50_000, consegnati: 40_000, ritiri: 0 }, { mese: "2026-10", affidati: 50_000, consegnati: 40_000, ritiri: 0 }];
    const c = cinqueDelPeriodo(mesi, pacchi)!;
    expect(c.mesi).toEqual(["2026-09", "2026-10"]); expect(c.mesiRicavo).toEqual(["2026-09"]);
    expect(c.costoConsegnato).toBe(3.75); // 300.000 ÷ 80.000, tutti e due i mesi
    expect(c.ricavoConsegnato).toBe(3); expect(c.margine).toBe(0.5); expect(c.marginePct).toBe(16.7); // solo settembre: 120.000 e 100.000 su 40.000
    // con il ricavo in tutti i mesi i mesi del ricavo sono quelli del costo
    expect(cinqueDelPeriodo([mese("2026-09")], pacchi)!.mesiRicavo).toEqual(["2026-09"]);
  });
});
