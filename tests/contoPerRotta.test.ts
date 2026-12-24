import { describe, expect, it } from "vitest";
import { ASPETTA_FATTURE, nomeVoceRotta, meseAmazon, meseBuono, perRotta, periodo, totaleCosti, type MeseCosti } from "@/domain/conto/perRotta";
import { rigaConto, type Completezza, type RigaConto } from "@/domain/conto/economico";
import { eEnergiaElettrica } from "@/domain/consuntivo/completo";

const mese = (x: Partial<MeseCosti> & { mese: string }): MeseCosti => ({ rotte: 1000, intero: true, ricavi: 400_000, costi: { personale: 250_000, furgoni: 60_000, carburante: 18_000, elettricita: 600, pedaggi: 400, parcheggi: 0, altri: 5_000 }, elettriche: 100, normali: 900, mancanti: [], stime: [], ...x });

describe("costi per rotta (Amazon e GLS)", () => {
  it("ogni voce divisa per tutte le rotte: le voci sommate danno il costo di una rotta", () => {
    const m = mese({ mese: "2031-03" }), p = perRotta(m);
    expect(p.voci).toEqual({ personale: 250, furgoni: 60, carburante: 18, elettricita: 0.6, pedaggi: 0.4, parcheggi: 0, altri: 5 });
    expect(p.totale).toBe(334);
    expect(Object.values(p.voci).reduce((s, v) => s! + v!, 0)).toBeCloseTo(p.totale!, 6);
    expect([p.ricavo, p.margine]).toEqual([400, 66]);
  });
  it("regola del titolare: il carburante solo sulle rotte normali, l'elettricità solo su quelle elettriche", () => {
    const p = perRotta(mese({ mese: "2031-03" }));
    expect(p.carburanteNormale).toBe(20); // 18.000 ÷ 900
    expect(p.elettricitaElettrica).toBe(6); // 600 ÷ 100
    // senza sapere quali rotte sono elettriche non si divide: manca, non è zero
    const senza = perRotta(mese({ mese: "2031-03", elettriche: null, normali: null }));
    expect([senza.carburanteNormale, senza.elettricitaElettrica]).toEqual([null, null]);
  });
  it("mancante non è zero: un mese senza rotte, non intero o con una voce che manca non entra nelle medie", () => {
    expect(meseBuono(mese({ mese: "2031-01" }))).toBe(true);
    expect(meseBuono(mese({ mese: "2031-01", rotte: null }))).toBe(false);
    expect(meseBuono(mese({ mese: "2031-01", intero: false }))).toBe(false);
    expect(meseBuono(mese({ mese: "2031-01", mancanti: ["carburante"] }))).toBe(false);
    const buco = mese({ mese: "2031-01", costi: { personale: 250_000, furgoni: 60_000, carburante: null, pedaggi: 400 } });
    expect(totaleCosti(buco)).toBeNull();
    expect(meseBuono(buco)).toBe(false);
    expect(perRotta(buco).totale).toBeNull();
    expect(perRotta(mese({ mese: "2031-01", rotte: null })).voci.personale).toBeNull();
  });
  it("periodo: costi sommati ÷ rotte sommate (non la media delle medie), solo sui mesi buoni", () => {
    const a = mese({ mese: "2031-01", rotte: 1000 }), b = mese({ mese: "2031-02", rotte: 3000, ricavi: 900_000, costi: { personale: 600_000, furgoni: 120_000, carburante: 60_000, elettricita: 1_800, pedaggi: 600, parcheggi: 0, altri: 3_000 }, elettriche: 300, normali: 2700 });
    const fuori = mese({ mese: "2031-03", intero: false, rotte: 500 });
    const p = periodo([a, b, fuori]);
    expect(p.mesi).toEqual(["2031-01", "2031-02"]);
    expect(p.rotte).toBe(4000);
    expect(p.totaleCosti).toBe(334_000 + 785_400);
    expect(p.totale).toBe(279.85);
    expect(p.voci.personale).toEqual({ euro: 850_000, rotte: 4000, perRotta: 212.5, mesi: 2 });
    // sulle sue rotte, e negli stessi mesi diviso per tutte le rotte
    expect(p.carburante).toEqual({ mesi: ["2031-01", "2031-02"], euro: 78_000, rotte: 3600, perRotta: 21.67, tutte: { rotte: 4000, perRotta: 19.5 } });
    expect(p.elettricita).toEqual({ mesi: ["2031-01", "2031-02"], euro: 2_400, rotte: 400, perRotta: 6, tutte: { rotte: 4000, perRotta: 0.6 } });
    expect(p.energiaPedaggi.perRotta).toBe(20.35); // (78.000 + 2.400 + 1.000) ÷ 4.000
    expect([p.ricavo, p.margine]).toEqual([325, 45.15]);
  });
  it("una voce che c'è solo in alcuni mesi (l'elettricità senza contabilità) si calcola sui suoi mesi, e lo dice", () => {
    const con = mese({ mese: "2031-01" });
    const senza = mese({ mese: "2031-02", costi: { personale: 250_000, furgoni: 60_600, carburante: 18_000, pedaggi: 400, parcheggi: 0, altri: 5_000 } });
    const p = periodo([con, senza]);
    expect(p.mesi).toHaveLength(2);
    expect(p.voci.elettricita).toEqual({ euro: 600, rotte: 1000, perRotta: 0.6, mesi: 1 });
    expect(p.totale).toBe(334); // il totale conta tutto quello che ogni mese ha
    expect(p.elettricita.mesi).toEqual(["2031-01"]);
    expect(p.carburante.mesi).toEqual(["2031-01", "2031-02"]);
    expect(periodo([]).totale).toBeNull();
  });
  it("i fornitori dell'energia elettrica sono Gewiss e JoinOn", () => {
    expect(["GEWISS SPA", "JoinOn", "JOIN ON SRL"].every(eEnergiaElettrica)).toBe(true);
    expect(["KUWAIT PETROLEUM ITALIA SPA", "TELEPASS SPA", ""].some(eEnergiaElettrica)).toBe(false);
  });
  it("i pedaggi di Amazon si chiamano «Pedaggi e Area C», quelli di GLS «Pedaggi»; le altre voci non cambiano", () => {
    expect(nomeVoceRotta("pedaggi", "amazon")).toBe("Pedaggi e Area C");
    expect(nomeVoceRotta("pedaggi", "gls")).toBe("Pedaggi");
    expect(nomeVoceRotta("furgoni", "amazon")).toBe(nomeVoceRotta("furgoni", "gls"));
  });
});

