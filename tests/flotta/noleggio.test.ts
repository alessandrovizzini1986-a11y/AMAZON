import { describe, expect, it } from "vitest";
import { canoniMese } from "@/domain/conto/economico";
import { mezziConCanoneFO, noleggiFO, quotaCanone } from "@/domain/costi/fo";
import { quotePerAppalto } from "@/domain/flotta/costiMese";
import { periodiNoleggio, type MezzoANoleggio } from "@/domain/flotta/noleggio";
import { lettoreStation, periodiDelMezzo } from "@/domain/flotta/spostamenti";

// Titolare 24/12/2026: una regola sola per i giorni a noleggio. Mezzi e date inventati.
const m = (x: Partial<MezzoANoleggio>): MezzoANoleggio => ({ dismesso: false, inizio: null, fine: null, station: "DVN1", storia: [], ...x });
const h = (station: string, da: string, a: string | null) => ({ station, da, a });
const letti = (x: Partial<MezzoANoleggio>) => periodiNoleggio(m(x)).map((p) => [p.station, p.da, p.a]);

describe("(a) furgone restituito e poi tornato", () => {
  it("in flotta, storia chiusa e contratto nuovo: riparte dal contratto nuovo, nella station della scheda", () => {
    expect(letti({ inizio: "2026-12-18", fine: "2026-11-25", storia: [h("DLO2", "2025-03-01", "2026-11-25")] })).toEqual([["DLO2", "2025-03-01", "2026-11-25"], ["DVN1", "2026-12-18", null]]);
  });
  it("storia ripresa: vale il più vecchio tra il contratto nuovo e la ripresa, dopo l'uscita", () => {
    const storia = [h("DLO2", "2025-03-01", "2026-08-13"), h("DVN1", "2026-12-17", null)];
    expect(letti({ inizio: "2026-12-03", storia })).toEqual([["DLO2", "2025-03-01", "2026-08-13"], ["DVN1", "2026-12-03", null]]); // il sito ha letto il ritorno 14 giorni dopo
    expect(letti({ inizio: "2026-12-20", storia })[1]).toEqual(["DVN1", "2026-12-17", null]); // era già in station
    expect(letti({ inizio: "2025-03-01", storia })[1]).toEqual(["DVN1", "2026-12-17", null]); // il contratto scritto è quello vecchio
  });
  it("il contratto cominciato prima della storia vale dal suo primo giorno", () => {
    expect(letti({ inizio: "2026-11-27", storia: [h("DVN1", "2026-12-02", null)] })).toEqual([["DVN1", "2026-11-27", null]]);
    // un contratto rinnovato mentre il mezzo c'è non toglie i giorni prima
    expect(letti({ inizio: "2026-12-15", storia: [h("DVN1", "2026-07-08", null)] })).toEqual([["DVN1", "2026-07-08", null]]);
  });
});

describe("(b) in flotta con la storia chiusa", () => {
  it("conta dal giorno dopo, nella station della scheda", () => {
    expect(letti({ inizio: "2025-01-10", storia: [h("DLO4", "2025-01-10", "2026-10-05")] })).toEqual([["DLO4", "2025-01-10", "2026-10-05"], ["DVN1", "2026-10-06", null]]);
    // stessa station: un periodo solo
    expect(letti({ inizio: "2025-01-10", storia: [h("DVN1", "2025-01-10", "2026-10-05")] })).toEqual([["DVN1", "2025-01-10", null]]);
  });
  it("una storia aperta in una station diversa dalla scheda resta com'è", () => {
    expect(letti({ storia: [h("DLO4", "2026-01-01", null)] })).toEqual([["DLO4", "2026-01-01", null]]);
  });
});

