import { describe, expect, it } from "vitest";
import { annullateWeeklyReport, giorniHarmony } from "@/domain/harmony";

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
