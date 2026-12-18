import { describe, expect, it } from "vitest";
import { assenzeDaSalvare, categoriaStd, derivaStd, type CedolinoStd } from "@/domain/personale/derivaStd";

const giorno = (g: number, ore: number, giust: [string, number][] = [], str = 0) => ({ g, ore, str, giust });
const ced = (x: Partial<CedolinoStd>): CedolinoStd => ({ station: "DER1", codice: "1", nome: "Persona Di Prova", qualifica: "Operai", meseLavoro: "2026-11", oreLav: 80, totCompetenze: 1000, voci: [], ratei: {}, calendario: { giorni: [] }, ...x });

describe("categorie delle voci dei cedolini STD", () => {
  it("le voci proprie dell'agenzia vanno nella categoria giusta", () => {
    expect(categoriaStd({ descrizione: "FESTIVITA' NO TFR", competenza: 100 })).toBe("FESTIVITA");
    expect(categoriaStd({ descrizione: "CONTRIBUTO L. 297/82", trattenuta: 10 })).toBe("FINE_RAPPORTO");
    expect(categoriaStd({ descrizione: "ANT.TREDICESIMA", competenza: 300 })).toBe("MENSILITA");
    expect(categoriaStd({ descrizione: "13.ma liq.mensile", competenza: 50 })).toBe("MENSILITA");
    expect(categoriaStd({ descrizione: "Liquid.ROL mensile", competenza: 20 })).toBe("FERIE_LIQUIDATE");
    expect(categoriaStd({ descrizione: "ORE ORDINARIE M.P.", competenza: 20 })).toBe("RETRIBUZIONE");
    expect(categoriaStd({ descrizione: "HH 1° GIORNO INFORTUNIO", competenza: 25 })).toBe("MALATTIA_AZIENDA");
    expect(categoriaStd({ descrizione: "INFRAZ. CODICE STRADALE", trattenuta: 60 })).toBe("T_MULTE");
  });
  it("le assenze non pagate sono righe figurative, e un recupero sta nella categoria della voce recuperata", () => {
    expect(categoriaStd({ descrizione: "ASSENZA NON RETRIBUITA", figurato: 90 })).toBe("ASSENZE_NON_PAGATE");
    expect(categoriaStd({ descrizione: "PERMESSO NON RETRIBUITO", figurato: 40 })).toBe("ASSENZE_NON_PAGATE");
    expect(categoriaStd({ descrizione: "REC.ASS.NON GIUSTIFIC.", figurato: 40 })).toBe("ASSENZE_NON_PAGATE");
    expect(categoriaStd({ descrizione: "REC. TRASFERTA ESENTE", trattenuta: 30 })).toBe("TRASFERTE");
    expect(categoriaStd({ descrizione: "REC. SUPPL. 18%", trattenuta: 30 })).toBe("STRAORDINARI");
    expect(categoriaStd({ descrizione: "REC. FESTIVITA' SI TFR", trattenuta: 25 })).toBe("FESTIVITA");
    expect(categoriaStd({ descrizione: "RECUPERO MALATTIA C/INPS", trattenuta: 80 })).toBe("ANTICIPI_INPS");
    expect(categoriaStd({ descrizione: "Rec. Ferie godute", trattenuta: 60 })).toBe("RETRIBUZIONE");
    // le righe figurative che non sono assenze non entrano in nessuna categoria
    expect(categoriaStd({ descrizione: "RETRIBUZIONE UTILE TFR", figurato: 2000 })).toBeNull();
  });
});

