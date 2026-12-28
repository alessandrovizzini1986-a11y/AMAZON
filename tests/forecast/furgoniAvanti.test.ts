import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { addGiorni } from "@/domain/forecast/settimane";
import { conPreviste, furgoniAvanti, insieme, piuPiena, ultimaDiAmazon, type RigaFurgoni } from "@/domain/forecast/furgoniAvanti";
import type { GiornoStorico } from "@/domain/forecast/previsioneRotte";
import { fraseFurgoniAvanti } from "@/app/(app)/fatture-amazon/forecast/storico/sintesi";

const oggi = "2026-12-28", questa = "2026-12-27", sett = (d: string) => `sett. ${d.slice(5)}`;
/** massime inventate: una riga a settimana, datata il sabato; un anno fa 40, adesso 50 (fino alla settimana scorsa) */
const massime = (): GiornoStorico[] => Array.from({ length: 95 }, (_, i) => addGiorni(questa, 7 * (i - 90) + 6)).map((data) => ({ ds: "DER1", data, rotte: data < questa ? (data < addGiorni(questa, -364 + 200) ? 40 : 50) : null, uso: null, prima: 38, corrente: null, fonte: "fattura" } as unknown as GiornoStorico));
const riga = (domenica: string, x: Partial<RigaFurgoni>): RigaFurgoni => ({ domenica, vera: null, annoFa: null, annoFaPreviste: null, storico: null, ...x });

describe("quanti furgoni serviranno", () => {
  it("la stima è un anno fa per l'andamento, e va avanti anche dove Amazon non arriva", () => {
    const [d] = furgoniAvanti(massime(), oggi, ["DER1"], 12, 4);
    expect(d.righe).toHaveLength(16);
    const prossima = d.righe[5];
    expect([prossima.domenica, prossima.annoFa, prossima.annoFaPreviste]).toEqual(["2027-01-03", 40, 38]);
    expect(prossima.storico).toBe(Math.round(40 * d.andamento!));
    expect(d.andamento).toBeCloseTo(1.25);
    expect(d.righe[0].storico).toBeNull(); // una settimana passata ha le rotte fatte, non una stima
    expect(d.righe[0].vera).toBe(50);
  });
  it("comanda Amazon; dove manca vale la stima; senza niente non si inventa", () => {
    const r = conPreviste([riga("2027-01-03", { storico: 50 }), riga("2027-01-10", { storico: 48 }), riga("2027-01-17", {})], (w) => (w === "2027-01-03" ? 60 : null));
    expect(r.map((x) => [x.servono, x.da])).toEqual([[60, "amazon"], [48, "storico"], [null, null]]);
    expect(piuPiena(r, questa)?.domenica).toBe("2027-01-03");
    expect(ultimaDiAmazon(r)).toBe("2027-01-03");
  });
  it("più station insieme: si sommano; se di una manca, manca la somma", () => {
    const a = conPreviste([riga("2027-01-03", {}), riga("2027-01-10", { storico: 10 })], (w) => (w === "2027-01-03" ? 60 : null)), b = conPreviste([riga("2027-01-03", { storico: 20 }), riga("2027-01-10", {})], () => null);
    const s = insieme([a, b]);
    expect(s.map((x) => [x.servono, x.da])).toEqual([[80, "storico"], [null, null]]);
  });
  it("la frase: chi avanza in una station non copre un'altra, e chi non si sa si dice", () => {
    const am = (n: number) => conPreviste([riga("2027-01-03", {}), riga("2027-01-10", { storico: 90 })], (w) => (w === "2027-01-03" ? n : null));
    expect(fraseFurgoniAvanti([{ ds: "DER1", furgoni: 50, righe: am(60) }, { ds: "DLO2", furgoni: 100, righe: am(60) }], questa, sett)).toEqual({
      risposta: "No, non dappertutto. Fino alla sett. 01-03: DER1 ne mancano 10 (sett. 01-03).",
      dopo: "Più avanti Amazon non ha ancora scritto le rotte. Con la stima da un anno fa, fino alla sett. 01-10 non bastano: DER1 ne mancano 40 (sett. 01-10).",
    });
    expect(fraseFurgoniAvanti([{ ds: "DER1", furgoni: 70, righe: am(60) }], questa, sett).risposta).toBe("Sì. Fino alla sett. 01-03 a DER1 servono al massimo 60 furgoni (sett. 01-03) e ne hai 70.");
    expect(fraseFurgoniAvanti([{ ds: "DER1", furgoni: 70, righe: am(60) }, { ds: "DLO2", furgoni: null, righe: am(60) }], questa, sett).risposta).toBe("Sì, bastano nelle station che conosco, fino alla sett. 01-03. Di 1 station non lo so.");
    expect(fraseFurgoniAvanti([{ ds: "DER1", furgoni: 70, righe: conPreviste([riga("2027-01-03", {})], () => null) }], questa, sett)).toEqual({ risposta: "Non lo so ancora: mancano le rotte previste da Amazon.", dopo: null });
  });
  it("nel grafico si può andare avanti fino all'ultima settimana di Amazon", () => {
    const c = readFileSync("src/app/(app)/fatture-amazon/forecast/storico/StoricoClient.tsx", "utf8");
    expect(c).toContain("sposta <= -piuAvanti");
    expect(c).toContain("<FurgoniAvanti");
  });
});
