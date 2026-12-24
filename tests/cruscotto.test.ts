import { describe, expect, it } from "vitest";
import { cruscotto, meseCompleto, tagliMesi, type FattGiorno, type Ingresso } from "@/domain/cruscotto";
import { paginaIniziale } from "@/components/navModel";

const f = (ds: string, data: string, classe: string, quantita: number, avere: number): FattGiorno => ({ ds, data, classe, quantita, avere });
// ottobre 2030 completo (fuel fino al 31), novembre fino a sabato 16
const fatture: FattGiorno[] = [
  f("PROVA1", "2030-10-10", "ND_STANDARD", 100, 28000), f("PROVA1", "2030-10-20", "ND_STANDARD", 50, 14000), f("PROVA1", "2030-10-31", "EXTRA_CARBURANTE", 15000, 3240),
  f("PROVA1", "2030-11-05", "ND_STANDARD", 40, 11200), f("PROVA1", "2030-11-12", "SD_A", 10, 1500), f("PROVA1", "2030-11-12", "EXTRA_CARBURANTE", 5000, 1080),
  f("PROVA2", "2030-10-31", "EXTRA_CARBURANTE", 1000, 216), f("PROVA2", "2030-10-15", "ND_STANDARD", 20, 5600), f("PROVA2", "2030-11-14", "EXTRA_CARBURANTE", 500, 108), f("PROVA2", "2030-11-14", "ND_STANDARD", 5, 1400),
];
const base: Ingresso = {
  oggi: "2030-12-02", fatture, dsList: ["PROVA1", "PROVA2"],
  q8: [{ ds: "PROVA1", giorno: "2030-10-12", litri: 2000, euro: 3600 }, { ds: "PROVA1", giorno: "2030-11-10", litri: 500, euro: 900 }, { ds: "PROVA1", giorno: "2030-11-25", litri: 900, euro: 9999 }],
  forecast: [{ ds: "PROVA1", data: "2030-11-05", rotte: 45 }, { ds: "PROVA1", data: "2030-11-12", rotte: 15 }, { ds: "PROVA1", data: "2030-11-28", rotte: 99 }],
  picchi: [{ ds: "PROVA1", settimana: "2030-12-01", week: 49, picco: 30, parziale: false }, { ds: "PROVA1", settimana: "2030-12-08", week: 50, picco: 42, parziale: false }, { ds: "PROVA2", settimana: "2030-12-01", week: 49, picco: 20, parziale: false }, { ds: "PROVA2", settimana: "2030-12-08", week: 50, picco: 5, parziale: false }],
  personale: [{ mese: "2030-10", pop: "SIC", ds: "PROVA1", importo: 15000, fonte: "consuntivo" }, { mese: "2030-10", pop: "STD", ds: "PROVA1", importo: 7500, fonte: "stima" }, { mese: "2030-11", pop: "SIC", ds: "PROVA1", importo: 99999, fonte: "stima" }, { mese: "2030-11", pop: "STD", ds: "PROVA1", importo: 99999, fonte: "stima" }],
  mesiCosti: ["2030-10"], // i mesi buoni di «Quanto costa una rotta»: li decide il Conto economico, non il Cruscotto
  flotta: { PROVA1: { attivi: 35, officina: 3, sostitutivi: 2 }, PROVA2: { attivi: 10, officina: 0, sostitutivi: 0 } },
  sic: { PROVA1: 12, PROVA2: 4 }, std: { PROVA1: 20 },
};
const c = cruscotto(base);
const p1 = c.righe[0];

