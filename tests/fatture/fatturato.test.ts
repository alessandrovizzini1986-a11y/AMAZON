import { describe, it, expect } from "vitest";
import { righeStorico } from "@/domain/fatture/storico";
import { contaRotte, indicatoriDs, meseClasse, meseDs, settimanaDs } from "@/domain/fatture/fatturato";
import { csv, numIt } from "./fix";

describe("§8.6 fatturato 2026 dallo storico (12.361 righe)", () => {
  const righe = righeStorico(csv("fatturato", "fatt_2026_completo_al_24-10.csv")).righe;
  it("mese × DS = atteso_fatturato_mensile_2026_per_DS.csv, totale 28.504.329,96", () => {
    const g = meseDs(righe, 2026);
    const att = csv("fatturato", "atteso_fatturato_mensile_2026_per_DS.csv");
    expect(g.righe).toEqual(att.map((r) => Number(r.mese)));
    const ko: string[] = [];
    for (const r of att) for (const [c, v] of Object.entries(r)) {
      if (c === "mese") continue;
      const got = c === "TOTALE" ? g.totRiga[r.mese] : g.valori[r.mese][c];
      if (Math.abs(got - numIt(v)) > 0.01) ko.push(`${r.mese}/${c}: ${got} != ${v}`);
    }
    expect(ko).toEqual([]);
    expect(g.totale).toBe(28504329.96);
  });
  it("mese × classe = atteso_fatturato_mensile_2026_per_classe.csv", () => {
    const g = meseClasse(righe, 2026);
    const att = csv("fatturato", "atteso_fatturato_mensile_2026_per_classe.csv");
    const ko: string[] = [];
    for (const r of att) for (const [c, v] of Object.entries(r)) {
      if (c === "mese") continue;
      if (Math.abs((g.valori[r.mese][c] ?? 0) - numIt(v)) > 0.01) ko.push(`${r.mese}/${c}: ${g.valori[r.mese][c]} != ${v}`);
    }
    expect(ko).toEqual([]);
    expect(Object.keys(att[0]).filter((c) => c !== "mese").every((c) => g.colonne.includes(c))).toBe(true);
  });
  it("settimana × DS e indicatori per DS coerenti con il totale", () => {
    expect(settimanaDs(righe, 2026).totale).toBe(28504329.96);
    const ind = indicatoriDs(righe, (r) => r.anno === 2026);
    expect(Math.round(ind.reduce((s, x) => s + x.avere, 0) * 100) / 100).toBe(28504329.96);
    const dlo2 = ind.find((x) => x.ds === "DLO2")!;
    expect(dlo2.rotte).toBeGreaterThan(0);
    expect(dlo2.euroPerRotta).toBeCloseTo(dlo2.avereRotte / dlo2.rotte, 1);
  });
});

describe("indicatori: next e same day separati, contati come il forecast", () => {
  const r = (data: string, classe: string, quantita: number, avere: number) => ({ ds: "DLO2", anno: 2026, mese: 10, week: 44, data, classe, quantita, avere });
  it("same day = A + max(B, C) al giorno; €/rotta con extra = AVERE totale / rotte", () => {
    const [x] = indicatoriDs([r("2026-10-26", "ND_STANDARD", 10, 2700), r("2026-10-26", "ND_SWA", 2, 300), r("2026-10-26", "SD_A", 2, 400), r("2026-10-26", "SD_B", 3, 300), r("2026-10-26", "SD_C", 5, 400), r("2026-10-26", "EXTRA_CARBURANTE", 1, 340)], () => true, ["DLO2"]);
    expect([x.rotteND, x.rotteSC, x.rotteSD, x.rotte]).toEqual([10, 2, 7, 19]);
    // SWA e cargo bike a parte: il next day resta la rotta standard
    expect(x.euroND).toBe(270); expect(x.euroSC).toBe(150); expect(x.euroSD).toBe(157.14);
    expect(x.avere).toBe(4440); expect(x.euroTotalePerRotta).toBe(233.68);
  });
});

