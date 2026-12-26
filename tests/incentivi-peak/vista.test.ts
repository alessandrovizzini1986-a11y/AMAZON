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

describe("incentivi nei ricavi giorno per giorno", () => {
  it("settimana pagata: il pagato si sposta dalla domenica ai giorni, la somma resta il pagato; non pagata: stima", async () => {
    const { correzioniRicavi } = await import("@/domain/incentivi/vista");
    const giorni = ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
    const rotte: RotteGiorno[] = [
      ...giorni.map((data) => ({ data, ds: "DER1", linea: "ND" as const, rotte: 50, fonte: "fattura" as const })),
      ...giorni.map((data) => ({ data, ds: "DER2", linea: "ND" as const, rotte: 70, fonte: "fattura" as const })),
    ];
    const calc = calcolaPeak(rotte, PEAK_2026);
    const der1 = calc.find((c) => c.ds === "DER1")!, der2 = calc.find((c) => c.ds === "DER2")!;
    const righe = righeVista([
      riga({ inizio: "2026-11-29", ds: "DER1", calcolato: der1.totale, pagato: 1000, delta: 1000 - der1.totale }),
      riga({ inizio: "2026-11-29", ds: "DER2", calcolato: der2.totale, pagato: null, esito: "In attesa di fattura" }),
    ], [], "2026-12-16");
    const c = correzioniRicavi(calc, rotte, PEAK_2026, [], righe);
    const pag = c.filter((x) => x.ds === "DER1"), stima = c.filter((x) => x.ds === "DER2");
    expect(Math.abs(pag.reduce((t, x) => t + x.importo, 0))).toBeLessThan(0.05); // spostato, non aggiunto
    expect(pag.find((x) => x.data === "2026-11-29")!.importo).toBeLessThan(0); // tolto dalla domenica (più la sua quota)
    expect(pag.filter((x) => x.data === "2026-12-01").every((x) => x.tipo === "pagato")).toBe(true);
    expect(stima.every((x) => x.tipo === "stima")).toBe(true);
    expect(Math.abs(stima.reduce((t, x) => t + x.importo, 0) - der2.totale)).toBeLessThan(0.05);
  });
});

describe("recap per DS", () => {
  it("somma pagato, calcolato e stima per DS; i totali tornano con i numeri in testa", async () => {
    const { recapPerDs } = await import("@/domain/incentivi/vista");
    const v = righeVista([
      riga({ inizio: "2026-11-08", ds: "DER1", calcolatoP1: 600, calcolatoP2: 400, calcolato: 1000, pagato: 990, delta: -10 }),
      riga({ inizio: "2026-11-15", ds: "DER1", calcolatoP1: 0, calcolatoP2: 500, calcolato: 500, pagato: null, esito: "In attesa di fattura" }),
      riga({ inizio: "2026-11-08", ds: "DLO2", calcolatoP2: 300, calcolato: 300, pagato: 200, delta: -100, esito: "Pagato in meno: valuta ricorso", scadenzaRicorso: "2026-12-20" }),
    ], [], "2026-12-16");
    const r = recapPerDs(v);
    expect(r.map((x) => [x.ds, x.pagato, x.calcolatoPagato, x.delta, x.stima, x.stagione, x.daContestare])).toEqual([["DER1", 990, 1000, -10, 500, 1500, 0], ["DLO2", 200, 300, -100, 0, 300, 100]]);
    const k = kpi(v, "2026-12-16");
    expect([r.reduce((t, x) => t + x.pagato, 0), r.reduce((t, x) => t + x.stagione, 0)]).toEqual([k.pagato, k.stagione]);
  });
});

describe("i testi della libreria, in parole", () => {
  it("settimane, date e sigle come si dicono", async () => {
    const { inParole, nomeLinea } = await import("@/domain/incentivi/vista");
    expect(nomeLinea("DLO2 ND")).toBe("DLO2 Next");
    expect(inParole("DLO2 2026-W49: fattura incentivo attesa entro il 2026-12-26, non arrivata")).toBe("DLO2 sett. 49: fattura incentivo attesa entro il 26/12/2026, non arrivata");
    expect(inParole("DER1 SD 2026-W52: mancano 9 rotte nella settimana per il livello 2")).toBe("DER1 Same day sett. 52: mancano 9 rotte nella settimana per il livello 2");
    expect(inParole("DLO4 2026-W47: Amazon conta circa 3 rotte in piu' del registro fatture")).toBe("DLO4 sett. 47: Amazon conta circa 3 rotte in più di quelle che abbiamo in fattura");
  });
});

describe("perché una DS prende poco incentivo", () => {
  it("separa baseline alta, poche rotte, sopra la mediana e solo P1", async () => {
    const { perchePerDs } = await import("@/domain/incentivi/vista");
    const giorni = ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
    // dati inventati: baseline del kit (DER1 39, DER2 54, DLO2 34, DLO4 34, DLO5 39)
    const al = (ds: string, n: number) => giorni.map((data) => ({ data, ds, linea: "ND" as const, rotte: n, fonte: "fattura" as const }));
    const rotte: RotteGiorno[] = [...al("DLO2", 80), ...al("DLO4", 75), ...al("DER1", 70), ...al("DER2", 60), ...al("DLO5", 45), ...al("DVN5", 8)];
    const r = perchePerDs(calcolaPeak(rotte, PEAK_2026), PEAK_2026);
    const m = Object.fromEntries(r.map((x) => [x.ds, x.motivo]));
    expect(m).toMatchObject({ DLO2: "sopra", DLO4: "sopra", DER1: "sopra", DER2: "baseline", DLO5: "rotte", DVN5: "solo_p1" });
    expect(r.find((x) => x.ds === "DER2")!.frase).toMatch(/^Rotte di partenza alte\. 60 rotte al giorno, rotte di partenza 54: 6 rotte in più al giorno \(sopra quelle di partenza: 11%;/);
    expect(r.find((x) => x.ds === "DLO5")!.frase).toMatch(/^Poche rotte: 45 al giorno, contro 70 della station a metà classifica/);
    expect(r[0].ds).toBe("DLO2"); // in ordine di incentivo
  });
});