describe("un mese di Amazon dal Conto economico (Quanto costa una rotta e Cruscotto)", () => {
  const f = (valore: number | null) => ({ valore, fonte: "prova" });
  const riga = (x: { ricavi?: number | null; pedaggi?: number | null; completezza?: Completezza }): RigaConto => rigaConto("Amazon", f(x.ricavi === undefined ? 400_000 : x.ricavi), { personale: f(250_000), mezzi: f(60_000), carburante: f(18_000), pedaggi: f(x.pedaggi === undefined ? 400 : x.pedaggi), parcheggi: f(0), altri: f(null) });
  const con = (r: RigaConto, completezza: Completezza): RigaConto => ({ ...r, completezza });
  const ok: Completezza = { stato: "stima", ricaviFinoAl: null, mancanti: [], stime: ["personale (stima)"] };
  it("buono solo con le fatture di tutto il mese e nessuna voce che manca", () => {
    const m = meseAmazon("2031-03", con(riga({}), ok), 1000)!;
    expect(meseBuono(m)).toBe(true); expect(m.costi.furgoni).toBe(60_000); expect("altri" in m.costi).toBe(false);
    expect(meseBuono(meseAmazon("2031-03", con(riga({}), { ...ok, stato: "parziale", ricaviFinoAl: "2031-03-15" }), 1000)!)).toBe(false);
    expect(meseBuono(meseAmazon("2031-03", con(riga({ pedaggi: null }), { ...ok, stato: "mancante", mancanti: ["DER1: pedaggi"] }), 1000)!)).toBe(false);
    expect(meseBuono(meseAmazon("2031-03", con(riga({}), ok), 0)!)).toBe(false);
    expect(meseAmazon("2031-03", riga({ ricavi: null }), 0)).toBeNull();
    // fatturato fino all'ultimo giorno: non mancano fatture del mese, si aspetta la prima di quello dopo
    const fino = (d: string) => meseAmazon("2031-03", con(riga({}), { ...ok, stato: "parziale", ricaviFinoAl: d }), 1000)!;
    expect(fino("2031-03-15").mancanti).toEqual(["fatture solo fino al 15/03/2031"]);
    expect(fino("2031-03-31").mancanti).toEqual([ASPETTA_FATTURE]); expect(meseBuono(fino("2031-03-31"))).toBe(false);
  });
});
