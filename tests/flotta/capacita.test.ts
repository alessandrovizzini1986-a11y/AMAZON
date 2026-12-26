import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SETTIMANE_ROTTA_MAX, capacitaInsieme, settimanaPiuPiena } from "@/domain/flotta/capacita";
import { furgoniDisponibili } from "@/domain/flotta/stati";
import { picchiDaOggi, storico, type Giorno, type RigaStorico } from "@/domain/forecast/storico";
import { calibra } from "@/domain/forecast/tariffe";
import * as fc from "@/domain/forecast/storico";
import { cruscotto } from "@/domain/cruscotto";
import { addGiorni } from "@/domain/forecast/settimane";

// Titolare 24/12/2026: i furgoni di più station si sommano station per station, e contano i giorni da oggi in avanti. Dati inventati.
describe("furgoni in tutto: la somma delle station", () => {
  it("ognuna con il suo giorno più pieno, e un sostitutivo non copre un guasto di un'altra", () => {
    const aa = { attivi: 40, officina: 3, sostitutivi: 1 }, bb = { attivi: 60, officina: 0, sostitutivi: 5 };
    const c = capacitaInsieme([{ disponibili: furgoniDisponibili(aa), servono: 42 }, { disponibili: furgoniDisponibili(bb), servono: 50 }]);
    expect(c).toEqual({ disponibili: 101, servono: 92, liberi: 9 }); // sulla somma sarebbero 103: i 5 sostitutivi di BB coprirebbero i guasti di AA
  });
  it("se manca un pezzo manca il totale", () => {
    expect(capacitaInsieme([{ disponibili: 10, servono: null }, { disponibili: 5, servono: 4 }])).toEqual({ disponibili: 15, servono: null, liberi: null });
    expect(capacitaInsieme([])).toEqual({ disponibili: null, servono: null, liberi: null });
  });
  it("la settimana più piena: la più alta, a pari la prima; una parziale solo se non c'è altro", () => {
    const s = (settimana: string, picco: number, parziale = false) => ({ settimana, picco, parziale });
    expect(settimanaPiuPiena([s("2027-01-03", 60), s("2026-12-20", 60), s("2026-12-27", 90, true)])).toEqual(s("2026-12-20", 60));
    expect(settimanaPiuPiena([s("2026-12-27", 9, true)])!.picco).toBe(9);
    expect(settimanaPiuPiena([])).toBeNull();
  });
  it("Quanto sono giuste le rotte previste: «Ne servono» guarda le stesse tre settimane del Cruscotto, «Al massimo» dice quante ne guarda", () => {
    expect(SETTIMANE_ROTTA_MAX).toBe(3);
    const t = readFileSync("src/app/(app)/fatture-amazon/forecast/storico/StoricoClient.tsx", "utf8");
    expect(t).toContain("Ne servono, {SETTIMANE_ROTTA_MAX} sett."); expect(t).toContain("`Al massimo, ${settFut.length} sett.`");
    for (const f of ["src/lib/cruscotto.ts", "src/domain/forecast/storico.ts"]) expect(readFileSync(f, "utf8"), f).toContain("7 * SETTIMANE_ROTTA_MAX");
  });
  it("una regola sola: la usano Cruscotto, In breve, Totali a confronto e Storico forecast", () => {
    for (const f of ["src/domain/cruscotto.ts", "src/lib/inizio.ts", "src/lib/riconciliazione.ts", "src/app/(app)/fatture-amazon/forecast/storico/StoricoClient.tsx"]) expect(readFileSync(f, "utf8"), f).toContain("capacitaInsieme(");
  });
});