describe("contaRotte: una sola regola per tutte le pagine", () => {
  it("next tutte, same day A + max(B, C) per station e giorno, extra esclusi; uguale a indicatoriDs", () => {
    const righe = [
      { ds: "PRV1", anno: 2026, mese: 3, week: 10, classe: "ND_STANDARD", avere: 100, quantita: 5, data: "2026-03-02" },
      { ds: "PRV1", anno: 2026, mese: 3, week: 10, classe: "SD_A", avere: 10, quantita: 2, data: "2026-03-02" },
      { ds: "PRV1", anno: 2026, mese: 3, week: 10, classe: "SD_B", avere: 10, quantita: 3, data: "2026-03-02" },
      { ds: "PRV1", anno: 2026, mese: 3, week: 10, classe: "SD_C", avere: 10, quantita: 1, data: "2026-03-02" },
      { ds: "PRV2", anno: 2026, mese: 3, week: 10, classe: "SD_C", avere: 10, quantita: 4, data: "2026-03-02" },
      { ds: "PRV1", anno: 2026, mese: 3, week: 10, classe: "EXTRA_CARBURANTE", avere: 50, quantita: 9, data: "2026-03-02" },
    ];
    expect(contaRotte(righe)).toBe(5 + 2 + 3 + 4);
    const ind = indicatoriDs(righe, () => true, ["PRV1", "PRV2"]);
    expect(ind.reduce((s, x) => s + x.rotte, 0)).toBe(contaRotte(righe));
  });
});

describe("blocchi corti e cargo bike (titolare, 10/12/2026)", () => {
  it("legge anche la variante «Block of Hours 4»", async () => {
    const { bloccoCorto, minutiBlocco } = await import("@/domain/fatture/fatturato");
    expect(minutiBlocco("Rescue - Block of Hours 4")).toBe(240);
    expect(bloccoCorto("ND_STANDARD", "Rescue - Block of Hours 4")).toBe(true);
  });
  it("cargo bike: 2 blocchi = 1 rotta ovunque; blocchi corti fuori dal next day", async () => {
    const { bloccoCorto } = await import("@/domain/fatture/fatturato");
    expect(contaRotte([{ ds: "PRV4", classe: "ND_CARGOBIKE", quantita: 10 }, { ds: "PRV4", classe: "ND_STANDARD", quantita: 5 }])).toBe(10);
    expect(bloccoCorto("ND_STANDARD", "Standard Parcel - Block of 3 Hours 54 Minutes")).toBe(true);
    expect(bloccoCorto("ND_STANDARD", "Standard Parcel - Block of 7 Hours 48 Minutes")).toBe(false);
    expect(bloccoCorto("ND_MICRO", "Micro Oversize Parcels - Standard Van - Block of 3 Hours 54 Minutes")).toBe(true);
    expect(bloccoCorto("ND_STANDARD", "Standard Parcel - Block of 5 Hours 48 Minutes")).toBe(true);
    expect(bloccoCorto("ND_STANDARD", "Nursery Route Level 4 - Block of 6 Hours 48 Minutes")).toBe(true);
    expect(bloccoCorto("ND_STANDARD", "Standard Parcel - Block of 9 Hours")).toBe(false);
    expect(bloccoCorto("SD_A", "Sameday Parcel - Block of 5 Hours")).toBe(false);
    const r = (classe: string, quantita: number, avere: number, corto = false) => ({ ds: "PRV4", anno: 2026, mese: 11, week: 45, data: "2026-11-02", classe, quantita, avere, corto });
    const [x] = indicatoriDs([r("ND_STANDARD", 10, 2792.8), r("ND_CARGOBIKE", 4, 530.84), r("ND_STANDARD", 2, 356.34, true)], () => true, ["PRV4"]);
    expect([x.rotteND, x.rotteSC, x.rotte]).toEqual([10, 4, 14]);
    expect(x.euroND).toBe(279.28);
  });
});
