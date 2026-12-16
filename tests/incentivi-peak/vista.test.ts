import { describe, expect, it } from "vitest";
import { PEAK_2026, calcolaPeak, type RigaVerifica, type RotteGiorno } from "@/lib/incentivi-peak";
import { kpi, previsione, righeVista, valoreCambioLivello } from "@/domain/incentivi/vista";

// Dati inventati.
const riga = (x: Partial<RigaVerifica>): RigaVerifica => ({
  settimana: "2026-W47", inizio: "2026-11-15", ds: "DLO4", calcolatoP1: 0, calcolatoP2: 0, calcolato: 0, pagato: null, delta: null, deltaPct: null,
  esito: "OK", fatture: [], dataFatturaAttesa: "2026-12-05", scadenzaRicorso: null, rotteEquivalentiDelta: null, fonte: "fattura", note: [], ...x,
});

describe("righe della verifica con lo stato dei ricorsi", () => {
  const ver = [
    riga({ ds: "DLO4", calcolato: 1000, pagato: 930, delta: -70, esito: "Pagato in meno: valuta ricorso", scadenzaRicorso: "2026-12-16" }),
    riga({ ds: "DER1", calcolato: 2000, pagato: 1900, delta: -100, esito: "Pagato in meno: valuta ricorso", scadenzaRicorso: "2026-12-20" }),
    riga({ ds: "DVN6", inizio: "2026-10-04", calcolato: 0, pagato: null, esito: "Fattura mancante" }),
    riga({ ds: "DER2", inizio: "2026-12-13", calcolato: 500, fonte: "forecast", esito: "Stima: rotte non fatturate" }),
  ];
  const v = righeVista(ver, [{ inizioSettimana: "2026-11-15", ds: "DLO4", stato: "non_contestata", importoContestato: null, importoRecuperato: null, note: "scelta" }], "2026-12-16");
  it("toglie le settimane a 0 € senza fattura e mette lo stato deciso", () => {
    expect(v.map((x) => x.ds)).toEqual(["DER1", "DLO4", "DER2"]);
    expect(v.find((x) => x.ds === "DLO4")).toMatchObject({ stato: "non_contestata", daContestare: false });
    expect(v.find((x) => x.ds === "DER1")).toMatchObject({ stato: null, daContestare: true });
  });
  it("numeri in testa: da contestare solo i casi aperti, delta solo sulle righe fatturate", () => {
    const k = kpi(v, "2026-12-16");
    expect([k.stagione, k.consuntivo, k.stima, k.pagato, k.calcolatoFatturato, k.deltaFatturato]).toEqual([3500, 3000, 500, 2830, 3000, -170]);
    expect([k.daContestare, k.righeDaContestare, k.primaScadenza, k.giorniAllaScadenza]).toEqual([100, 1, "2026-12-20", 4]);
  });
  it("un ricorso con la scadenza passata è scaduto, non da contestare", () => {
    const w = righeVista([riga({ ds: "DVN1", calcolato: 1000, pagato: 900, delta: -100, esito: "Pagato in meno: valuta ricorso", scadenzaRicorso: "2026-11-18" })], [], "2026-12-16");
    expect(w[0]).toMatchObject({ daContestare: false, scaduto: true });
    expect([kpi(w, "2026-12-16").daContestare, kpi(w, "2026-12-16").scaduti]).toEqual([0, 100]);
  });
});

describe("cambio di livello e previsione", () => {
  // DER1 ND baseline 39: 6 giorni da 67 rotte = media 67, fattore 28 → livello 3
  const rotte: RotteGiorno[] = ["2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"].map((data) => ({ data, ds: "DER1", linea: "ND" as const, rotte: 67, fonte: "forecast" as const }));
  const [c] = calcolaPeak(rotte, PEAK_2026);
  it("valore di un livello in più o in meno (solo P2, CR 100%)", () => {
    expect([c.livello, c.incrementaliCr100]).toEqual([3, 168]);
    const su = valoreCambioLivello(c, PEAK_2026, "su")!, giu = valoreCambioLivello(c, PEAK_2026, "giu")!;
    expect(su).toBe((168 + c.rottePerLivelloSu!) * 53 - 168 * 35);
    expect(giu).toBe((168 - c.rottePerLivelloGiu!) * 25 - 168 * 35);
  });
  it("previsione con la fascia ±10% di rotte, solo per le settimane chieste", () => {
    const [p] = previsione(rotte, PEAK_2026, [], ["2026-12-13"]);
    expect(p.inizio).toBe("2026-12-13");
    expect(p.base).toBe(c.totale);
    expect(p.meno10).toBeLessThan(p.base);
    expect(p.piu10).toBeGreaterThan(p.base);
  });
});

describe("incentivi non pagati per mese e settimana ISO", () => {
  it("la somma per mese è uguale al totale delle settimane non pagate", async () => {
    const { nonPagatiPerPeriodo } = await import("@/domain/incentivi/vista");
    // settimana a cavallo di due mesi: 29/11–05/12
    const rotte: RotteGiorno[] = ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((data) => ({ data, ds: "DER1", linea: "ND" as const, rotte: 50, fonte: "fattura" as const }));
    const calc = calcolaPeak(rotte, PEAK_2026);
    const x = nonPagatiPerPeriodo(calc, rotte, PEAK_2026, [], ["2026-11-29"]);
    expect(x.mesi.map((m) => m.mese)).toEqual(["2026-11", "2026-12"]);
    expect(Math.abs(x.mesi.reduce((t, m) => t + m.totale, 0) - calc[0].totale)).toBeLessThanOrEqual(1);
    expect(nonPagatiPerPeriodo(calc, rotte, PEAK_2026, [], []).mesi).toEqual([]);
  });
});
