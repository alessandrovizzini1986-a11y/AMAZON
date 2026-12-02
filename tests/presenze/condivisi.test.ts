import { describe, expect, it } from "vitest";
import { daCondividere, dividi, scadenzaCondiviso, scadenzaMesi, unisci } from "@/domain/presenze/condivisi";

describe("file presenze condivisi: scadenza", () => {
  it("un file di novembre resta fino al 15 gennaio (serve anche alla verifica di dicembre)", () => {
    expect(scadenzaMesi(["2026-11"])?.toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });
  it("conta l'ultimo mese coperto, anche con i mesi in disordine", () => {
    expect(scadenzaMesi(["2026-12", "2026-10", "2026-11"])?.toISOString()).toBe("2027-02-15T00:00:00.000Z");
  });
  it("senza mesi validi non c'è scadenza", () => {
    expect(scadenzaMesi([])).toBeNull();
    expect(scadenzaMesi(["novembre"])).toBeNull();
  });
  it("un file appena caricato resta almeno 30 giorni, anche se è di un mese vecchio", () => {
    const oggi = new Date("2026-12-02T10:00:00Z");
    expect(scadenzaCondiviso(["2026-08"], oggi).toISOString()).toBe("2027-01-01T10:00:00.000Z");
    expect(scadenzaCondiviso(["2026-11"], oggi).toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });
  it("dall'archivio di un PC si mandano al sito solo i file che servono ancora", () => {
    const oggi = new Date("2026-12-02T10:00:00Z");
    expect(daCondividere(["2026-11"], oggi)).toBe(true);
    expect(daCondividere(["2026-09"], oggi)).toBe(false); // scaduto il 15/11
    expect(daCondividere(["2026-10"], oggi)).toBe(true); // fino al 15/12
    expect(daCondividere([], oggi)).toBe(false);
  });
});

describe("file presenze condivisi: parti", () => {
  it("divide sotto il limite e rimette insieme uguale", () => {
    const b = new Uint8Array(10_001).map((_, i) => i % 251);
    const p = dividi(b, 4096);
    expect(p.map((x) => x.length)).toEqual([4096, 4096, 1809]);
    expect(unisci(p)).toEqual(b);
  });
  it("un file vuoto è una parte sola", () => {
    expect(dividi(new Uint8Array(0)).length).toBe(1);
  });
});