describe("il giorno più pieno, da oggi in avanti", () => {
  const g = (station: string, data: string, nd: number, sd = 0): Giorno => ({ station, data, nd, ndFurgone: nd, swa: 0, swaSimulate: 0, sdA: sd, sdB: 0, sdC: 0 });
  // settimana dal 20 al 26 dicembre 2026 (domenica–sabato); oggi è giovedì 24
  const giorni = [g("AA1", "2026-12-22", 78), g("AA1", "2026-12-24", 60, 2), g("AA1", "2026-12-29", 55), g("AA1", "2027-01-05", 70), g("BB2", "2026-12-23", 40), g("BB2", "2026-12-29", 30, 5), g("BB2", "2027-01-12", 99)];
  const di = (oggi: string) => Object.fromEntries(picchiDaOggi(giorni, oggi, "2027-01-10").map((w) => [`${w.station} ${w.week}`, w.piccoStessoGiorno]));
  it("i giorni già passati non contano, oggi sì; oltre le tre settimane non si guarda", () => {
    expect(di("2026-12-24")).toMatchObject({ "AA1 52": 62, "AA1 53": 55, "AA1 1": 70, "BB2 52": 0, "BB2 53": 35 });
    expect(Object.values(di("2026-12-24"))).not.toContain(99);
    expect(di("2026-12-22")["AA1 52"]).toBe(78);
  });
  it("una settimana a cui restano solo festivi ha bisogno di zero furgoni, e non è «parziale»", () => {
    const w = picchiDaOggi(giorni, "2026-12-25", "2027-01-10").find((x) => x.station === "AA1" && x.week === 52)!;
    expect([w.piccoStessoGiorno, w.parziale, w.giornoPicco]).toEqual([0, false, null]);
  });
  it("Storico forecast: solo la settimana in corso ha il giorno più pieno da oggi, il resto non cambia", () => {
    const riga = (data: string, routes: number): RigaStorico => ({ fileId: "f", data, station: "AA1", cycle: "CYCLE_1", classe: "ND_STANDARD", routes });
    const files = [{ id: "f", linea: "ND", versione: "2026-12-20", caricatoIl: "2026-12-18" }];
    const righe = [riga("2026-12-22", 78), riga("2026-12-24", 60), riga("2026-12-29", 55)], cal = calibra([], {});
    const punti = storico(files, righe, () => cal, "2026-12-24");
    expect(punti.map((p) => [p.settimana, p.piccoStessoGiorno, p.piccoDaOggi])).toEqual([["2026-12-20", 78, 60], ["2026-12-27", 55, undefined]]);
  });
  // un forecast che finisce a metà della settimana in corso: per i giorni da oggi in avanti il dato manca, non è zero
  it("lo zero vale solo dove il forecast copre ancora i giorni da oggi in avanti", () => {
    const fermo = [g("AA1", "2026-12-21", 60), g("AA1", "2026-12-23", 67), g("BB2", "2026-12-23", 40), g("BB2", "2027-01-12", 30)];
    // BB2 ha giorni più avanti (anche oltre le tre settimane): questa settimana è zero davvero. AA1 no: non si sa
    expect(picchiDaOggi(fermo, "2026-12-24", "2027-01-10").map((w) => [w.station, w.week, w.piccoStessoGiorno])).toEqual([["BB2", 52, 0]]);
    expect(picchiDaOggi(fermo, "2026-12-23", "2027-01-10").map((w) => [w.station, w.piccoStessoGiorno])).toEqual([["AA1", 67], ["BB2", 40]]);
    const riga = (data: string, routes: number): RigaStorico => ({ fileId: "f", data, station: "AA1", cycle: "CYCLE_1", classe: "ND_STANDARD", routes });
    const punti = storico([{ id: "f", linea: "ND", versione: "2026-12-20", caricatoIl: "2026-12-18" }], [riga("2026-12-21", 60), riga("2026-12-23", 67)], () => calibra([], {}), "2026-12-24");
    expect(punti.map((p) => [p.settimana, p.piccoStessoGiorno, p.piccoDaOggi])).toEqual([["2026-12-20", 67, null]]);
  });
});