describe("cruscotto", () => {
  it("trova l'ultimo mese completo e il mese in corso", () => {
    expect(c.mesePrec).toBe("2030-10");
    expect(c.meseCorr).toBe("2030-11");
    expect(c.taglioCorrMax).toBe("2030-11-16");
    expect(meseCompleto({ A: "2030-10-31", B: "2030-10-26" }, "2030-10")).toBe(false);
  });
  it("fatturato: mese completo, mese in corso e stessi giorni del mese prima", () => {
    expect(p1.fattPrec).toBe(45240);
    expect(p1.fattCorr).toBe(13780);
    expect(p1.fattPrecStessiGiorni).toBe(28000); // solo fino al 16
  });
  it("rotte dell'anno e del mese contro il forecast degli stessi giorni", () => {
    expect(p1.rotteYtd).toBe(200);
    expect(p1.rotteCorr).toBe(50);
    expect(p1.rotteForecast).toBe(60); // il 28 è dopo il taglio
    expect(c.righe[1].rotteForecast).toBeNull();
  });
  it("carburante per rotta lordo e netto, fino all'ultimo giorno fatturato", () => {
    expect(p1.q8Ytd).toBe(4500); // il rifornimento del 25/11 è dopo il taglio
    expect(p1.rimborsoYtd).toBe(4320);
    expect(p1.carbLordo).toBe(22.5);
    expect(p1.carbNetto).toBe(0.9);
  });
  it("personale per rotta solo sui mesi della media", () => {
    expect(c.mesiPersonale).toEqual(["2030-10"]);
    expect(p1.rottePers).toBe(150);
    expect([p1.persSicRotta, p1.persStdRotta, p1.persTotRotta]).toEqual([100, 50, 150]);
    expect(c.fontiPersonale).toEqual(["SIC consuntivo", "STD stima"]);
    expect(c.mesiFuori).toEqual([]);
  });
  it("capacità: rotta massima e furgoni liberi", () => {
    expect(p1.rottaMax).toMatchObject({ valore: 42, week: 50 });
    expect(p1.furgoniLiberi).toBe(-5); // 35 in servizio + 2 sostitutivi che coprono 2 dei 3 in officina − 42
    expect(p1.flotta.totale).toBe(37); // disponibili: i sostitutivi coprono i guasti, non si sommano
    // in tutto servono 42 + 20: il giorno più pieno di ogni station, anche in settimane diverse (nella stessa settimana sarebbero 50)
    expect(c.totale.rottaMax).toEqual({ valore: 62, week: null, settimana: null, parziale: false });
    expect(c.totale.flotta.totale).toBe(47); expect(c.totale.furgoniLiberi).toBe(-15);
    // tutte nella stessa settimana: la settimana si dice
    expect(cruscotto({ ...base, picchi: base.picchi.filter((p) => p.week === 50) }).totale.rottaMax).toMatchObject({ valore: 47, week: 50, settimana: "2030-12-08" });
    // di una station manca il forecast: il totale manca, non è la somma delle altre
    const senza = cruscotto({ ...base, picchi: base.picchi.filter((p) => p.ds === "PROVA1") });
    expect(senza.righe[0].rottaMax!.valore).toBe(42); expect(senza.totale.rottaMax).toBeNull(); expect(senza.totale.furgoniLiberi).toBeNull();
    expect(c.totale.sic).toBe(16);
  });
  it("rotta massima settimana per settimana", () => {
    expect(c.rotteMax.map((w) => [w.week, w.perDs.PROVA1?.valore, w.perDs.PROVA2?.valore, w.totale])).toEqual([[49, 30, 20, 50], [50, 42, 5, 47]]);
  });
  // titolare 24/12/2026: personale e furgoni per rotta con gli stessi mesi e le stesse righe di «Quanto costa una rotta»
  it("furgoni e personale per rotta: gli stessi mesi per tutte le station, interi, e il totale è la somma delle station", () => {
    const m = cruscotto({ ...base, mesiCosti: ["2030-10", "2030-11"], personale: [...base.personale!, { mese: "2030-10", pop: "SIC", ds: "PROVA2", importo: 2500, fonte: "consuntivo" }],
      mezzi: [{ mese: "2030-09", ds: "PROVA1", importo: 900 }, { mese: "2030-10", ds: "PROVA1", importo: 3000, certo: true }, { mese: "2030-11", ds: "PROVA1", importo: 6000 }, { mese: "2030-10", ds: "PROVA2", importo: 1000, certo: true }] });
    expect(m.mesiMezzi).toEqual(["2030-10", "2030-11"]); expect(m.mesiPersonale).toEqual(m.mesiMezzi); expect(m.mesiMezziStimati).toEqual(["2030-11"]);
    expect([m.righe[0].mezzi, m.righe[0].rotteMezzi, m.righe[0].mezziRotta]).toEqual([9000, 200, 45]); // mesi interi: niente quote di giorni
    expect([m.totale.mezzi, m.totale.rotteMezzi, m.totale.rottePers]).toEqual([10000, 225, 225]);
    expect(m.totale.mezziRotta).toBe(44.44);
    expect(m.totale.persSic).toBe(117499);
    expect(c.righe[0].mezziRotta).toBeNull(); // il costo dei furgoni non c'è
  });
  it("i costi senza una station restano scritti e non entrano nella media", () => {
    const na = [{ voce: "furgoni" as const, mese: "2030-10", importo: -600 }, { voce: "personale" as const, mese: "2030-10", importo: 1700 }, { voce: "furgoni" as const, mese: "2030-11", importo: 50 }];
    const m = cruscotto({ ...base, nonAttribuito: na, mezzi: [{ mese: "2030-10", ds: "PROVA1", importo: 3000, certo: true }, { mese: "2030-10", ds: "", importo: -600, certo: true }],
      personale: [{ mese: "2030-10", pop: "SIC", ds: "PROVA1", importo: 15000, fonte: "contabilità" }, { mese: "2030-10", pop: "SIC", ds: "", importo: 1700, fonte: "contabilità" }, { mese: "2030-10", pop: "STD", ds: "PROVA1", importo: 7500, fonte: "contabilità" }] });
    expect([m.righe[0].mezzi, m.totale.mezzi]).toEqual([3000, 3000]);
    expect([m.righe[0].persSic, m.totale.persSic]).toEqual([15000, 15000]);
    expect(m.fontiPersonale).toEqual(["SIC contabilità", "STD contabilità"]);
    expect(m.nonAttribuito).toEqual(na.slice(0, 2)); // solo i mesi della media
  });
  it("un mese con le fatture complete ma senza una voce resta fuori, e si dice cosa manca; senza Conto economico i numeri mancano", () => {
    const m = cruscotto({ ...base, mesiCosti: [], mancanoAiMesi: { "2030-10": ["PROVA1: pedaggi"] } });
    expect(m.mesiFuori).toEqual([{ mese: "2030-10", mancanti: ["PROVA1: pedaggi"] }]);
    expect([m.totale.persTotRotta, m.totale.mezziRotta]).toEqual([null, null]);
    const n = cruscotto({ ...base, mesiCosti: null, mezzi: null });
    expect([n.totale.persTotRotta, n.totale.mezziRotta, n.mesiFuori]).toEqual([null, null, []]);
  });
  it("senza dati non si rompe", () => {
    const v = cruscotto({ ...base, fatture: [], q8: [], forecast: [], picchi: [], personale: [] });
    expect(v.mesePrec).toBeNull();
    expect(v.totale.carbLordo).toBeNull();
    expect(v.totale.rottaMax).toBeNull();
  });
});

