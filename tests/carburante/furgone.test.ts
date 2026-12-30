import { describe, expect, it } from "vitest";
import { correggiGiri, unErrore, type GiroGiornale } from "@/domain/carburante/giornale";
import { deiSuoi, esitoRifornimento, fraseDettaglio, giriStrani, kmDelGiro, kmNonScritti, type RifornimentoFurgone } from "@/domain/carburante/furgone";

// Tutto inventato: targhe, tessere, distributori.
const P1 = "7000000000000000011", P2 = "7000000000000000086";
const giro = (giorno: string, targa: string, kmDa: number | null, x: Partial<GiroGiornale> = {}): GiroGiornale => ({ giorno, targa, kmDa, kmA: kmDa === null ? null : kmDa + 100, pan: P1, telepass: "", autista: "", ...x });
const noti = { pan: [P1, P2], targhe: ["AB123CD", "AB129CD", "EF456GH"] };
describe("errori di scrittura nei fogli dei giri", () => {
  it("un errore: una lettera diversa, in più, in meno o due scambiate; due errori no", () => {
    expect([unErrore("AB123CD", "AB128CD"), unErrore("AB132CD", "AB123CD"), unErrore("AB1233CD", "AB123CD"), unErrore("AB12CD", "AB123CD")]).toEqual([true, true, true, true]);
    expect([unErrore("AB123CD", "AB123CD"), unErrore("AB123CD", "AB198CD"), unErrore("AB123CD", "AB1CD")]).toEqual([false, false, false]);
  });
  it("una tessera con una cifra in più diventa quella giusta; una sconosciuta e lontana resta com'è; una a metà si toglie", () => {
    const r = correggiGiri([giro("2026-12-01", "AB123CD", 100, { pan: `${P1}1` }), giro("2026-12-01", "EF456GH", 100, { pan: "7999999999999999999" }), giro("2026-12-01", "EF456GH", 100, { pan: "799999999999999" })], noti);
    expect([r.pan, r.giri.map((g) => g.pan)]).toEqual([1, [P1, "7999999999999999999", ""]]);
  });
  it("una targa sbagliata si corregge solo se i km sono in fila con quel furgone", () => {
    const veri = [giro("2026-12-01", "AB123CD", 1000), giro("2026-12-02", "AB123CD", 1100)];
    expect(correggiGiri([...veri, giro("2026-12-03", "AB123CE", 1210)], noti)).toMatchObject({ targhe: 1, giri: [{}, {}, { targa: "AB123CD" }] });
    expect(correggiGiri([...veri, giro("2026-12-03", "AB123CE", 72000)], noti)).toMatchObject({ targhe: 0, giri: [{}, {}, { targa: "AB123CE" }] });
    expect(correggiGiri([...veri, giro("2026-12-03", "AB123CE", null)], noti).targhe).toBe(0); // senza km non c'è prova
  });
  it("una targa vera non si tocca mai, anche se somiglia a un'altra", () => {
    const g = [giro("2026-12-01", "AB123CD", 1000), giro("2026-12-01", "AB129CD", 1000)];
    expect(correggiGiri(g, noti)).toEqual({ giri: g, pan: 0, targhe: 0 });
  });
});

