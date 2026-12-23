import { describe, it, expect } from "vitest";
import { annoPrima, compagniaMail, confronto, mesePrima, nomeMese, periodoNoleggio, quotaNelMese, quotePerAppalto, splitCosti, type DateMezzo, type RigaCosto } from "@/domain/flotta/costiMese";
import { lettoreStation, nelMese, parlaDiSpostamento, periodiDelMezzo, spostamentiDaNota, stationIl, storiaConNote } from "@/domain/flotta/spostamenti";

const v = (compagnia: string | null, canone: number | null, amazon = true, stimato = false) => ({ compagnia, canone, amazon, stimato });

describe("costo dei furgoni per compagnia di noleggio", () => {
  it("ALD e ALD MT in una riga; Amazon e GLS separati; canoni stimati contati a parte", () => {
    const r = splitCosti([v("ALD", 500), v("ALD MT", 900, true, true), v("Europcar", 1000), v("ALD", 600, false), v(null, null)]);
    expect(r).toEqual([
      { appalto: "AMAZON", compagnia: "ALD", mezzi: 2, canone: 1400, stimati: 1, parziali: 0, senzaCanone: 0 },
      { appalto: "AMAZON", compagnia: "Europcar", mezzi: 1, canone: 1000, stimati: 0, parziali: 0, senzaCanone: 0 },
      { appalto: "AMAZON", compagnia: "Senza compagnia", mezzi: 1, canone: 0, stimati: 0, parziali: 0, senzaCanone: 1 },
      { appalto: "GLS", compagnia: "ALD", mezzi: 1, canone: 600, stimati: 0, parziali: 0, senzaCanone: 0 },
    ]);
    expect([compagniaMail("ALD MT"), compagniaMail("Aldo Rent"), compagniaMail("")]).toEqual(["ALD", "Aldo Rent", "Senza compagnia"]);
  });
  it("differenze sul mese prima e sull'anno prima; senza dato la differenza resta vuota", () => {
    const riga = (compagnia: string, canone: number, appalto: "AMAZON" | "GLS" = "AMAZON"): RigaCosto => ({ appalto, compagnia, mezzi: null, canone, stimati: 0 });
    const c = confronto("AMAZON", [riga("ALD", 1400), riga("Europcar", 1000), riga("ALD", 600, "GLS")], [riga("ALD", 1000), riga("Hertz", 300)], null);
    expect(c.righe.map((r) => [r.compagnia, r.canone, r.dPrec, r.dAnno])).toEqual([["ALD", 1400, 400, null], ["Europcar", 1000, 1000, null], ["Hertz", 0, -300, null]]);
    expect(c.totale).toMatchObject({ canone: 2400, prec: 1300, dPrec: 1100, anno: null, dAnno: null });
    // nessun dato per il mese prima di quell'appalto: differenza vuota, non zero
    expect(confronto("GLS", [riga("ALD", 600, "GLS")], [riga("ALD", 1000)], null).totale.dPrec).toBeNull();
  });
  it("mesi di confronto e nomi", () => {
    expect([mesePrima("2026-11"), mesePrima("2026-01"), annoPrima("2026-11"), nomeMese("2026-11")]).toEqual(["2026-10", "2025-12", "2025-11", "novembre 2026"]);
  });
});

// Richiesta n. 11 del sito (23/12/2026): il canone conta in proporzione ai giorni a noleggio nel mese.
describe("costo dei furgoni: mezzi arrivati o cessati a metà mese", () => {
  const m = (x: Partial<DateMezzo>): DateMezzo => ({ dismesso: false, inizio: null, fine: null, storia: [], ...x });
  it("in flotta: tutto il mese, anche con la fine del contratto passata; arrivato il 20 dicembre: 12 giorni su 31", () => {
    expect(quotaNelMese("2026-12", m({ inizio: "2025-03-01", fine: "2026-06-30" }))).toBe(1);
    expect(quotaNelMese("2026-12", m({}))).toBe(1); // senza date: da sempre
    expect(quotaNelMese("2026-12", m({ inizio: "2026-12-20" }))).toBeCloseTo(12 / 31);
    expect(quotaNelMese("2026-12", m({ inizio: "2027-01-05" }))).toBe(0);
  });
  it("cessato: fino al giorno dell'uscita dall'ultima station; senza storia chiusa vale la fine del contratto; senza date non si conta", () => {
    // riconsegnato il 15/12: la fine del contratto vecchia (giugno) non conta, conta l'uscita scritta dalla Lista Targhe
    expect(quotaNelMese("2026-12", m({ dismesso: true, inizio: "2025-01-10", fine: "2026-06-18", storia: [{ da: "2025-01-10", a: "2026-12-15" }] }))).toBeCloseTo(15 / 31);
    expect(quotaNelMese("2026-12", m({ dismesso: true, fine: "2026-12-10", storia: [{ da: "2025-01-10", a: null }] }))).toBeCloseTo(10 / 31);
    expect(quotaNelMese("2026-12", m({ dismesso: true, fine: "2026-11-30" }))).toBe(0);
    expect(quotaNelMese("2026-12", m({ dismesso: true }))).toBe(0);
    expect(periodoNoleggio(m({ dismesso: true })).noto).toBe(false);
  });
  it("un contratto rinnovato a metà mese non toglie i giorni prima: vale la data più vecchia", () => {
    expect(quotaNelMese("2026-12", m({ inizio: "2026-12-15", storia: [{ da: "2026-07-08", a: null }] }))).toBe(1);
  });
  it("la somma tiene conto dei giorni: mezzi contati, di cui in parte, e canone in proporzione", () => {
    const r = splitCosti([{ compagnia: "ALD", canone: 620, amazon: true, stimato: false, quota: 1 }, { compagnia: "ALD", canone: 620, amazon: true, stimato: false, quota: 15 / 31 }, { compagnia: "ALD", canone: 620, amazon: true, stimato: false, quota: 0 }, { compagnia: "Hertz", canone: null, amazon: true, stimato: false, quota: 0.5 }]);
    expect(r).toEqual([{ appalto: "AMAZON", compagnia: "ALD", mezzi: 2, canone: 920, stimati: 0, parziali: 1, senzaCanone: 0 }, { appalto: "AMAZON", compagnia: "Hertz", mezzi: 1, canone: 0, stimati: 0, parziali: 1, senzaCanone: 1 }]);
  });
});

