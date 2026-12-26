import { describe, expect, it } from "vitest";
import { giorniDalGiro, giroFermo, quantoFa } from "@/domain/costoPacco/giroFermo";
import { cellaGiorni, DOMINI } from "@/domain/completezza";
import { datiVecchi, rispostaDati } from "@/app/(app)/costo-pacco/qualita/sintesi";
import { controlliQualita, type Anomalia } from "@/lib/costo-pacco/qualita";

const a = (codice: string, gravita: Anomalia["gravita"], valore?: number): Anomalia => ({ codice, gravita, dettaglio: "", valore });

describe("Dati di Amazon: manca qualcosa?", () => {
  it("«no, tornano» solo senza errori né avvisi; i segnali da sapere non fanno un sì", () => {
    expect(rispostaDati([])).toEqual({ torna: true, frase: "No, i dati di Amazon tornano.", cosa: [], segnali: "", prima: 0 });
    const r = rispostaDati([a("PACCHI_ROTTA_ANOMALI", "info"), a("PACCHI_ROTTA_ANOMALI", "info"), a("DRIVER_NON_COLLEGATI", "info", 11)]);
    expect(r.torna).toBe(true);
    expect(r.segnali).toBe("Da sapere, ma non è un errore: 2 giorni con molti più o molti meno pacchi per rotta, 11 autisti da collegare a una persona.");
  });
  it("sì, manca qualcosa: conta per tipo", () => {
    const r = rispostaDati([a("PACCHI_ROTTA_ANOMALI", "info"), a("GIORNO_MANCANTE", "avviso"), a("GIORNO_MANCANTE", "avviso"), a("CONSEGNATI_GT_SPEDITI", "errore")]);
    expect(r.torna).toBe(false);
    expect(r.frase).toBe("Sì, qualcosa non torna:");
    expect(r.cosa).toEqual(["2 giorni senza dati per una station", "1 giorno con più pacchi consegnati che affidati"]);
    // dati fermi: mai un «No», e quello che manca si dice per primo
    expect(rispostaDati([], "2026-11-11", "08/12/2026")).toMatchObject({ torna: false, frase: "Sì: mancano i giorni dopo il 08/12/2026. Nelle 4 settimane prima i dati tornano.", cosa: [] });
    expect(r.segnali).toContain("1 giorno con molti più o molti meno pacchi per rotta");
  });
  it("ogni codice dei controlli ha le sue parole", () => {
    const volumi = [{ data: "2026-01-01", stazione: "DER1", spediti: 10, consegnati: 12, dnr: 0, rotte: 0, rts: 0 }];
    expect(rispostaDati(controlliQualita({ volumi, periodo: { da: "2026-01-01", a: "2026-01-01" } })).cosa.join()).not.toMatch(/[A-Z]{3}_/);
  });
  it("vecchi dal terzo giorno, o mai caricati, o con il giro fatto e i pacchi fermi", () => {
    const d = (giro: number | null, pacchi: string) => datiVecchi(giro, pacchi, "2026-11-24");
    expect([d(2, "2026-11-21"), d(3, "2026-11-20"), d(null, "2026-11-20")]).toEqual([null, "giro", "giro"]);
    expect([d(0, "2026-11-20"), d(0, "2026-11-03")]).toEqual(["pacchi", "pacchi"]); // giro fatto oggi, ma i pacchi non sono arrivati
    // il giro si è fermato a metà per tre giorni (login, captcha) ma i pacchi li aveva già portati: i dati non sono vecchi
    expect([d(3, "2026-11-23"), d(null, "2026-11-23")]).toEqual([null, null]);
    expect([quantoFa(0), quantoFa(1), quantoFa(3), quantoFa(null)]).toEqual(["oggi", "ieri", "3 giorni fa", "mai"]);
  });

  it("la soglia è quella del registro di completezza: un giro porta i pacchi fino al giorno prima", () => {
    const portale = DOMINI.find((d) => d.id === "portale")!;
    // giro fatto il 10: pacchi fino al 9. Il registro e il semaforo cambiano lo stesso giorno
    for (const g of ["10", "11", "12", "13", "14"]) {
      const giorni = giorniDalGiro("2026-11-10T13:10:00Z", `2026-11-${g}`);
      expect(cellaGiorni(portale, "2026-11", `2026-11-${g}`, "2026-11-09").stato === "mancante", g).toBe(giroFermo(giorni));
    }
    expect([giroFermo(2), giroFermo(3), giroFermo(null)]).toEqual([false, true, true]);
  });
  it("i giorni sono quelli del calendario di Roma, non le 24 ore", () => {
    // giro alle 23:30 di Roma del 10 dicembre, guardato la mattina dopo
    expect([giorniDalGiro("2026-12-10T22:30:00Z", "2026-12-11"), giorniDalGiro("2026-12-10T23:30:00Z", "2026-12-11"), giorniDalGiro(null, "2026-12-11")]).toEqual([1, 0, null]);
    // cambio dell'ora di ottobre: resta un giorno
    expect(giorniDalGiro("2026-10-24T12:00:00Z", "2026-10-25")).toBe(1);
  });

  it("con una data la risposta è sulle ultime settimane, e i buchi vecchi si contano a parte", () => {
    const g = (data: string) => ({ codice: "GIORNO_MANCANTE", gravita: "avviso" as const, data, dettaglio: "" });
    const r = rispostaDati([g("2026-01-05"), g("2026-02-01")], "2026-11-25");
    expect(r).toMatchObject({ torna: true, frase: "No, nelle ultime 4 settimane i dati di Amazon tornano.", prima: 2 });
    expect(rispostaDati([g("2026-01-05"), g("2026-12-01")], "2026-11-25")).toMatchObject({ torna: false, frase: "Sì, nelle ultime 4 settimane qualcosa non torna:", cosa: ["1 giorno senza dati per una station"], prima: 1 });
  });

  it("un giorno senza dati di DVN5, DVN6 o DLZ3 non fa un «Sì»", () => {
    const g = (stazione: string) => ({ codice: "GIORNO_MANCANTE", gravita: "avviso" as const, stazione, data: "2026-12-01", dettaglio: "" });
    expect(rispostaDati([g("DVN5"), g("DLZ3"), g("DVN5")], "2026-11-25")).toMatchObject({ torna: true, segnali: "DLZ3 e DVN5 non hanno dati tutti i giorni: lavorano solo in certi periodi." });
    expect(rispostaDati([g("DVN1")], "2026-11-25").torna).toBe(false);
  });
});
