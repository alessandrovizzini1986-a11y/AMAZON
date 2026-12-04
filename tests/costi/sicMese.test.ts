import { describe, expect, it } from "vitest";
import { abbinaMesePrima, bustaDelMese, bustaStationMese, lavoratoriSic, MARCA_SIC_MESE } from "@/domain/costi/sic";

const CF = "RSSMRA80A01H501U", CF2 = "BNCLRA85B41F205X";
const an = (cf: string, cdl: number) => ({ cf, cognome: "PROVA", nome: "UNO", station: "DER1", contratto: "FT", pctPt: 1, hSettim: 39, ggLavorativi: 6, tipologiaPt: "", rlm: 2000, edr: 0, cdl, savingFeGg: 100, savingRolH: 10, savingExfH: 10, costoFestNonGodutaGg: 0, straoForfait: 0 });
const anag = new Map([[CF, an(CF, 3000)], [CF2, an(CF2, 2500)]]) as never;
const P = { MOLT_ONERI: 1.5, STR_FT: 20, STR_PT: 18, SUPP: 15, DOMFEST: 5, MALATTIA_H: -10, CARENZA_PCT: 0 };
const lav = (nome: string, cf: string, giorni: Record<string, Record<string, number>>) => ({ nome, cf, contratto: "CTI FT", driverId: "", matricola: "", giorni });

describe("costo SIC del mese: base del mese + istituti del mese prima", () => {
  // ottobre: Mario fa 10 ore di straordinario; novembre: solo ore standard, più un assunto di novembre
  const ott = lavoratoriSic("DER1", [lav("Mario Rossi", CF, { "2026-10-05": { Standard: 8, Straordinario: 10 }, "2026-10-30": { Standard: 8 } })] as never, anag, [], [], []);
  const nov = lavoratoriSic("DER1", [lav("Mario Rossi", CF, { "2026-11-03": { Standard: 8 }, "2026-11-30": { Standard: 8 } }), lav("Lara Bianchi", CF2, { "2026-11-20": { Standard: 8 }, "2026-11-30": { Standard: 8 } })] as never, anag, [], [], []);
  const abb = abbinaMesePrima(nov, ott);
  it("abbina per codice fiscale; l'assunto del mese non ha il mese prima", () => {
    expect(nov.map((x) => abb.get(x)?.nome ?? null)).toEqual(["Mario Rossi", null]);
  });
  it("base di novembre + straordinari di ottobre; l'assunto ha solo la base", () => {
    const [m, l] = nov.map((x) => bustaDelMese(x, abb.get(x) ?? null, P));
    expect(m.base).toBe(3000);
    expect(m.straordinari).toBeCloseTo(10 * 20 * 1.5, 6);
    expect(m.totale).toBeCloseTo(3000 + 300, 6);
    expect([l.base, l.totale]).toEqual([2500, 2500]);
    const s = bustaStationMese("DER1", nov, abb, P);
    expect([s.teste, s.senzaMesePrima, s.base]).toEqual([2, 1, 5500]);
    expect(s.totale).toBeCloseTo(5800, 2);
    expect(MARCA_SIC_MESE).toMatch(/mese prima/);
  });
});
