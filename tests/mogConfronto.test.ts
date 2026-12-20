import { describe, expect, it } from "vitest";
import { confrontoMog, mogChiuso, rischioMog, TOLLERANZA_MOG_EURO, type EsitoSalvato, type IntegrazioneFatturata } from "@/domain/mog/confronto";

const e = (cf: string, costo: number, stato = costo ? "SOTTO MOG" : "OK", gap: number | null = costo ? -costo / 20 : 0): EsitoSalvato => ({ station: "DER1", cf, nome: `PROVA ${cf}`, stato, oreMog: 100, gap, costoIntegrazione: costo, finoA: "2026-11-30" });
const f = (cf: string, costo: number, station = "DER1"): IntegrazioneFatturata => ({ station, cf, nome: `PROVA ${cf}`, costo });

describe("integrazioni MOG: conto del sito contro fattura", () => {
  it("stessa cifra, entro la tolleranza: torna", () => {
    const r = confrontoMog([e("A", 100)], [f("A", 100 + TOLLERANZA_MOG_EURO)]);
    expect(r.righe[0].esito).toBe("UGUALE");
    expect(r.daGuardare).toHaveLength(0); expect(r.inPiu).toBe(0);
  });
  it("fatturata a chi per il sito era a posto, o non c'era: non prevista, da guardare per tutta la cifra", () => {
    const r = confrontoMog([e("A", 0)], [f("A", 80), f("B", 40)]);
    expect(r.righe.map((x) => [x.cf, x.esito])).toEqual([["A", "NON_PREVISTA"], ["B", "NON_PREVISTA"]]);
    expect(r.inPiu).toBe(120); expect(r.daGuardare).toHaveLength(2);
    expect(r.righe.find((x) => x.cf === "B")!.stato).toBeNull();
  });
  it("fatturata più del conto: da guardare per la differenza; meno del conto e non fatturata no", () => {
    const r = confrontoMog([e("A", 100), e("B", 100), e("C", 100)], [f("A", 160), f("B", 60)]);
    const per = Object.fromEntries(r.righe.map((x) => [x.cf, x]));
    expect(per.A.esito).toBe("IN_PIU"); expect(per.A.differenza).toBe(60);
    expect(per.B.esito).toBe("IN_MENO"); expect(per.C.esito).toBe("NON_FATTURATA");
    expect(r.daGuardare.map((x) => x.cf)).toEqual(["A"]); expect(r.inPiu).toBe(60);
  });
  it("i totali sono la somma delle righe, e più righe della stessa persona si sommano", () => {
    const r = confrontoMog([e("A", 100), e("B", 50)], [f("A", 60), f("A", 40), f("C", 30)]);
    expect(r.calcolato).toBe(150); expect(r.fatturato).toBe(130);
    expect(r.calcolato).toBe(r.righe.reduce((t, x) => t + x.calcolato, 0));
    expect(r.righe.find((x) => x.cf === "A")!.esito).toBe("UGUALE");
    expect(r.personeCalcolate).toBe(2); expect(r.personeFatturate).toBe(2);
  });
  it("chi non ha né conto né fattura non compare; il codice fiscale non guarda maiuscole e spazi", () => {
    const r = confrontoMog([e("abc ", 100), e("Z", 0)], [f("ABC", 100)]);
    expect(r.righe).toHaveLength(1); expect(r.righe[0].esito).toBe("UGUALE");
  });
  it("una nota di credito che azzera l'integrazione non è una riga da guardare", () => {
    const r = confrontoMog([], [f("A", 50), f("A", -50)]);
    expect(r.righe).toHaveLength(0);
  });
});

describe("mese chiuso o in corso", () => {
  it("chiuso se il conto arriva a fine mese; gli esiti vecchi senza data erano di Fine mese", () => {
    expect(mogChiuso("2026-11", "2026-11-30")).toBe(true);
    expect(mogChiuso("2026-11", "2026-11-20")).toBe(false);
    expect(mogChiuso("2026-02", "2026-02-28")).toBe(true);
    expect(mogChiuso("2026-11", null)).toBe(true);
  });
});

describe("a rischio nel mese in corso", () => {
  it("conta «A RISCHIO» e «ZERO ORE», con le ore mancanti e la stima alla tariffa", () => {
    const r = rischioMog([e("A", 0, "A RISCHIO", -10), e("B", 0, "ZERO ORE", -100), e("C", 0, "OK", 5), e("D", 0, "NON IN FILE MOG", null)], 20);
    expect(r.persone).toBe(2); expect(r.ore).toBe(110); expect(r.stima).toBe(2200);
    expect(r.righe.map((x) => x.cf)).toEqual(["B", "A"]);
    expect(r.stima).toBe(r.righe.reduce((t, x) => t + x.stima, 0));
  });
});