describe("(c) periodi che si toccano o si sovrappongono", () => {
  it("ogni giorno una volta sola, nella station del periodo cominciato più tardi", () => {
    expect(letti({ storia: [h("GLS", "2026-01-01", null), h("DVN1", "2026-12-10", null)] })).toEqual([["GLS", "2026-01-01", "2026-12-09"], ["DVN1", "2026-12-10", null]]);
    expect(letti({ storia: [h("GLS", "2026-01-01", null), h("DVN1", "2026-12-10", "2026-12-20")] })).toEqual([["GLS", "2026-01-01", "2026-12-09"], ["DVN1", "2026-12-10", "2026-12-20"], ["GLS", "2026-12-21", null]]);
  });
  it("il giorno del passaggio va alla station nuova, in qualunque ordine arrivino le righe", () => {
    const storia = [h("DVN1", "2026-12-10", null), h("GLS", "2026-01-01", "2026-12-10")];
    expect(letti({ storia })).toEqual([["GLS", "2026-01-01", "2026-12-09"], ["DVN1", "2026-12-10", null]]);
    const q = quotePerAppalto("2026-12", periodiNoleggio(m({ storia })), (s) => s !== "GLS");
    expect(Math.round(q.GLS * 31)).toBe(9); expect(Math.round(q.AMAZON * 31)).toBe(22);
  });
  it("lo stesso giorno aperto due volte non si paga due volte", () => {
    const periodi = periodiNoleggio(m({ storia: [h("DVN1", "2026-01-01", null), h("DVN1", "2026-06-01", null)] }));
    expect(canoniMese("2026-12", periodi.map((p) => ({ ...p, canone: 620, sostitutivo: false })))).toEqual({ DVN1: 620 });
  });
});

describe("(d) la fine del contratto non è l'uscita", () => {
  it("per un mezzo in flotta, passata o più vecchia dell'inizio", () => {
    expect(letti({ inizio: "2025-03-01", fine: "2026-06-30" })).toEqual([["DVN1", "2025-03-01", null]]);
    expect(letti({ inizio: "2026-11-20", fine: "2025-12-18" })).toEqual([["DVN1", "2026-11-20", null]]);
    expect(letti({})).toEqual([["DVN1", "2000-01-01", null]]); // senza date: da sempre
  });
  it("per un cessato con la fine del noleggio di prima: vale l'uscita della storia", () => {
    expect(letti({ dismesso: true, inizio: "2026-11-27", fine: "2025-12-18", storia: [h("DVN1", "2025-01-08", "2025-12-18"), h("DVN1", "2026-11-27", "2026-12-15")] })).toEqual([["DVN1", "2025-01-08", "2025-12-18"], ["DVN1", "2026-11-27", "2026-12-15"]]);
    expect(letti({ dismesso: true, inizio: "2026-11-27", fine: "2025-12-18" })).toEqual([]); // senza storia non si sa quando è uscito
  });
});

describe("(e) cessati", () => {
  it("fino al giorno dell'uscita nella storia; storia aperta o assente: fino alla fine del contratto; senza date non si conta", () => {
    expect(letti({ dismesso: true, inizio: "2025-01-10", fine: "2027-06-18", storia: [h("DVN1", "2025-01-10", "2026-12-15")] })).toEqual([["DVN1", "2025-01-10", "2026-12-15"]]); // uscito prima della fine del contratto
    expect(letti({ dismesso: true, fine: "2026-12-10", storia: [h("DVN1", "2025-01-10", null)] })).toEqual([["DVN1", "2025-01-10", "2026-12-10"]]);
    expect(letti({ dismesso: true, fine: "2026-11-30" })).toEqual([["DVN1", "2000-01-01", "2026-11-30"]]);
    expect(letti({ dismesso: true })).toEqual([]);
    expect(letti({ dismesso: true, storia: [h("DVN1", "2025-01-10", null)] })).toEqual([]);
  });
  it("con l'uscita scritta e una riga rimasta aperta da prima, si ferma all'uscita (titolare 28/12/2026)", () => {
    const storia = [h("DVN1", "2024-02-23", "2026-10-03"), h("DVN1", "2026-07-08", null)];
    expect(letti({ dismesso: true, fine: "2028-02-22", storia })).toEqual([["DVN1", "2024-02-23", "2026-10-03"]]);
    expect(letti({ dismesso: true, storia })).toEqual([["DVN1", "2024-02-23", "2026-10-03"]]); // anche senza la fine del contratto
    expect(letti({ dismesso: false, storia })).toEqual([["DVN1", "2024-02-23", null]]); // in flotta non cambia niente
  });
  it("se la riga aperta comincia con l'uscita o dopo, il mezzo era passato di station o tornato: vale la fine del contratto", () => {
    expect(letti({ dismesso: true, fine: "2026-12-20", storia: [h("GLS", "2026-01-01", "2026-12-10"), h("DVN1", "2026-12-10", null)] })).toEqual([["GLS", "2026-01-01", "2026-12-09"], ["DVN1", "2026-12-10", "2026-12-20"]]);
    expect(letti({ dismesso: true, fine: "2026-12-20", storia: [h("GLS", "2026-01-01", "2026-06-30"), h("DVN1", "2026-11-01", null)] })).toEqual([["GLS", "2026-01-01", "2026-06-30"], ["DVN1", "2026-11-01", "2026-12-20"]]);
  });
});

