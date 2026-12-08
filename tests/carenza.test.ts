import { describe, expect, it } from "vitest";
import { controlloCarenza, eventiDaCalendari, percentualeDovuta } from "@/domain/personale/carenza";
import type { GiornoLul } from "@/domain/personale/eventiMalattia";

// mese inventato: L = lavorato, R = riposo, M = malattia, F = ferie
const mese = (s: string): GiornoLul[] => [...s].map((c, i) => ({ g: i + 1, ore: c === "L" ? 8 : 0, giust: c === "M" ? [["MA", 8]] : c === "F" ? [["FE", 8]] : [] }));

describe("carenza di malattia (CCNL logistica, art. 54 bis)", () => {
  it("percentuali: pieno fino al terzo evento, poi 75, 50, 25, niente", () => {
    expect([1, 3, 4, 5, 6, 7, 9].map(percentualeDovuta)).toEqual([100, 100, 75, 50, 25, 0, 0]);
  });
  it("eventi dai calendari: a ridosso del riposo, durata, giorni di carenza, a cavallo di due mesi", () => {
    //                                  1234567890
    const e = eventiDaCalendari([{ mese: "2026-03", giorni: mese("LLRMLLLMMLRRMMMMMMMMLLLLLLLLLRM") }, { mese: "2026-04", giorni: mese("MRLL") }]);
    expect(e.map((x) => [x.inizio, x.durata, x.giorniCarenza, x.aRidosso])).toEqual([
      ["2026-03-04", 1, 1, true],   // comincia il giorno dopo un riposo
      ["2026-03-08", 2, 2, false],  // in mezzo a giorni lavorati
      ["2026-03-13", 8, 3, true],   // dopo due riposi, lunga
      ["2026-03-31", 2, 2, true],   // a cavallo del mese, dopo un riposo
    ]);
    // il riposo in mezzo non spezza; le ferie sì
    expect(eventiDaCalendari([{ mese: "2026-05", giorni: mese("LMRMLMFM") }]).map((x) => [x.inizio, x.durata])).toEqual([["2026-05-02", 3], ["2026-05-06", 1], ["2026-05-08", 1]]);
  });
  it("segnala chi dal quarto evento a ridosso ha ancora la carenza piena", () => {
    const ev = (inizio: string, aRidosso = true, durata = 2) => ({ inizio, durata, giorniCarenza: 2, aRidosso });
    const sei = ["01-05", "02-09", "03-09", "04-13", "05-11", "06-08"].map((d) => ev(`2026-${d}`));
    const voce = (codice: string, descrizione: string, giorni: number, importo: number) => ({ codice, nome: "PROVA", station: "DER1", descrizione, giorni, importo });
    const r = controlloCarenza([
      { codice: "PRV1", nome: "PROVA UNO", station: "DER1", eventi: sei },
      { codice: "PRV2", nome: "PROVA DUE", station: "DER1", eventi: sei },
      { codice: "PRV3", nome: "PROVA TRE", station: "DER1", eventi: [...sei.slice(0, 3), ev("2026-04-13", false), ev("2026-05-11", true, 9), ev("2025-06-08")] },
    ], [
      voce("PRV1", "Carenza malattia 100%", 12, 1200),
      voce("PRV2", "Carenza malattia 100%", 6, 600), voce("PRV2", "Carenza malattia 75%", 2, 150), voce("PRV2", "Carenza malattia 50%", 2, 100), voce("PRV2", "Carenza malattia 25%", 2, 50),
      voce("PRV3", "Carenza malattia 100%", 12, 1200),
    ], 2026);
    const di = (c: string) => r.find((x) => x.codice === c)!;
    // PRV1: 4°, 5° e 6° evento pagati pieni → 2 giorni × (25% + 50% + 75%) × 100 € = 300 €
    expect(di("PRV1")).toMatchObject({ eventi: 6, aRidosso: 6, giorniDaRidurre: 6, valoreGiorno: 100, inPiu: 300, segnale: true });
    expect(di("PRV1").daRidurre.map((e) => e.percentuale)).toEqual([75, 50, 25]);
    // PRV2: le riduzioni ci sono già
    expect(di("PRV2")).toMatchObject({ giorniDaRidurre: 6, giorniRidotti: 6, inPiu: 0, segnale: false });
    // PRV3: il quarto non è a ridosso, il quinto è lungo, il sesto è di un altro anno → nessuna riduzione dovuta
    expect(di("PRV3")).toMatchObject({ eventi: 5, aRidosso: 3, giorniDaRidurre: 0, segnale: false });
    expect(r[0].codice).toBe("PRV1");
  });
});
