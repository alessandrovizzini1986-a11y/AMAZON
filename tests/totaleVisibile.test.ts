import { describe, expect, it } from "vitest";
import { coppieTotale, eTotale, righeDiTotale, totaleNascosto, versoIlTotale } from "@/domain/totaleVisibile";

describe("totale sempre visibile", () => {
  it("riconosce la riga del totale", () => {
    expect(eTotale("Totale")).toBe(true);
    expect(eTotale("Totale Amazon")).toBe(true);
    expect(eTotale("TOT. mese")).toBe(true);
    expect(eTotale("DER1")).toBe(false);
  });
  it("abbina i valori alle colonne, anche con celle su più colonne, e salta i vuoti", () => {
    expect(coppieTotale(["Station", "Teste", "Ore", "Costo €"], [{ testo: "Totale", colSpan: 1 }, { testo: "", colSpan: 2 }, { testo: "94.350,00", colSpan: 1 }])).toEqual([{ colonna: "Costo €", valore: "94.350,00" }]);
    expect(coppieTotale(["DS", "Ricavi", "Margine"], [{ testo: "Totale", colSpan: 1 }, { testo: "1.000", colSpan: 1 }, { testo: "—", colSpan: 1 }])).toEqual([{ colonna: "Ricavi", valore: "1.000" }]);
  });
  it("con Amazon e GLS i totali sono due e valgono tutti e due, non solo l'ultimo", () => {
    expect(righeDiTotale(["Totale Amazon", "Totale GLS"])).toEqual([0, 1]);
    expect(righeDiTotale(["Media", "Totale"])).toEqual([1]);
    expect(righeDiTotale(["Media"])).toEqual([]);
  });
  // schermo da 844 punti, libero fino a 704
  const basso = 704;
  it("tabella nella pagina: la striscia c'è finché il totale è più giù dello schermo", () => {
    expect(totaleNascosto({ tabella: { top: 100, bottom: 2000 }, totale: { top: 1960 }, basso })).toBe(true);
    expect(totaleNascosto({ tabella: { top: -1500, bottom: 500 }, totale: { top: 460 }, basso })).toBe(false);
    expect(totaleNascosto({ tabella: { top: 700, bottom: 2000 }, totale: { top: 1960 }, basso })).toBe(false);
  });
  it("tabella in un riquadro che scorre: conta il riquadro, non la parte nascosta", () => {
    const riq = (top: number) => ({ tabella: { top, bottom: top + 2200 }, totale: { top: top + 2160 }, riquadro: { top, bottom: top + 590 }, basso });
    expect(totaleNascosto(riq(80))).toBe(true); // il riquadro è tutto sullo schermo, il totale è sotto il suo bordo
    expect(totaleNascosto(riq(-300))).toBe(false); // resta in vista solo la coda del riquadro: sotto c'è altro da leggere
    expect(totaleNascosto(riq(-900))).toBe(false); // il riquadro è già uscito dallo schermo
    // scorso fino in fondo al riquadro il totale si vede
    expect(totaleNascosto({ tabella: { top: -1530, bottom: 670 }, totale: { top: 630 }, riquadro: { top: 80, bottom: 670 }, basso })).toBe(false);
  });
  it("al tocco si scorre prima il riquadro, poi la pagina fino alla riga", () => {
    expect(versoIlTotale({ totale: { top: 1500 }, pagina: { scroll: 200, altezza: 800 } })).toEqual({ riquadro: null, pagina: 1300 });
    // riquadro da 600 punti con 2.200 di tabella: va in fondo (1.600), la riga sale a 640 e la pagina scorre di 240
    expect(versoIlTotale({ totale: { top: 2240 }, riquadro: { top: 80, altezza: 600, scroll: 0, scrollMax: 1600 }, pagina: { scroll: 1000, altezza: 800 } })).toEqual({ riquadro: 1600, pagina: 1240 });
  });
});
