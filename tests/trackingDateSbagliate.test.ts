import { describe, expect, it } from "vitest";
import { avvisiIntestazione, findTrackingSheet, riparaDate, type DayCol } from "@/domain/presenze/tracking";
import { addDays, type Cell, type SheetGrid } from "@/domain/presenze/grid";

/** Colonne giorno di fila da una data, con un «buco» di una colonna ogni 7 (i totali della settimana). */
const fila = (da: string, n: number, primaCol = 7): DayCol[] => Array.from({ length: n }, (_, i) => ({ col: primaCol + i + Math.floor(i / 7), date: addDays(da, i) }));
const scrivi = (cols: DayCol[], da: number, a: number, f: (iso: string) => string) => cols.map((c, i) => (i >= da && i <= a ? { ...c, date: f(c.date) } : c));
const mese = (m: string) => (iso: string) => `${iso.slice(0, 5)}${m}${iso.slice(7)}`;

describe("tracking: date dell'intestazione scritte con il mese o l'anno sbagliato (titolare 21/12/2026)", () => {
  // il caso vero: foglio di dicembre dal 30/11 al 03/01, la settimana 14–20 scritta 14/11–20/11
  const giusti = fila("2026-11-30", 35);
  it("una settimana in mezzo scritta con il mese prima si legge al suo posto", () => {
    const { cols, correzioni } = riparaDate(scrivi(giusti, 14, 20, mese("11")));
    expect(cols).toEqual(giusti);
    expect(correzioni).toHaveLength(7);
    expect(correzioni[0]).toEqual({ col: giusti[14].col, scritto: "2026-11-14", letto: "2026-12-14" });
  });
  it("la prima settimana scritta con l'anno sbagliato si legge con l'anno del resto del foglio", () => {
    const anno = (iso: string) => `2026${iso.slice(4)}`;
    const vecchio = fila("2025-12-01", 35);
    const { cols, correzioni } = riparaDate(scrivi(vecchio, 0, 6, anno));
    expect(cols).toEqual(vecchio);
    expect(correzioni.map((c) => c.scritto.slice(0, 4))).toEqual(Array(7).fill("2026"));
  });
  it("un foglio con i giorni in fila non si tocca", () => {
    expect(riparaDate(giusti)).toEqual({ cols: giusti, correzioni: [] });
  });
  it("un salto vero non si «corregge»: se il numero del giorno non è quello atteso resta com'è", () => {
    // dal 14 in poi il foglio riparte dal 21: mancano 7 giorni, non è un mese scritto male
    const conBuco = [...fila("2026-11-30", 14), ...fila("2026-12-21", 14, 23)];
    expect(riparaDate(conBuco)).toEqual({ cols: conBuco, correzioni: [] });
    // una data sola buttata lì in fondo (una cella di servizio) non diventa un giorno del mese
    const conCoda = [...giusti, { col: 60, date: "2026-06-15" }];
    expect(riparaDate(conCoda)).toEqual({ cols: conCoda, correzioni: [] });
  });
  it("due metà scritte in mesi diversi senza un tratto che le leghi non si indovinano", () => {
    // 14 giorni di dicembre, poi 14 giorni scritti a novembre in coda: non è più corta del tratto accanto, non si tocca
    const dubbio = [...fila("2026-11-30", 14), ...fila("2026-11-14", 14, 23)];
    expect(riparaDate(dubbio).correzioni).toEqual([]);
  });

  // dal foglio intero: il lettore corregge e lo dice
  const foglio = (date: string[]): SheetGrid => {
    const intest: Cell[] = ["Nome", "CF", "", "", "", "", "Tipo"];
    date.forEach((d, i) => { intest.push(new Date(`${d}T00:00:00Z`)); if (i % 7 === 6) intest.push("TOTALI"); });
    const riga = (tipo: string, ore: number): Cell[] => { const r: Cell[] = ["PERSONA INVENTATA", "", "", "", "", "", tipo]; date.forEach((_, i) => { r.push(ore); if (i % 7 === 6) r.push(ore * 7); }); return r; };
    return { name: "Dicembre", rows: [[], [], intest, riga("Standard", 6.5), riga("Totali", 6.5)], formulas: new Set(), notes: new Map() };
  };
  it("il foglio di dicembre con la settimana scritta a novembre copre tutti i 31 giorni, e l'avviso dice cosa correggere", () => {
    const date = scrivi(giusti, 14, 20, mese("11")).map((c) => c.date);
    const ts = findTrackingSheet([foglio(date)], 2026, 12);
    const dic = ts.dayCols.filter((d) => d.date.startsWith("2026-12-"));
    expect(dic).toHaveLength(31);
    // le ore del 14 stanno nella colonna dove nel file c'è scritto 14/11
    expect(ts.grid.rows[3][dic.find((d) => d.date === "2026-12-14")!.col]).toBe(6.5);
    const avvisi = avvisiIntestazione(ts, 2026, 12);
    expect(avvisi).toHaveLength(1);
    expect(avvisi[0]).toContain('il foglio "Dicembre" ha i giorni dal 14/12 al 20/12 scritti come 14/11–20/11');
    expect(avvisi[0]).toContain("Correggi le date nell'intestazione del file");
  });
  it("un foglio giusto non dà avvisi; uno a cui mancano giorni che non si possono indovinare lo dice", () => {
    expect(avvisiIntestazione(findTrackingSheet([foglio(giusti.map((c) => c.date))], 2026, 12), 2026, 12)).toEqual([]);
    // la settimana 14–20 scritta con giorni di tutt'altro mese e numero: non si corregge, ma si dice che mancano
    const rotto = scrivi(giusti, 14, 20, (iso) => addDays(iso, -45)).map((c) => c.date);
    const a = avvisiIntestazione(findTrackingSheet([foglio(rotto)], 2026, 12), 2026, 12);
    expect(a).toHaveLength(1);
    expect(a[0]).toContain("non trovo i giorni 14, 15, 16, 17, 18, 19, 20 di 12/2026");
  });
});
