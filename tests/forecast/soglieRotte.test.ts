import { describe, it, expect } from "vitest";
import { coloreDi, conSoglieNext, quantile, sogliaDa, soglieRotte, MIN_GIORNI } from "@/domain/forecast/soglieRotte";
import { storicoDiTipo } from "@/domain/forecast/previsioneRotte";
import { addGiorni } from "@/domain/forecast/settimane";
import type { GiornoStorico } from "@/domain/forecast/previsioneRotte";

// Dati inventati. "Oggi" = giovedì 17/12/2026; la settimana Amazon in corso comincia domenica 13/12.
const OGGI = "2026-12-17";
const g = (data: string, ds: string, rotte: number | null, uso: number | null, fonte: GiornoStorico["fonte"] = "fattura"): GiornoStorico => ({ data, ds, rotte, fonte: rotte === null ? null : fonte, uso, settimana: uso, prima: uso });
/** n giorni indietro da ieri: forecast 100, rotte 100 + lo scostamento del giorno */
const serie = (ds: string, scostamenti: number[]) => scostamenti.map((s, i) => g(addGiorni(OGGI, -1 - i), ds, 100 + s, 100));

describe("soglie del semaforo delle rotte", () => {
  it("quantile: interpolato, vuoto = null", () => {
    expect(quantile([], 0.3)).toBeNull();
    expect(quantile([-10, 0], 0.5)).toBe(-5);
    expect(quantile([3, 1, 2], 0)).toBe(1);
  });
  it("giallo = 30% dei giorni sotto, rosso = 10%; mai sopra lo zero; storico corto = null", () => {
    const cento = Array.from({ length: 101 }, (_, i) => -10 + i * 0.1); // da −10 a 0
    expect(sogliaDa(cento, MIN_GIORNI)).toEqual({ giallo: -7, rosso: -9, campione: 101 });
    // una station sempre sopra il forecast: sotto lo zero è gialla, mai «gialla a +2%»
    expect(sogliaDa(Array.from({ length: 40 }, (_, i) => 1 + i), MIN_GIORNI)).toEqual({ giallo: 0, rosso: 0, campione: 40 });
    expect(sogliaDa([-5, -6, -7], MIN_GIORNI)).toEqual({ giallo: null, rosso: null, campione: 3 });
  });
  it("colore: sotto il rosso è rosso, sotto il giallo è giallo; senza numero o senza soglia non c'è colore", () => {
    const s = { giallo: -4, rosso: -8, campione: 200 };
    expect([-9, -8, -5, -4, 0, 3].map((v) => coloreDi(v, s))).toEqual(["rosso", "giallo", "giallo", "verde", "verde", "verde"]);
    expect(coloreDi(null, s)).toBeNull();
    expect(coloreDi(-20, { giallo: null, rosso: null, campione: 3 })).toBeNull();
    expect(coloreDi(-20, null)).toBeNull();
  });
  it("per giorno: ogni station ha la sua soglia; restano fuori oggi, i giorni senza rotte e quelli senza forecast", () => {
    const a = serie("DER1", Array.from({ length: 50 }, (_, i) => -(i % 10))), b = serie("DLZ2", Array.from({ length: 50 }, (_, i) => -10 - (i % 10)));
    const storico = [...a, ...b, g(OGGI, "DER1", 10, 100, "oggi"), g(addGiorni(OGGI, -60), "DER1", null, 100), g(addGiorni(OGGI, -61), "DER1", 5, null), g(addGiorni(OGGI, -62), "DER1", 7, 0)];
    const s = soglieRotte(storico, OGGI, ["DER1", "DLZ2", "DVN1"]);
    expect(s.giorno.ds[0]).toEqual({ ds: "DER1", giallo: -6.3, rosso: -8.1, campione: 50 });
    expect(s.giorno.ds[1]).toMatchObject({ ds: "DLZ2", giallo: -16.3, rosso: -18.1 });
    expect(s.giorno.ds[2]).toEqual({ ds: "DVN1", giallo: null, rosso: null, campione: 0 }); // nessuno storico: manca, non zero
    expect(s.giorno.totale.campione).toBe(50);
    expect(s.giorno.totale.giallo).toBeCloseTo(-11.3, 1); // i due insieme: (200 − 6,3 − 16,3) su 200
    expect(s.al).toBe(addGiorni(OGGI, -1));
    expect(s.dal).toBe(addGiorni(OGGI, -50));
  });
  it("i giorni piccoli (forecast sotto un quarto del giorno tipico) non entrano: una rotta sola vale troppi punti", () => {
    const normali = serie("DER1", Array.from({ length: 40 }, () => -2)), piccoli = Array.from({ length: 10 }, (_, i) => g(addGiorni(OGGI, -100 - i), "DER1", 2, 4));
    const s = soglieRotte([...normali, ...piccoli], OGGI, ["DER1"]);
    expect(s.giorno.ds[0]).toEqual({ ds: "DER1", giallo: -2, rosso: -2, campione: 40 });
  });
  it("oltre un anno fa non si guarda", () => {
    const s = soglieRotte([...serie("DER1", Array.from({ length: 40 }, () => -3)), ...Array.from({ length: 40 }, (_, i) => g(addGiorni(OGGI, -400 - i), "DER1", 50, 100))], OGGI, ["DER1"]);
    expect(s.giorno.ds[0]).toMatchObject({ rosso: -3, campione: 40 });
  });
  it("per settimana: contata fino allo stesso giorno della settimana in corso; una settimana monca resta fuori", () => {
    // 10 settimane passate, domenica–sabato; da domenica a mercoledì ogni giorno −w, da giovedì +50 (non deve entrare con finoAl = mercoledì)
    const storico: GiornoStorico[] = [];
    for (let w = 1; w <= 10; w++) for (let d = 0; d < 7; d++) storico.push(g(addGiorni("2026-12-13", -7 * w + d), "DER1", d < 4 ? 100 - w : 150, 100));
    const s = soglieRotte(storico, OGGI, ["DER1"], "2026-12-16");
    expect(s.settimana.giorni).toBe(4);
    expect(s.settimana.ds[0]).toEqual({ ds: "DER1", giallo: -7.3, rosso: -9.1, campione: 10 });
    expect(s.settimana.totale).toEqual({ giallo: -7.3, rosso: -9.1, campione: 10 });
    // settimana appena cominciata: valgono le settimane intere
    expect(soglieRotte(storico, OGGI, ["DER1"]).settimana.giorni).toBe(7);
    // un giorno con il forecast ma senza rotte: quella settimana non si conta (e sotto le 8 la soglia manca)
    const monco = storico.map((x) => (x.data === addGiorni("2026-12-13", -7 * 3 + 1) || x.data === addGiorni("2026-12-13", -7 * 4 + 1) || x.data === addGiorni("2026-12-13", -7 * 5 + 1) ? { ...x, rotte: null, fonte: null } : x));
    expect(soglieRotte(monco, OGGI, ["DER1"], "2026-12-16").settimana.ds[0]).toEqual({ ds: "DER1", giallo: null, rosso: null, campione: 7 });
  });
  it("la settimana in corso e i giorni dopo lo stesso giorno non entrano", () => {
    const storico: GiornoStorico[] = [];
    for (let w = 0; w <= 9; w++) for (let d = 0; d < 7; d++) storico.push(g(addGiorni("2026-12-13", -7 * w + d), "DER1", w === 0 ? 10 : 95, 100));
    const s = soglieRotte(storico, OGGI, ["DER1"], "2026-12-16");
    expect(s.settimana.ds[0]).toMatchObject({ rosso: -5, campione: 9 });
  });
});

