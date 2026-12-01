import { describe, expect, it } from "vitest";
import { fineAnno, maturatoMensile, type RateiCompleti } from "@/domain/personale/buste";

const r = (mese: string, codice: string, ferieMatur: number, ferieSaldo: number, extra: Partial<RateiCompleti> = {}): RateiCompleti => ({ mese, station: "DER1", gruppo: "SIC", codice, nome: codice, qualifica: "", ferieUnita: "GG", ferieSaldo, ferieMatur, ferieGoduto: 0, rolSaldo: 10, rolMatur: Number(mese.slice(5)) * 4, exfestSaldo: null, exfestMatur: null, ...extra });

describe("maturato al mese", () => {
  it("è la media delle ultime tre differenze tra buste consecutive", () => {
    expect(maturatoMensile([{ mese: "2026-08", matur: 16 }, { mese: "2026-09", matur: 18 }, { mese: "2026-10", matur: 20 }, { mese: "2026-11", matur: 22 }])).toBe(2);
    expect(maturatoMensile([{ mese: "2026-10", matur: 9 }, { mese: "2026-11", matur: 10 }])).toBe(1); // part-time: matura la metà
  });
  it("salta i buchi, il cambio d'anno e chi ha una sola busta", () => {
    expect(maturatoMensile([{ mese: "2026-11", matur: 22 }])).toBeNull();
    expect(maturatoMensile([{ mese: "2026-08", matur: 16 }, { mese: "2026-11", matur: 22 }])).toBeNull();
    expect(maturatoMensile([{ mese: "2025-12", matur: 26 }, { mese: "2026-01", matur: 2.2 }])).toBeNull();
  });
});

describe("saldo a fine anno", () => {
  const tutti = [r("2026-09", "A", 18, 12), r("2026-10", "A", 20, 13), r("2026-11", "A", 22, 14), r("2026-10", "B", 9, 5, { station: "DLO4" }), r("2026-11", "B", 10, 6), r("2026-11", "C", 2, 2)];
  const ultime = tutti.filter((x) => x.mese === "2026-11");
  it("oggi + quello che matura nei mesi che mancano, per ogni persona", () => {
    const f = fineAnno(tutti, ultime, {});
    expect(f["DER1|SIC|A"].mesiMancanti).toBe(1);
    expect(f["DER1|SIC|A"].ferie).toEqual({ oggi: 14, mensile: 2, fineAnno: 16 });
    expect(f["DER1|SIC|A"].rol).toEqual({ oggi: 10, mensile: 4, fineAnno: 14 });
    expect(f["DER1|SIC|A"].exfest.oggi).toBeNull();
  });
  it("segue chi ha cambiato station e conta la metà per il part-time", () => {
    expect(fineAnno(tutti, ultime, {})["DER1|SIC|B"].ferie).toEqual({ oggi: 6, mensile: 1, fineAnno: 7 });
  });
  it("chi ha una sola busta non ha la proiezione", () => {
    expect(fineAnno(tutti, ultime, {})["DER1|SIC|C"].ferie).toEqual({ oggi: 2, mensile: null, fineAnno: null });
  });
  it("oggi usa la stima con il tracking quando c'è", () => {
    const f = fineAnno(tutti, ultime, { "DER1|SIC|A": { ferie: 11, rol: 6, exfest: null } });
    expect(f["DER1|SIC|A"].stimato).toBe(true);
    expect(f["DER1|SIC|A"].ferie).toEqual({ oggi: 11, mensile: 2, fineAnno: 13 });
  });
  it("con la busta di dicembre non si aggiunge niente", () => {
    const dic = [...tutti, r("2026-12", "A", 24, 9)];
    expect(fineAnno(dic, dic.filter((x) => x.mese === "2026-12"), {})["DER1|SIC|A"].ferie.fineAnno).toBe(9);
  });
});