// Titolare 23/12/2026: «anche se sono stati spostati, che lo leggi dalle note, cambia da lì il costo».
describe("spostamenti dei mezzi letti dalle note", () => {
  const st = lettoreStation(["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DVN1", "DLZ2", "GLS"]);
  it("legge le forme usate nelle schede; quello che non ha una station e una data non lo inventa", () => {
    expect(spostamentiDaNota("IN GLS FINO AL 22/12/2026", st)).toEqual([{ prima: "GLS", dopo: null, dal: "2026-12-23" }]);
    expect(spostamentiDaNota("FINO AL 7/12/2026 IN DLO5", st)).toEqual([{ prima: "DLO5", dopo: null, dal: "2026-12-08" }]);
    expect(spostamentiDaNota("FINO IL GIONRO 27/6/2026 IN der1", st)).toEqual([{ prima: "DER1", dopo: null, dal: "2026-06-28" }]);
    expect(spostamentiDaNota("spostata da DVN1 a GLS in data 07/04/2026", st)).toEqual([{ prima: "DVN1", dopo: "GLS", dal: "2026-04-07" }]);
    expect(spostamentiDaNota("trasferito da castelmaggiore a DLZ2 in data 26.03.2026", st)).toEqual([{ prima: "GLS", dopo: "DLZ2", dal: "2026-03-26" }]);
    expect(spostamentiDaNota("presa da DLO5 in data 11/12/2025 · canone stimato il 23/12/2026: mediana di 4 mezzi", st)).toEqual([{ prima: "DLO5", dopo: null, dal: "2025-12-11" }]);
    expect(spostamentiDaNota("fino al 16.12 su DLO5", st)).toEqual([{ prima: "DLO5", dopo: null, dal: null, senzaAnno: { giorno: 16, mese: 12, giornoDopo: true } }]);
    expect(spostamentiDaNota("IN GLS FINO AL 31/12/2026", st)[0].dal).toBe("2027-01-01");
    for (const n of ["PASSATI DA GLS A DLO2", "trasferito in gls da DLO2", "IN XYZ9 FINO AL 22/12/2026", "IN GLS FINO AL 31/02/2026", "CASSONATO", null]) expect(spostamentiDaNota(n, st)).toEqual([]);
    expect([parlaDiSpostamento("PASSATI DA GLS A DLO2"), parlaDiSpostamento("CASSONATO"), parlaDiSpostamento("canone stimato il 23/12/2026")]).toEqual([true, false, false]);
  });
  it("la data della nota corregge il giorno dello spostamento che il sito ha registrato dopo", () => {
    // il sito ha letto il cambio il 23/12; la nota dice che era in GLS fino al 21/12
    const l = storiaConNote([{ station: "GLS", da: "2026-10-19", a: "2026-12-23" }, { station: "DER2", da: "2026-12-23", a: null }], "IN GLS FINO AL 21/12/2026", st);
    expect(l.periodi).toEqual([{ station: "GLS", da: "2026-10-19", a: "2026-12-21" }, { station: "DER2", da: "2026-12-22", a: null }]);
    expect(l.usati).toEqual([{ prima: "GLS", dal: "2026-12-22" }]); expect(l.nonUsati).toEqual([]);
    // senza anno: l'anno che porta la data più vicino al cambio registrato
    expect(storiaConNote([{ station: "GLS", da: "2026-07-08", a: "2026-11-19" }, { station: "DER2", da: "2026-11-19", a: null }], "IN GLS FINO AL 16/11", st).periodi[1].da).toBe("2026-11-17");
  });
  it("non tocca la storia se il passaggio non c'è, è lontano, o riguarda un'altra station: la nota resta tra le non usate", () => {
    const storia = [{ station: "DVN1", da: "2026-07-08", a: null }];
    const l = storiaConNote(storia, "fino al 16.12 su DLO5", st);
    expect(l.periodi).toEqual(storia); expect(l.usati).toEqual([]); expect(l.nonUsati).toHaveLength(1); expect(nelMese(l.nonUsati[0], "2026-12")).toBe(true); expect(nelMese(l.nonUsati[0], "2026-11")).toBe(false);
    // uno spostamento di un anno e mezzo prima non corregge un cambio di adesso
    const vecchia = [{ station: "DLO5", da: "2026-07-08", a: "2026-12-17" }, { station: "DVN1", da: "2026-12-17", a: null }];
    expect(storiaConNote(vecchia, "IN DLO5 FINO AL 28/01/2025", st).periodi).toEqual(vecchia);
    // la nota dice «verso GLS», la storia va verso DER2: non è lo stesso spostamento
    expect(storiaConNote([{ station: "DVN1", da: "2026-01-01", a: "2026-04-10" }, { station: "DER2", da: "2026-04-10", a: null }], "spostata da DVN1 a GLS in data 07/04/2026", st).usati).toEqual([]);
    const senza = storiaConNote(storia, "PASSATI DA GLS A DLO2", st); expect(senza.senzaData).toBe(true); expect(senza.periodi).toEqual(storia);
  });
  it("in che station era un giorno: nei buchi vale l'ultima conosciuta, senza storia quella della scheda", () => {
    const p = [{ station: "DLO4", da: "2025-09-24", a: "2026-05-12" }, { station: "DLZ2", da: "2026-12-17", a: null }];
    expect([stationIl("2026-01-10", p, "X"), stationIl("2026-08-01", p, "X"), stationIl("2026-12-20", p, "X"), stationIl("2025-01-01", p, "X"), stationIl("2026-12-20", [], "DER1")]).toEqual(["DLO4", "DLO4", "DLZ2", "DLO4", "DER1"]);
  });
  it("un furgone passato da GLS ad Amazon a metà mese costa a ognuno per i suoi giorni, e la somma è il mese intero", () => {
    const storia = [{ station: "GLS", da: "2026-10-19", a: "2026-12-23" }, { station: "DER2", da: "2026-12-23", a: null }];
    const letta = storiaConNote(storia, "IN GLS FINO AL 21/12/2026", st);
    const q = quotePerAppalto("2026-12", { dismesso: false, inizio: "2026-10-19", fine: null, storia }, letta.periodi, "DER2", (s) => s !== "GLS");
    expect(q.GLS).toBeCloseTo(21 / 31); expect(q.AMAZON).toBeCloseTo(10 / 31); expect(q.GLS + q.AMAZON).toBeCloseTo(1);
    // un mese intero dà 1 esatto: altrimenti tutti i mezzi risulterebbero «in parte»
    expect(quotePerAppalto("2026-12", { dismesso: false, inizio: null, fine: null, storia: [] }, [], "DER1", () => true)).toEqual({ AMAZON: 1, GLS: 0 });
    // cessato il 15: solo i suoi giorni, tutti dove stava
    const c = quotePerAppalto("2026-12", { dismesso: true, inizio: null, fine: null, storia: [{ da: "2026-01-01", a: "2026-12-15" }] }, [{ station: "GLS", da: "2026-01-01", a: "2026-12-15" }], "GLS", (s) => s !== "GLS");
    expect(c.AMAZON).toBe(0); expect(c.GLS).toBeCloseTo(15 / 31);
  });
  it("i periodi per il Conto economico: con le note il giorno dello spostamento non si conta due volte", () => {
    const v = { stato: "ATTIVO", compagnia: "ALD", canone: 620, inizio: "2026-10-19", fine: null, station: "DER2", note: "IN GLS FINO AL 21/12/2026", storia: [{ station: "GLS", da: "2026-10-19", a: "2026-12-23" }, { station: "DER2", da: "2026-12-23", a: null }] };
    expect(periodiDelMezzo(v, st).map((p) => [p.station, p.da, p.a])).toEqual([["GLS", "2026-10-19", "2026-12-21"], ["DER2", "2026-12-22", null]]);
    expect(periodiDelMezzo(v, st, false).map((p) => [p.station, p.da, p.a])).toEqual([["GLS", "2026-10-19", "2026-12-23"], ["DER2", "2026-12-23", null]]);
    // cessato senza storia: fino alla fine del contratto; cessato senza date: non conta
    expect(periodiDelMezzo({ ...v, stato: "DISMESSO", storia: [], fine: "2026-12-10" }, st)[0].a).toBe("2026-12-10");
    expect(periodiDelMezzo({ ...v, stato: "DISMESSO", storia: [], fine: null }, st)[0].a).toBe("1900-01-01");
  });
});