// Titolare 21/12/2026: accanto a ogni soglia, quella delle sole Next Day.
describe("soglie delle sole Next Day", () => {
  /** un giorno con le rotte divise per tipo: next e same, ognuna con il suo forecast */
  const gt = (data: string, ds: string, next: number, same: number, fNext: number, fSame: number): GiornoStorico => ({ data, ds, rotte: next + same, fonte: "fattura", uso: fNext + fSame, settimana: fNext + fSame, prima: fNext + fSame,
    rotteTipi: { next, same, mfn: 0 }, tipi: { uso: { next: fNext, same: fSame, mfn: 0 }, settimana: { next: fNext, same: fSame, mfn: 0 }, prima: { next: fNext, same: fSame, mfn: 0 } } } as GiornoStorico);
  // 60 giorni: le next perdono da 0 a −5,9 punti, le same day sono sempre a metà del forecast
  const storico = Array.from({ length: 60 }, (_, i) => gt(addGiorni(OGGI, -1 - i), "DER1", 100 - i * 0.1, 10, 100, 20));
  it("si calcolano sullo scostamento delle next dal forecast delle next; le soglie di tutte le rotte non cambiano", () => {
    const tutte = soglieRotte(storico, OGGI, ["DER1"]);
    const s = conSoglieNext(tutte, soglieRotte(storicoDiTipo(storico, "next"), OGGI, ["DER1"]));
    expect({ ds: s.giorno.ds[0].ds, giallo: s.giorno.ds[0].giallo, rosso: s.giorno.ds[0].rosso, campione: s.giorno.ds[0].campione }).toEqual(tutte.giorno.ds[0]);
    expect(s.giorno.ds[0].next).toEqual({ giallo: -4.1, rosso: -5.3, campione: 60 });
    expect(s.giorno.ds[0].giallo!).toBeLessThan(-8); // tutte le rotte: pesa il same day a metà
    expect(s.giorno.totale.next?.campione).toBe(60);
    expect(s.settimana.totale.next).not.toBeUndefined();
  });
  it("storico senza il tipo di servizio: la soglia delle next è null, non si inventa", () => {
    const senza = serie("DER1", Array.from({ length: 40 }, (_, i) => -i * 0.1));
    const s = conSoglieNext(soglieRotte(senza, OGGI, ["DER1"]), soglieRotte(storicoDiTipo(senza, "next"), OGGI, ["DER1"]));
    expect(s.giorno.ds[0].next).toBeNull();
    expect(s.giorno.totale.next).toBeNull();
    expect(s.giorno.ds[0].giallo).not.toBeNull();
    expect(conSoglieNext(soglieRotte(senza, OGGI, ["DER1"]), null).settimana.ds[0].next).toBeNull();
  });
});
