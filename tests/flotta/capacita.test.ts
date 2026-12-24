import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SETTIMANE_ROTTA_MAX, capacitaInsieme, settimanaPiuPiena } from "@/domain/flotta/capacita";
import { furgoniDisponibili } from "@/domain/flotta/stati";
import { picchiDaOggi, storico, type Giorno, type RigaStorico } from "@/domain/forecast/storico";
import { calibra } from "@/domain/forecast/tariffe";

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
  it("Storico forecast: «Ne servono» guarda le stesse tre settimane del Cruscotto, «Max» dice quante ne guarda", () => {
    expect(SETTIMANE_ROTTA_MAX).toBe(3);
    const t = readFileSync("src/app/(app)/fatture-amazon/forecast/storico/StoricoClient.tsx", "utf8");
    expect(t).toContain("addGiorni(S, 7 * SETTIMANE_ROTTA_MAX)"); expect(t).toContain("Ne servono, {SETTIMANE_ROTTA_MAX} sett."); expect(t).toContain("`Max ${settFut.length} sett.`");
    expect(readFileSync("src/lib/cruscotto.ts", "utf8")).toContain("7 * SETTIMANE_ROTTA_MAX");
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
});
