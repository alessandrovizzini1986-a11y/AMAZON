import { describe, expect, it } from "vitest";
import { datiVecchi, quantoFa, rispostaDati } from "@/app/(app)/costo-pacco/qualita/sintesi";
import { controlliQualita, type Anomalia } from "@/lib/costo-pacco/qualita";

const a = (codice: string, gravita: Anomalia["gravita"], valore?: number): Anomalia => ({ codice, gravita, dettaglio: "", valore });

describe("Dati del portale: tornano?", () => {
  it("sì solo senza errori né avvisi; i segnali da sapere non fanno un no", () => {
    expect(rispostaDati([])).toEqual({ torna: true, frase: "Sì, i dati del portale tornano.", segnali: "", prima: 0 });
    const r = rispostaDati([a("PACCHI_ROTTA_ANOMALI", "info"), a("PACCHI_ROTTA_ANOMALI", "info"), a("DRIVER_NON_COLLEGATI", "info", 11)]);
    expect(r.torna).toBe(true);
    expect(r.segnali).toBe("Da sapere, ma non è un errore: 2 giorni con i pacchi a rotta lontani dal solito, 11 driver senza la persona collegata.");
  });
  it("no: conta per tipo", () => {
    const r = rispostaDati([a("PACCHI_ROTTA_ANOMALI", "info"), a("GIORNO_MANCANTE", "avviso"), a("GIORNO_MANCANTE", "avviso"), a("CONSEGNATI_GT_SPEDITI", "errore")]);
    expect(r.torna).toBe(false);
    expect(r.frase).toBe("No, qualcosa non torna: 2 giorni senza dati per una station, 1 giorno con più consegnati che spediti.");
    expect(r.segnali).toContain("1 giorno con i pacchi a rotta");
  });
  it("ogni codice dei controlli ha le sue parole", () => {
    const volumi = [{ data: "2026-01-01", stazione: "DER1", spediti: 10, consegnati: 12, dnr: 0, rotte: 0, rts: 0 }];
    expect(rispostaDati(controlliQualita({ volumi, periodo: { da: "2026-01-01", a: "2026-01-01" } })).frase).not.toMatch(/[A-Z]{3}_/);
  });
  it("vecchi oltre 14 giorni, o mai caricati, o con il giro fatto e i pacchi fermi", () => {
    expect([datiVecchi(14, 14), datiVecchi(15, 1), datiVecchi(null, 1)]).toEqual([null, "giro", "giro"]);
    expect(datiVecchi(0, 21)).toBe("pacchi"); // giro di oggi riuscito a metà: i pacchi si fermano a tre settimane fa
    expect(datiVecchi(20, 21)).toBe("giro");
    expect([quantoFa(0), quantoFa(1), quantoFa(3), quantoFa(null)]).toEqual(["nelle ultime 24 ore", "1 giorno fa", "3 giorni fa", "mai"]);
  });

  it("con una data la risposta è sulle ultime settimane, e i buchi vecchi si contano a parte", () => {
    const g = (data: string) => ({ codice: "GIORNO_MANCANTE", gravita: "avviso" as const, data, dettaglio: "" });
    const r = rispostaDati([g("2026-01-05"), g("2026-02-01")], "2026-11-25");
    expect(r).toMatchObject({ torna: true, frase: "Sì, nelle ultime 4 settimane i dati del portale tornano.", prima: 2 });
    expect(rispostaDati([g("2026-01-05"), g("2026-12-01")], "2026-11-25")).toMatchObject({ torna: false, frase: "No, nelle ultime 4 settimane qualcosa non torna: 1 giorno senza dati per una station.", prima: 1 });
  });

  it("un giorno senza dati di DVN5, DVN6 o DLZ3 non fa un «No»", () => {
    const g = (stazione: string) => ({ codice: "GIORNO_MANCANTE", gravita: "avviso" as const, stazione, data: "2026-12-01", dettaglio: "" });
    expect(rispostaDati([g("DVN5"), g("DLZ3"), g("DVN5")], "2026-11-25")).toMatchObject({ torna: true, segnali: "DLZ3 e DVN5 non hanno dati tutti i giorni: lavorano solo in certi periodi." });
    expect(rispostaDati([g("DVN1")], "2026-11-25").torna).toBe(false);
  });
});
