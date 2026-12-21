import { describe, expect, it } from "vitest";
import { annullateTipiWeeklyReport, annullateWeeklyReport, giorniHarmony, tipoRotta } from "@/domain/harmony";

const TESTA = "Data,Stazione,Codice breve del fornitore,Tipo di servizio,Durata pianificata,Distanza totale pianificata,Indennità Distanza Totale,Unità di distanza pianificata,Annullamento AMZL in ritardo,Annullamento tardivo del provider,Copertura bonus,accettato,completato";

describe("Harmony: rotte annullate in ritardo da Amazon", () => {
  it("si sommano per station e giorno; vuoto = nessuna, N/D non si conta", () => {
    const m = annullateWeeklyReport([TESTA,
      "2026-12-13,MILAN NW (DLO2),XXXX,Standard Parcel,7 h 48 min,100,90,km,1,,,,33",
      "2026-12-13,MILAN NW (DLO2),XXXX,Multi-Use,3 h 30 min,50,40,km,4,,,,14",
      "2026-12-13,Rimini (DER2),XXXX,Standard Parcel,7 h 48 min,100,90,km,,,,,20",
      "2026-12-14,MILAN NW (DLO2),XXXX,Standard Parcel,5 h 48 min,10,9,km,N/D,N/D,N/D,N/D,2",
    ].join("\n"));
    expect(m.get("DLO2|2026-12-13")).toBe(5);
    expect(m.get("DER2|2026-12-13")).toBe(0); // riga letta, nessuna annullata: zero vero
    expect(m.has("DLO2|2026-12-14")).toBe(false); // solo N/D: non si sa, non è zero
  });

  it("senza la colonna non si inventa niente", () => {
    expect(annullateWeeklyReport("Data,Stazione,Indennità Distanza Totale\n2026-12-13,Rimini (DER2),90").size).toBe(0);
  });

  it("nel riepilogo del giorno stanno a parte e non cambiano le rotte", () => {
    const rotta = { data: "2026-12-13", stazione: "DLO2", percorso: "R1", tipoServizio: "Standard Parcel", durataMin: 468, kmPianificati: 100, kmPagati: 90, pacchiConsegnati: 120, pacchiResi: 0, ritiri: 0, nDriver: 1, checkIn: null, checkOut: null, swa: false, provvisoria: false, daVerificare: false };
    const [con] = giorniHarmony([rotta], undefined, new Map([["DLO2|2026-12-13", 5]]));
    const [senza] = giorniHarmony([rotta]);
    expect([con.rotte, con.annullateAmzl]).toEqual([1, 5]);
    expect([senza.rotte, senza.annullateAmzl]).toEqual([1, null]);
  });
});

// Titolare 21/12/2026: le annullate divise per tipo di rotta, per il connettore.
describe("Harmony: annullate in ritardo divise per tipo di rotta", () => {
  const csv = [TESTA,
    "2026-12-13,MILAN NW (DLO2),XXXX,Standard Parcel,7 h 48 min,100,90,km,1,,,,33",
    "2026-12-13,MILAN NW (DLO2),XXXX,Multi-Use,3 h 30 min,50,40,km,4,,,,14",
    "2026-12-13,MILAN NW (DLO2),XXXX,Sameday Parcel,3 h,50,40,km,2,,,,14",
    "2026-12-13,MILAN NW (DLO2),XXXX,MFN Pickup - Large Full Van,3 h 54 min,50,40,km,3,,,,5",
    "2026-12-13,MILAN NW (DLO2),XXXX,Nursery Route Level 4,7 h 48 min,50,40,km,,,,,5",
    "2026-12-13,MILAN NW (DLO2),XXXX,Qualcosa di nuovo,2 h,50,40,km,1,,,,5",
    "2026-12-14,MILAN NW (DLO2),XXXX,Standard Parcel,5 h 48 min,10,9,km,N/D,N/D,N/D,N/D,2",
  ].join("\n");
  it("il tipo viene da tipo di servizio e durata, come nelle fatture", () => {
    expect([tipoRotta("Standard Parcel", 468), tipoRotta("Nursery Route Level 4", 468), tipoRotta("Cargo Electric Bicycle", 234)]).toEqual(["next", "next", "next"]);
    expect([tipoRotta("Sameday Parcel", 180), tipoRotta("Multi-Use", 210), tipoRotta("Sameday Parcel", null)]).toEqual(["same", "same", "same"]);
    expect(tipoRotta("MFN Pickup - Large Full Van", 234)).toBe("swa");
    expect([tipoRotta("", 468), tipoRotta("Training Day", 468), tipoRotta("Qualcosa di nuovo", 120)]).toEqual(["altro", "altro", "altro"]);
  });
  it("sommate danno il totale del giorno; N/D non si conta", () => {
    const t = annullateTipiWeeklyReport(csv), tot = annullateWeeklyReport(csv);
    expect(t.get("DLO2|2026-12-13")).toEqual({ next: 1, same: 6, swa: 3, altro: 1 });
    expect(tot.get("DLO2|2026-12-13")).toBe(11);
    expect(t.has("DLO2|2026-12-14")).toBe(false);
  });
  it("nel riepilogo del giorno i tipi ci sono solo se tornano con il totale", () => {
    const rotta = { data: "2026-12-13", stazione: "DLO2", percorso: "R1", tipoServizio: "Standard Parcel", durataMin: 468, kmPianificati: 100, kmPagati: 90, pacchiConsegnati: 120, pacchiResi: 0, ritiri: 0, nDriver: 1, checkIn: null, checkOut: null, swa: false, provvisoria: false, daVerificare: false };
    const k = "DLO2|2026-12-13";
    expect(giorniHarmony([rotta], undefined, new Map([[k, 11]]), new Map([[k, { next: 1, same: 6, swa: 3, altro: 1 }]]))[0].annullateTipi).toEqual({ next: 1, same: 6, swa: 3, altro: 1 });
    expect(giorniHarmony([rotta], undefined, new Map([[k, 11]]), new Map([[k, { next: 1, same: 6, swa: 3, altro: 0 }]]))[0].annullateTipi).toBeNull(); // non torna: meglio mancante
    expect(giorniHarmony([rotta], undefined, new Map([[k, 11]]))[0].annullateTipi).toBeNull(); // un file letto da una pagina vecchia
    expect(giorniHarmony([rotta], undefined, undefined, new Map([[k, { next: 1, same: 0, swa: 0, altro: 0 }]]))[0].annullateTipi).toBeNull(); // senza il totale
  });
});
