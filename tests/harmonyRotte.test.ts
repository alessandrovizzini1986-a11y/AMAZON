import { describe, expect, it } from "vitest";
import { classeHarmony, rottePagateHarmony, voceHarmony, type GruppoHarmony } from "@/domain/harmonyRotte";
import { classifica } from "@/domain/fatture/classifica";

const g = (tipoServizio: string, durataMin: number | null, rotte: number, stazione = "DLO2", data = "2026-12-14"): GruppoHarmony => ({ data, stazione, tipoServizio, durataMin, rotte });

describe("rotte di Harmony contate come la fattura", () => {
  it("la voce ricostruita è quella della fattura, quindi la classe è la stessa", () => {
    expect(voceHarmony("Standard Parcel", 468)).toBe("Standard Parcel - Block of 7 Hours 48 Minutes");
    expect(voceHarmony("Sameday Parcel", 180)).toBe("Sameday Parcel - Block of 3 Hours");
    expect(voceHarmony("MFN Pickup - Large Full Van", 234)).toBe("MFN Pickup - Large Full Van - Block of 3 Hours 54 Minutes");
    for (const [tipo, min, voce] of [["Sameday Parcel", 360, "Sameday Parcel - Block of 6 Hours"], ["Multi-Use", 210, "Multi-Use - Block of 3 Hours 30 Minutes"],
      ["Cargo Electric Bicycle", 234, "Cargo Electric Bicycle - Block of 3 Hours 54 Minutes"], ["Training Day", 468, "Training Day - Block of 7 Hours 48 Minutes"]] as const)
      expect(classeHarmony(tipo, min)).toBe(classifica(voce));
    expect(classeHarmony("Sameday Parcel", 360)).toBe("SD_A");
    expect(classeHarmony("Sameday Parcel", 180)).toBe("SD_C");
    expect(classeHarmony("Multi-Use", 234)).toBe("SD_B");
    expect(classeHarmony("Nursery Route Level 4", 540)).toBe("ND_STANDARD");
  });
  it("next day, MFN e same day (A + il maggiore tra B e C) per giorno e DS", () => {
    const m = rottePagateHarmony([g("Standard Parcel", 468, 50), g("Nursery Route Level 3", 468, 2), g("ORDT Parcel", 468, 9), g("Standard Parcel", 348, 2),
      g("Sameday Parcel", 360, 15), g("Sameday Parcel", 180, 22), g("Multi-Use", 210, 19), g("MFN Pickup - Large Full Van", 234, 17, "DER1")]);
    expect(m.get("2026-12-14|DLO2")).toEqual({ next: 63, same: 15 + 22, mfn: 0, altre: 0, incerte: 0 });
    expect(m.get("2026-12-14|DER1")).toEqual({ next: 0, same: 0, mfn: 17, altre: 0, incerte: 0 });
  });
  it("cargo bike 2 blocchi = 1 rotta; il Training Day non è una rotta di fattura; le station esterne vanno nella loro DS", () => {
    const m = rottePagateHarmony([g("Cargo Electric Bicycle", 234, 12, "DLO4"), g("Standard Parcel", 468, 60, "DLO4"), g("Training Day", 468, 3, "DLO4"), g("Standard Parcel", 468, 4, "DVN5"), g("Standard Parcel", 468, 70, "DVN1")]);
    expect(m.get("2026-12-14|DLO4")).toEqual({ next: 60, same: 0, mfn: 6, altre: 3, incerte: 0 }); // la micro cargo sta in «SWA/Micro», fuori dalle next (titolare 22/12/2026); il totale è quello di prima
    expect(rottePagateHarmony([g("Micro Oversize Parcels - Standard Van", 234, 2, "DLO4"), g("Standard Parcel", 468, 58, "DLO4")]).get("2026-12-14|DLO4")).toMatchObject({ next: 58, mfn: 2 });
    expect(m.get("2026-12-14|DVN1")!.next).toBe(74);
  });
  it("un same day senza durata si conta nel giro A e si segna incerto", () => {
    expect(rottePagateHarmony([g("Sameday Parcel", null, 4)]).get("2026-12-14|DLO2")).toEqual({ next: 0, same: 4, mfn: 0, altre: 0, incerte: 4 });
  });
});