describe("(f) e (g): note, foglio F.O. e tabella danno lo stesso totale", () => {
  const st = lettoreStation(["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1", "GLS"]);
  const base = { stato: "ATTIVO", compagnia: "ALD", canone: 620, inizio: "2025-01-01" as string | null, fine: null as string | null, station: "DVN1", note: null as string | null };
  const mezzi = [
    { ...base, station: "DER2", note: "IN GLS FINO AL 21/12/2026", storia: [h("GLS", "2025-01-01", "2026-12-23"), h("DER2", "2026-12-23", null)] }, // GLS 21 giorni, DER2 10
    { ...base, storia: [h("DLO4", "2025-01-01", "2026-12-16"), h("DVN1", "2026-12-16", null)] }, // DLO4 15, DVN1 16
    { ...base, inizio: "2026-12-18", fine: "2026-11-25", storia: [h("DVN1", "2025-01-01", "2026-11-25")] }, // DVN1 14
    { ...base, stato: "DISMESSO", fine: "2027-05-01", storia: [h("DER1", "2025-01-01", "2026-12-05")] }, // DER1 5
    { ...base, stato: "SOSTITUTIVO", storia: [h("DVN1", "2025-01-01", null)] },
  ];
  it("il foglio F.O. usa la station di quel giorno, non quella di oggi", () => {
    const fo = mezzi.map((v) => ({ stato: v.stato, leasingCompany: v.compagnia, canoneMese: v.canone, periodi: periodiDelMezzo(v, st) }));
    const n = noleggiFO(fo, "2026-12");
    expect(Object.fromEntries(n.map((c) => [c.station, c.importo]))).toEqual({ DER2: 200, DLO4: 300, DVN1: 600, DER1: 100 }); // 20 € al giorno
    expect(n.find((c) => c.station === "DVN1")!.mezzi).toBe(2);
    expect(mezziConCanoneFO(fo, "2026-12")).toBe(4);
    // la nota dell'Excel conta una volta il mezzo spostato, come la pagina
    expect([...new Set(n.map((c) => c.riga))].reduce((t, r) => t + n.find((c) => c.riga === r)!.mezziRiga, 0)).toBe(4);
    expect(n.reduce((t, c) => t + c.mezzi, 0)).toBe(5);
    expect(quotaCanone(fo[0], "2026-12", "GLS")).toBeCloseTo(420);
    // lo stesso totale del Conto economico e della tabella per noleggiatore
    const conto = canoniMese("2026-12", mezzi.flatMap((v) => periodiDelMezzo(v, st)));
    expect(conto).toEqual({ GLS: 420, DER2: 200, DLO4: 300, DVN1: 600, DER1: 100 });
    const tabella = mezzi.filter((v) => v.stato !== "SOSTITUTIVO").map((v) => quotePerAppalto("2026-12", periodiDelMezzo(v, st), (s) => s !== "GLS"));
    expect(tabella.reduce((t, q) => t + q.AMAZON * 620, 0)).toBeCloseTo(1200); expect(tabella.reduce((t, q) => t + q.GLS * 620, 0)).toBeCloseTo(420);
  });
});