describe("tabelle degli STD dai cedolini", () => {
  const a = ced({
    codice: "1", oreLav: 80, totCompetenze: 1500,
    voci: [
      { sezione: "VOCI", descrizione: "RETRIBUZIONE", quantita: 80, competenza: 900 },
      { sezione: "VOCI", descrizione: "SUPPLEMENTARE 18% M.C.", quantita: 10, competenza: 130 },
      { sezione: "VOCI", descrizione: "MAGG. 50% DETASSATA", quantita: 6, competenza: 30 },
      { sezione: "VOCI", descrizione: "TRASFERTA ESENTE", competenza: 200 },
      { sezione: "VOCI", descrizione: "ASSENZA NON RETRIBUITA", figurato: 90 },
      { sezione: "VOCI", descrizione: "INFRAZ. CODICE STRADALE", trattenuta: 60 },
      { sezione: "VOCI", descrizione: "RETRIBUZIONE UTILE TFR", figurato: 1100 },
      { sezione: "VOCI", descrizione: "Totale", competenza: 9999, esclusa: "totale" },
      { sezione: "PREVIDENZIALI", descrizione: "INPS-FPLD/IVS -c/DIP", unitario: 1300, trattenuta: 119 },
    ],
    ratei: { FERIE: { Matur: 50, Goduto: 20, "Res.ap": 5 }, "R.O.L.": { Matur: 10, Goduto: 2 } },
    calendario: { giorni: [giorno(1, 8), giorno(2, 8), giorno(3, 3.9), giorno(4, 0, [["ANR", 8]]), giorno(5, 0, [["MAL", 8]]), giorno(6, 0, [["FER", 8]]), giorno(7, 0, [["FER", 3]]), giorno(8, 0, [["ANR", 4], ["PNR", 4]])] },
  });
  const b = ced({ codice: "2", oreLav: null, totCompetenze: null, voci: [{ sezione: "VOCI", descrizione: "RETRIBUZIONE", quantita: 10, competenza: 110 }], calendario: null });
  const o = derivaStd([a, b], "2026-11");

  it("totali del mese: lordo dalla busta, o dalle voci se la busta non ha i totali", () => {
    expect(o.bustaMese).toEqual([{ mese: "2026-11", station: "DER1", gruppo: "STD", teste: 2, lordo: 1610, tfr: 0, impInps: 1300, senzaTotali: 1 }]);
  });
  it("voci per categoria, con il dettaglio solo dove serve", () => {
    const v = (c: string, voce = "") => o.voce.find((x) => x.categoria === c && x.voce === voce);
    expect(v("RETRIBUZIONE")).toMatchObject({ importo: 1010, persone: 2 });
    expect(v("STRAORDINARI")).toMatchObject({ importo: 130, ore: 10, persone: 1 });
    expect(v("STRAORDINARI", "SUPPLEMENTARE 18% M.C.")).toMatchObject({ importo: 130, ore: 10 });
    expect(v("ASSENZE_NON_PAGATE")).toMatchObject({ importo: 90 });
    expect(v("RETRIBUZIONE", "RETRIBUZIONE")).toBeUndefined();
    expect(o.addebiti).toEqual([{ mese: "2026-11", station: "DER1", gruppo: "STD", codice: "1", nome: "Persona Di Prova", tipo: "MULTA", voce: "INFRAZ. CODICE STRADALE", importo: 60 }]);
  });
  it("ore, giorni e ratei per persona", () => {
    expect(o.ore[0]).toMatchObject({ oreLav: 90, ggLav: 2, oreStr: 10, oreMagg: 6 });
    expect(o.ore[1]).toMatchObject({ oreLav: 0, ggLav: 0 });
    expect(o.ratei[0]).toMatchObject({ ferieUnita: "ORE", ferieSaldo: 35, ferieMatur: 50, rolSaldo: null, rolGoduto: 2 });
    expect(o.ratei[1]).toMatchObject({ ferieSaldo: null });
  });
  it("dal calendario: una giornata lavorata è una rotta; mezza giornata di ferie non conta; due codici nello stesso giorno contano una volta", () => {
    expect(o.mese[0]).toMatchObject({ teste: 1, rotte: 2, ggLavorati: 2, ggMalattia: 1, ggAltre: 2, ggFerie: 1, persMalattia: 1, persAssenti: 1 });
    expect(o.assenze).toHaveLength(1);
    expect(o.assenze[0]).toMatchObject({ codice: "1", ggLavorati: 2, ggMalattia: 1, ggAltre: 2, ggNonRetribuite: 2 });
  });
  it("un recupero e il contributo sul TFR si tolgono dalla categoria, con le loro ore; le trattenute vere restano positive", () => {
    const c = ced({ codice: "9", oreLav: 100, totCompetenze: 2000, voci: [
      { sezione: "VOCI", descrizione: "SUPPLEMENTARE 18% M.C.", quantita: 20, competenza: 260 },
      { sezione: "VOCI", descrizione: "REC. SUPPL. 18%", quantita: 8, trattenuta: 104 },
      { sezione: "VOCI", descrizione: "TRASFERTA ESENTE", competenza: 300 },
      { sezione: "VOCI", descrizione: "REC. TRASFERTA ESENTE", trattenuta: 45 },
      { sezione: "VOCI", descrizione: "TFR MATURATO NELL'ANNO", competenza: 700 },
      { sezione: "VOCI", descrizione: "CONTRIBUTO L. 297/82", trattenuta: 70 },
      { sezione: "VOCI", descrizione: "TRATTEN. DANNI PROVOCATI", trattenuta: 150 },
    ] });
    const x = derivaStd([c], "2026-11");
    const v = (k: string, voce = "") => x.voce.find((y) => y.categoria === k && y.voce === voce);
    expect(v("STRAORDINARI")).toMatchObject({ importo: 156, ore: 12 });
    expect(v("STRAORDINARI", "REC. SUPPL. 18%")).toMatchObject({ importo: -104, ore: -8 });
    expect(v("TRASFERTE")).toMatchObject({ importo: 255 });
    expect(v("FINE_RAPPORTO")).toMatchObject({ importo: 630 });
    expect(v("T_DANNI_DISCIPLINARI")).toMatchObject({ importo: 150 });
    expect(x.ore[0]).toMatchObject({ oreStr: 12, oreLav: 112 });
  });
  it("nella tabella delle assenze va chi ha un'assenza nel mese o c'era già nei mesi prima", () => {
    const righe = [{ station: "DER1", codice: "1", ggMalattia: 1, ggInfortunio: 0, ggAltre: 0 }, { station: "DER1", codice: "2", ggMalattia: 0, ggInfortunio: 0, ggAltre: 0 }, { station: "DER1", codice: "3", ggMalattia: 0, ggInfortunio: 0, ggAltre: 0 }];
    expect(assenzeDaSalvare(righe, new Set(["DER1|3"])).map((x) => x.codice)).toEqual(["1", "3"]);
  });
});
