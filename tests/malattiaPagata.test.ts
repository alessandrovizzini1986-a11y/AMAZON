import { describe, expect, it } from "vitest";
import { giorniInParole, malattiaPagata, type GiornoLavoratoInBusta } from "@/domain/personale/malattiaPagata";
import { CASI_CON_AVVISO, titoloAvviso } from "@/domain/casi";

const r = (g: number, x: Partial<GiornoLavoratoInBusta> = {}): GiornoLavoratoInBusta => ({ id: "b1", codice: "9001", nome: "ROSSI PROVA", station: "DLZ2", meseLavoro: "2026-11", mese: "2026-12", g, ore: 8, codici: [], euroGiorno: 90, ...x });

describe("malattia nel tracking, lavoro in busta", () => {
  it("una riga per persona e busta, con giorni, ore e paga", () => {
    const [x, ...altri] = malattiaPagata([r(3), r(2), r(6, { ore: 7 })]);
    expect(altri).toHaveLength(0);
    expect(x).toMatchObject({ giorni: ["2026-11-02", "2026-11-03", "2026-11-06"], ore: 23, euro: 270, consegne: null });
  });
  it("un giorno che in busta è malattia, o senza ore, non conta", () => {
    expect(malattiaPagata([r(2, { codici: ["MA"] }), r(3, { ore: 0 }), r(4, { ore: 0, codici: ["FE"] })])).toEqual([]);
  });
  it("lo stesso giorno in due file del tracking conta una volta", () => expect(malattiaPagata([r(2), r(2)])[0]).toMatchObject({ giorni: ["2026-11-02"], ore: 8, euro: 90 }));
  it("senza la paga di un giorno gli euro mancano, non sono zero", () => expect(malattiaPagata([r(2, { euroGiorno: null })])[0].euro).toBeNull());
  it("dice in quanti di quei giorni ha consegnato; zero solo se la persona è collegata al portale", () => {
    expect(malattiaPagata([r(2), r(3)], new Map([["9001", new Set(["2026-11-03", "2026-11-20"])]]))[0].consegne).toBe(1);
    expect(malattiaPagata([r(2)], new Map([["9001", new Set<string>()]]))[0].consegne).toBe(0);
  });
  it("i giorni di fila insieme, con l'apostrofo giusto", () => {
    expect(giorniInParole(["2026-11-02", "2026-11-03", "2026-11-08", "2026-11-11", "2026-11-12"])).toBe("dal 2 al 3, l'8, dall'11 al 12");
  });
  it("un caso nuovo avvisa sul telefono, con parole chiare", () => {
    expect(CASI_CON_AVVISO).toContain("MALATTIA_LAVORATA");
    expect(titoloAvviso("MALATTIA_LAVORATA", 1)).toBe("Una persona in malattia pagata come se avesse lavorato");
    expect(titoloAvviso("MALATTIA_LAVORATA", 3)).toBe("3 persone in malattia pagate come se avessero lavorato");
  });
});
