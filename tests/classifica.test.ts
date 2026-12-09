import { describe, expect, it } from "vitest";
import { classificaRiga } from "@/domain/fatture/classifica";

describe("classe delle righe di fattura: Modifiche delle rotte", () => {
  it("rotta poi pagata come cancellazione tardiva → Late Cancel", () => {
    expect(classificaRiga("Modifiche - Sameday Parcel - Block of 3 Hours - AMZL Late Cancel- weekday", 6)).toEqual({ classe: "EXTRA_ABORT", quantita: 6 });
    expect(classificaRiga("Modifiche - Standard Parcel - Block of 8 Hours 24 Minuti - AMZL Late Cancel- weekend", 2)).toEqual({ classe: "EXTRA_ABORT", quantita: 2 });
  });
  it("correzione di prezzo della stessa rotta → classe della rotta, senza rotte in più", () => {
    expect(classificaRiga("Modifiche - Sameday Parcel - Block of 3 Hours - Sameday Parcel - Block of 3 Hours", 6)).toEqual({ classe: "SD_C", quantita: 0 });
  });
  it("varianti di scrittura di Amazon", () => {
    expect(classificaRiga("Modifiche - MFN Pickup - Large Full Van - Block of 3 Hours 54 Minuti - MFN Pickup - Large Full Van - Block of 3 Hours 54 Minutes", 4)).toEqual({ classe: "ND_SWA", quantita: 0 });
    expect(classificaRiga("Sameday Parcel Block of 3 Hours", 5).classe).toBe("SD_C");
    expect(classificaRiga("Sameday Parcel - Block of Hours 3", 5).classe).toBe("SD_B"); // MACROAREA del titolare: SAME B
    expect(classificaRiga("Sameday Parcel - Block of Hours 4", 5).classe).toBe("SD_B");
    expect(classificaRiga("Sameday Parcel Block of 6 Hours", 5).classe).toBe("SD_A");
    expect(classificaRiga("Sameday Parcel - Block of 5 Hours 30 Minutes", 5).classe).toBe("SD_A");
    expect(classificaRiga("Sameday Parcel Block of 5 Hours", 5).classe).toBe("SD_A");
  });
  it("le altre righe come prima", () => {
    expect(classificaRiga("Nursery Route Level 4 - Block of 9 Hours", 3)).toEqual({ classe: "ND_STANDARD", quantita: 3 });
    expect(classificaRiga("Multi-Use - Block of 4 Hours", 2)).toEqual({ classe: "SD_B", quantita: 2 });
    expect(classificaRiga("Modifiche - Carburante", 1)).toEqual({ classe: "EXTRA_ALTRO", quantita: 1 });
    expect(classificaRiga("Modifiche - Pedaggi", 1)).toEqual({ classe: "EXTRA_INCENTIVI", quantita: 1 });
  });
});