describe("pagina iniziale", () => {
  it("il titolare atterra su «In breve» (dal 20/12/2026; prima la panoramica, poi il Cruscotto se le pagine prima sono nascoste)", () => {
    expect(paginaIniziale("ADMIN", [], true)).toBe("/inizio");
    expect(paginaIniziale("ADMIN", ["/inizio"], true)).toBe("/panoramica");
    expect(paginaIniziale("ADMIN", ["/inizio", "/panoramica"], true)).toBe("/cruscotto");
    expect(paginaIniziale("ADMIN", ["/inizio", "/cruscotto"])).toBe("/home");
  });
});

describe("Modifiche - Carburante spostate nel rimborso", () => {
  it("contano nel rimborso ma non spostano l'ultimo giorno fatturato", () => {
    const righe = [f("PROVA1", "2030-11-05", "EXTRA_CARBURANTE", 5000, 1080), { ...f("PROVA1", "2030-11-27", "EXTRA_CARBURANTE", 0, 50), modifica: true }];
    expect(tagliMesi(righe, ["2030-11"], ["PROVA1"])["2030-11"].PROVA1).toBe("2030-11-09");
  });
});

describe("carburante del Cruscotto: solo i giorni con fattura e rifornimenti", () => {
  it("i giorni fatturati senza Q8 non diventano un risparmio", async () => {
    const { cruscotto } = await import("@/domain/cruscotto");
    const fatture = [
      // rimborso carburante in fattura per tutto il mese (fino al 31/01) e una rotta al giorno
      ...Array.from({ length: 31 }, (_, i) => { const d = `2026-01-${String(i + 1).padStart(2, "0")}`; return [
        { ds: "PRV1", data: d, classe: "EXTRA_CARBURANTE", quantita: 0, avere: 10 },
        { ds: "PRV1", data: d, classe: "ND_STANDARD", quantita: 1, avere: 300 },
      ]; }).flat(),
      { ds: "PRV1", data: "2026-02-01", classe: "EXTRA_CARBURANTE", quantita: 0, avere: 10 },
    ];
    // rifornimenti Q8 caricati solo fino al 10/01: 12 € al giorno
    const q8 = Array.from({ length: 10 }, (_, i) => ({ ds: "PRV1", giorno: `2026-01-${String(i + 1).padStart(2, "0")}`, litri: 1, euro: 12 }));
    const c = cruscotto({ oggi: "2026-02-02", dsList: ["PRV1"], fatture, q8, forecast: [], picchi: [], personale: [], flotta: {}, sic: {}, std: {} } as never);
    const r = c.righe[0];
    expect(r.carbFinoAl).toBe("2026-01-10");
    expect(r.q8Ytd).toBe(120);
    expect(r.rimborsoYtd).toBe(100); // solo i 10 giorni con i rifornimenti, non 310
    expect(r.carbNetto).toBe(2); // (120 − 100) ÷ 10 rotte: resta a carico, non un risparmio finto
  });
});
