import { describe, expect, it } from "vitest";
import { accorpaVolumi, costoPerPaccoDriverMesi, dnrInSalita, proposteCollegamento, vociCostoDaConto, vociRicavo } from "@/domain/costoPacco/voci";
import { contaEsito, righePerDb, sqlUpsert, transporterDaRighe } from "@/domain/costoPacco/upsert";
import { costoPerPaccoDriver, costoPerPaccoStazione } from "@/lib/costo-pacco/calcolo";
import { COLONNE } from "@/lib/costo-pacco/export-schema";

const vol = (data: string, stazione: string, spediti: number) => ({ data, stazione, spediti, consegnati: spediti - 10, dnr: 1, rotte: 5, rts: 10 });
const conto = (mese: string, righe: [string, number | null, number][]) => ({ mese, perStation: righe.map(([chiave, personale, mezzi]) => ({ chiave, costi: { personale: { valore: personale }, mezzi: { valore: mezzi }, carburante: { valore: 0 }, pedaggi: { valore: null }, parcheggi: { valore: 0 }, altri: { valore: null } } })) });

describe("integrazione costo per pacco", () => {
  it("accorpa DLZ3 in DLZ2 e DVN5/DVN6 in DVN1", () => {
    const v = accorpaVolumi([vol("2026-03-02", "DLZ2", 100), vol("2026-03-02", "DLZ3", 5), vol("2026-03-02", "DVN6", 7), vol("2026-03-02", "DVN1", 50)]);
    expect(v.find((x) => x.stazione === "DLZ2")!.spediti).toBe(105);
    expect(v.find((x) => x.stazione === "DVN1")!.spediti).toBe(57);
    expect(v.some((x) => x.stazione === "DLZ3" || x.stazione === "DVN6")).toBe(false);
  });

  it("voci di costo dal Conto economico: GLS fuori, mese tagliato pro-rata, mesi senza personale segnalati", () => {
    const { voci, mesiSenzaPersonale } = vociCostoDaConto([conto("2026-03", [["DER1", 3100, 620], ["GLS", 999, 999]]), conto("2026-04", [["DER1", null, 300]])], "2026-03-01", "2026-04-15");
    expect(voci.filter((v) => v.stazione === "GLS")).toHaveLength(0);
    expect(voci.find((v) => v.categoria === "personale" && v.da === "2026-03-01")!.importo).toBe(3100);
    const mezziApr = voci.find((v) => v.categoria === "mezzi" && v.da === "2026-04-01")!;
    expect(mezziApr.a).toBe("2026-04-15");
    expect(mezziApr.importo).toBeCloseTo(150, 6);
    expect(mesiSenzaPersonale).toEqual(["2026-04"]);
  });

  it("il totale dei costi è uguale a quello del Conto economico in ogni vista", () => {
    const volumi = ["2026-03-01", "2026-03-02", "2026-03-31"].map((d) => vol(d, "DER1", 100));
    const { voci } = vociCostoDaConto([conto("2026-03", [["DER1", 3100, 620]])], "2026-03-01", "2026-03-31");
    for (const tipo of ["mese", "settimana_iso", "settimana_amazon"] as const) {
      const tot = costoPerPaccoStazione({ volumi, costi: voci, tipo, copertura: { da: "2026-03-01", a: "2026-03-31" } }).filter((r) => r.stazione === "TOTALE").reduce((a, r) => a + r.costo, 0);
      expect(tot).toBeCloseTo(3720, 6);
    }
  });

  it("ricavi per DS e giorno, con le DS accorpate", () => {
    const v = vociRicavo([{ ds: "DVN5", data: "2026-03-02", avere: 10 }, { ds: "DVN1", data: "2026-03-02", avere: 5 }]);
    expect(v).toEqual([{ categoria: "ricavi", da: "2026-03-02", a: "2026-03-02", importo: 15, stazione: "DVN1" }]);
  });

  it("collega solo quando il nome è di una persona sola", () => {
    const p = proposteCollegamento([{ transporterId: "A1", nome: "Prova Mario" }, { transporterId: "A2", nome: "PROVA LUIGI" }], [{ chiave: "SIC:1", nome: "MARIO PROVA" }, { chiave: "SIC:2", nome: "LUIGI PROVA" }, { chiave: "STD:9", nome: "Prova Luigi" }]);
    expect(p.get("A1")?.chiave).toBe("SIC:1");
    expect(p.has("A2")).toBe(false);
  });

  it("con voci mensili il conto per driver mese per mese dà lo stesso risultato del kit su tutto il periodo", () => {
    const volumi = [vol("2026-03-31", "DER1", 300), vol("2026-04-01", "DER1", 200)];
    const vd = [{ data: "2026-03-31", stazione: "DER1", transporterId: "T1", spediti: 300, consegnati: 290, dnr: 1 }, { data: "2026-04-01", stazione: "DER1", transporterId: "T1", spediti: 120, consegnati: 118, dnr: 0 }, { data: "2026-04-01", stazione: "DER1", transporterId: "T2", spediti: 80, consegnati: 80, dnr: 0 }];
    // voci mensili, come quelle del Conto economico e del Costo per rotta
    const costi = [{ categoria: "mezzi", da: "2026-03-01", a: "2026-03-31", importo: 500, stazione: "DER1" }, { categoria: "mezzi", da: "2026-04-01", a: "2026-04-30", importo: 300, stazione: "DER1" }, { categoria: "personale", da: "2026-03-01", a: "2026-03-31", importo: 3100, transporterId: "T1" }, { categoria: "personale", da: "2026-04-01", a: "2026-04-30", importo: 3000, transporterId: "T1" }];
    const a = costoPerPaccoDriverMesi({ volumi, volumiDriver: vd, costi, tipo: "settimana_iso" });
    const b = costoPerPaccoDriver({ volumi, volumiDriver: vd, costi, tipo: "settimana_iso" });
    expect(a.map((r) => [r.periodo, r.transporterId, r.spediti, Math.round(r.costoDiretto * 1e6), Math.round(r.quotaStruttura * 1e6)])).toEqual(b.map((r) => [r.periodo, r.transporterId, r.spediti, Math.round(r.costoDiretto * 1e6), Math.round(r.quotaStruttura * 1e6)]));
  });

  it("DNR in salita: doppio della media della DS e più alto di prima", () => {
    const righe: { data: string; stazione: string; transporterId: string; consegnati: number; dnr: number }[] = [];
    for (let g = 1; g <= 27; g++) {
      const d = `2026-10-${String(g).padStart(2, "0")}`;
      righe.push({ data: d, stazione: "DER1", transporterId: "T1", consegnati: 40, dnr: g % 9 === 0 ? 1 : 0 }); // 3 DNR su 1080
      for (const t of ["T2", "T3", "T4"]) righe.push({ data: d, stazione: "DER1", transporterId: t, consegnati: 200, dnr: 0 });
    }
    righe.push({ data: "2026-09-10", stazione: "DER1", transporterId: "T1", consegnati: 400, dnr: 0 });
    const x = dnrInSalita(righe, "2026-11-10");
    expect(x.map((d) => d.transporterId)).toEqual(["T1"]);
    expect(x[0].perMillePrima).toBe(0);
  });

  it("upsert: colonne del file → tabella, senza il nome del driver, doppioni tolti", () => {
    const c = COLONNE.driver_giorno;
    const riga = (sp: number) => c.map((k) => (k === "data" ? "2026-03-02" : k === "stazione" ? "DER1" : k === "transporter_id" ? "T1" : k === "nome" ? "PROVA MARIO" : k === "spediti" ? sp : 0));
    const r = righePerDb("driver_giorno", [riga(10), riga(12)]);
    expect(r).toHaveLength(1);
    expect(r[0]).not.toContain("PROVA MARIO");
    expect(r[0][3]).toBe(12);
    const s = sqlUpsert("driver_giorno", r, "imp1");
    expect(s.text).toContain('ON CONFLICT ("data", "stazione", "transporterId")');
    expect(s.text).toContain("IS DISTINCT FROM");
    expect(s.params.at(-1)).toBe("imp1");
    expect(transporterDaRighe([riga(10)])[0]).toMatchObject({ transporterId: "T1", nome: "PROVA MARIO", stazioni: ["DER1"] });
    expect(contaEsito(10, [{ nuova: true }, { nuova: false }])).toEqual({ nuove: 1, aggiornate: 1, invariate: 8 });
  });
});