import { raccordoHarmonyFattura, rotteFatturaPerGiorno } from "@/domain/harmonyRotte";

describe("Harmony contro fattura", () => {
  it("la fattura si conta con la stessa regola: cargo a metà e con i ritiri in «SWA/Micro», same day A + max(B, C)", () => {
    const f = rotteFatturaPerGiorno([
      { ds: "DLO4", data: "2026-12-07", classe: "ND_STANDARD", quantita: 60 }, { ds: "DLO4", data: "2026-12-07", classe: "ND_CARGOBIKE", quantita: 12 },
      { ds: "DER1", data: "2026-12-07", classe: "ND_SWA", quantita: 17 }, { ds: "DVN6", data: "2026-12-07", classe: "ND_STANDARD", quantita: 3 }, { ds: "DVN1", data: "2026-12-07", classe: "ND_STANDARD", quantita: 70 },
      { ds: "DLO2", data: "2026-12-07", classe: "SD_A", quantita: 15 }, { ds: "DLO2", data: "2026-12-07", classe: "SD_B", quantita: 19 }, { ds: "DLO2", data: "2026-12-07", classe: "SD_C", quantita: 22 },
      { ds: "DLO2", data: "2026-12-07", classe: "EXTRA_TRAINING", quantita: 2 },
    ]);
    expect(f.get("2026-12-07|DLO4")).toEqual({ next: 60, same: 0, mfn: 6 }); // 12 blocchi di cargo bike = 6 rotte, in «SWA/Micro»
    expect(rotteFatturaPerGiorno([{ ds: "DLO4", data: "2026-12-07", classe: "ND_STANDARD", quantita: 50 }, { ds: "DLO4", data: "2026-12-07", classe: "ND_CARGOBIKE", quantita: 10 }, { ds: "DLO4", data: "2026-12-07", classe: "ND_MICRO", quantita: 1 }, { ds: "DLO4", data: "2026-12-07", classe: "ND_ORDT", quantita: 2 }]).get("2026-12-07|DLO4")).toEqual({ next: 52, same: 0, mfn: 6 });
    expect(f.get("2026-12-07|DER1")).toEqual({ next: 0, same: 0, mfn: 17 });
    expect(f.get("2026-12-07|DVN1")!.next).toBe(73);
    expect(f.get("2026-12-07|DLO2")).toEqual({ next: 0, same: 37, mfn: 0 });
  });
  it("si confrontano solo i giorni che hanno tutti e due, per settimana e DS", () => {
    const harmony = rottePagateHarmony([g("Standard Parcel", 468, 50, "DER1", "2026-12-06"), g("Standard Parcel", 468, 60, "DER1", "2026-12-07"), g("MFN Pickup - Large Full Van", 234, 17, "DER1", "2026-12-07"),
      g("Standard Parcel", 468, 66, "DER1", "2026-12-13"), g("Standard Parcel", 468, 40, "DLZ2", "2026-12-07")]);
    const fattura = rotteFatturaPerGiorno([{ ds: "DER1", data: "2026-12-06", classe: "ND_STANDARD", quantita: 50 }, { ds: "DER1", data: "2026-12-07", classe: "ND_STANDARD", quantita: 60 },
      { ds: "DER1", data: "2026-12-07", classe: "ND_SWA", quantita: 14 }, { ds: "DER2", data: "2026-12-07", classe: "ND_STANDARD", quantita: 70 }]);
    expect(raccordoHarmonyFattura(harmony, fattura)).toEqual([
      { settimana: "2026-12-06", ds: "DER1", giorni: ["2026-12-06", "2026-12-07"], harmony: { next: 110, same: 0, mfn: 17 }, fattura: { next: 110, same: 0, mfn: 14 }, differenza: -3 },
    ]);
  });
});