describe("Quanto sono giuste le rotte previste: «Ne servono» è il numero del Cruscotto", () => {
  const oggi = "2026-12-24", files = [{ id: "f", linea: "ND", versione: "2026-12-20", caricatoIl: "2026-12-18" }];
  const r = (data: string, classe: string, routes: number): RigaStorico => ({ fileId: "f", data, station: "DER1", cycle: "CYCLE_1", classe, routes });
  // next fino al 9/1 con il giorno più pieno il 6/1; i ritiri SWA Amazon li scrive solo fino al 2/1
  const righe = Array.from({ length: 21 }, (_, i) => addGiorni("2026-12-20", i)).flatMap((d) => [r(d, "ND_STANDARD", d === "2027-01-06" ? 66 : 55), ...(d <= "2027-01-02" ? [r(d, "ND_SWA", 4)] : [])]);
  it("anche quando i ritiri SWA scritti da Amazon finiscono prima della terza settimana", () => {
    const picchi = picchiDaOggi(fc.giorni(fc.statoAlla(files, righe, "9999-12-31")), oggi, "2027-01-10").map((w) => ({ ds: w.station, settimana: w.settimana, week: w.week, picco: w.piccoStessoGiorno, parziale: w.parziale }));
    const delCruscotto = cruscotto({ oggi, fatture: [], q8: [], forecast: [], picchi, personale: [], mezzi: [], flotta: {}, sic: {}, std: {} } as never).righe.find((x) => x.ds === "DER1")!.rottaMax!.valore;
    expect(delCruscotto).toBe(66);
    expect(fc.servonoAdesso(files, righe, oggi)).toEqual({ DER1: { picco: 66, parziale: false } });
    // le colonne settimana per settimana tengono i ritiri stimati: 66 + 4
    expect(storico(files, righe, () => calibra([], {}), oggi).at(-1)!.piccoStessoGiorno).toBe(70);
  });
  it("senza forecast da oggi in avanti la station manca, non vale zero", () => {
    expect(fc.servonoAdesso(files, righe.filter((x) => x.data <= "2026-12-23"), oggi)).toEqual({});
  });
  // i due file sono separati: le next finiscono il 23/12, il same day arriva al 9/1
  it("se resta solo il same day il numero è parziale: non si dice che i furgoni bastano", () => {
    const due = [...files, { id: "s", linea: "SD", versione: "2026-12-20", caricatoIl: "2026-12-18" }];
    const same = (d: string): RigaStorico => ({ fileId: "s", data: d, station: "DER1", cycle: "CYCLE_SD_A", classe: "SD_A", routes: 10 });
    const giorniTutti = Array.from({ length: 21 }, (_, i) => addGiorni("2026-12-20", i));
    const conta = (ultimaNext: string, senza: string[] = []) => {
      const rr = giorniTutti.flatMap((d) => [...(d <= ultimaNext && !senza.includes(d) ? [r(d, "ND_STANDARD", 60)] : []), ...(senza.includes(d) ? [] : [same(d)])]);
      const picchi = picchiDaOggi(fc.giorni(fc.statoAlla(due, rr, "9999-12-31")), oggi, "2027-01-10").map((w) => ({ ds: w.station, settimana: w.settimana, week: w.week, picco: w.piccoStessoGiorno, parziale: w.parziale }));
      const c = cruscotto({ oggi, fatture: [], q8: [], forecast: [], picchi, personale: [], mezzi: [], flotta: { DER1: { attivi: 80, officina: 0, sostitutivi: 0 } }, sic: {}, std: {} } as never);
      return { servono: fc.servonoAdesso(due, rr, oggi).DER1, daOggi: storico(due, rr, () => calibra([], {}), oggi)[0].piccoDaOggi, riga: c.righe.find((x) => x.ds === "DER1")! };
    };
    const fermo = conta("2026-12-23");
    expect(fermo.servono).toEqual({ picco: 10, parziale: true });
    expect(fermo.daOggi).toBeNull();
    expect(fermo.riga.rottaMax).toMatchObject({ valore: 10, parziale: true });
    expect(fermo.riga.furgoniLiberi).toBeNull();
    // un festivo con le next nelle settimane dopo resta uno zero vero
    const festa = conta("2027-01-09", ["2026-12-24", "2026-12-25", "2026-12-26"]);
    expect([festa.servono, festa.daOggi, festa.riga.furgoniLiberi]).toEqual([{ picco: 70, parziale: false }, 0, 10]);
  });
  it("In breve e panoramiche: una rotta massima parziale manca", () => {
    expect(readFileSync("src/lib/panoramica.ts", "utf8")).toContain("r.rottaMax && !r.rottaMax.parziale ? r.rottaMax.valore : null");
  });
  it("la pagina lo prende da lì", () => {
    expect(readFileSync("src/app/(app)/fatture-amazon/forecast/storico/dati.ts", "utf8")).toContain("servonoAdesso(vers, righeFc, oggi)");
    expect(readFileSync("src/app/(app)/fatture-amazon/forecast/storico/StoricoClient.tsx", "utf8")).toContain("p.servono[s]");
  });
});