const r = (x: Partial<RifornimentoFurgone> = {}): RifornimentoFurgone => ({ carta: "AMZ001", pan: P1, station: "DLO2", giorno: "2026-12-05", ora: "10:00:00", litri: 30, importo: 60, citta: null, indirizzo: null, km: 1050, attesa: "AB123CD", targa: "AB123CD", adatti: 1, prova: "SUO", ...x });
describe("il dettaglio di un furgone: la prova sono i km alla pompa", () => {
  it("è suo, è di un altro, di nessuno, o non si sa: mai un sì senza km", () => {
    const e = (x: Partial<RifornimentoFurgone>, t: string | undefined = "AB123CD") => esitoRifornimento(r(x), t);
    expect(e({})).toEqual({ esito: "si", perche: "i km sono i suoi" });
    expect(e({ prova: "ALTRO", targa: "EF456GH" })).toEqual({ esito: "no", perche: "i km sono quelli di EF456GH" });
    expect(e({ prova: "ALTRO", attesa: "EF456GH" })).toEqual({ esito: "si", perche: "i km sono i suoi, ma la tessera era assegnata a EF456GH" });
    expect(e({ prova: "NESSUNO" }).esito).toBe("no");
    expect([e({ prova: "SENZA", km: 1 }).esito, e({ prova: "DUBBIO", adatti: 3 }).perche, e({ prova: "DUBBIO", adatti: 1 }).perche]).toEqual(["nonso", "quei km vanno bene per 3 furgoni", "i km sono tondi: con un furgone tornano, ma può essere un caso"]);
    expect(esitoRifornimento(r({ prova: "ALTRO", targa: "EF456GH" }))).toEqual({ esito: "si", perche: "i km sono quelli di EF456GH, non di AB123CD" });
  });
  it("la frase somma solo i suoi e dice dove sono finiti gli altri", () => {
    const rs = [r(), r({ prova: "NESSUNO", litri: 40 }), r({ prova: "SENZA", litri: 10 }), r({ prova: "ALTRO", targa: "EF456GH", litri: 99 })];
    expect(deiSuoi(rs, "AB123CD")).toHaveLength(3);
    expect(fraseDettaglio(rs, "AB123CD")).toBe("In parte: 30 litri in un rifornimento hanno i km di questo furgone, 40 litri in un rifornimento non tornano con nessun furgone, per 10 litri in un rifornimento non si può dire. Un altro rifornimento con le tessere assegnate a lui ha i km di EF456GH: lo conto lì.");
    expect(fraseDettaglio([r()], "AB123CD")).toMatch(/^Sì, tornano tutti/);
    expect(fraseDettaglio([r({ prova: "NESSUNO" })])).toMatch(/^No:/);
    expect(fraseDettaglio([r({ prova: "SENZA" })])).toMatch(/^Non lo so:/);
    expect(fraseDettaglio([], "AB123CD")).toBe("Nessun rifornimento di questo furgone nel mese.");
  });
  it("i km in fila tra il giro prima e quello dopo: è suo, anche se quel giorno manca dal foglio", () => {
    expect(esitoRifornimento(r({ prova: "FILA" }), "AB123CD")).toEqual({ esito: "si", perche: "i km sono in fila con i giri di questo furgone prima e dopo" });
    expect(esitoRifornimento(r({ prova: "FILA" }))).toEqual({ esito: "si", perche: "i km sono in fila con i giri di AB123CD prima e dopo" });
  });
  it("i km tra un giro e l'altro si contano, quelli impossibili no", () => {
    const g = (giorno: string, kmDa: number | null, kmA: number | null) => ({ station: "DLO2", giorno, targa: "AB123CD", kmDa, kmA, pan: "", carta: null, autista: "" });
    expect(kmNonScritti([g("2026-12-02", 1000, 1100), g("2026-12-12", 2600, 2700), g("2026-12-13", 2700, 2800)])).toBe(1500);
    expect(kmNonScritti([g("2026-12-02", 1000, 1100), g("2026-12-03", 9000, 9100)])).toBe(0); // 7.900 km in un giorno
    expect(kmNonScritti([g("2026-12-02", 1000, 1100), g("2026-12-03", null, null), g("2026-12-04", 1250, 1300)])).toBe(150);
    expect(kmNonScritti([])).toBe(0);
  });
  it("un giro scritto male non si conta e si dice", () => {
    expect([kmDelGiro({ kmDa: 100, kmA: 200 }), kmDelGiro({ kmDa: 200, kmA: 100 }), kmDelGiro({ kmDa: 0, kmA: 9000 }), kmDelGiro({ kmDa: null, kmA: 5 })]).toEqual([100, null, null, null]);
    const g = (giorno: string, kmDa: number | null, kmA: number | null) => ({ station: "DLO2", giorno, targa: "AB123CD", kmDa, kmA, pan: "", carta: null, autista: "" });
    expect(giriStrani([g("2026-12-01", 1, 90), g("2026-12-02", 90, 1), g("2026-12-03", null, 1), g("2026-12-04", 1, 9001)])).toEqual(["il 02/12 l'arrivo è prima della partenza", "il 03/12 mancano i km", "il 04/12 9.000 km in un giro solo"]);
  });
});
