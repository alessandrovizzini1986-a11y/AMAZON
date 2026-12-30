import { describe, expect, it } from "vitest";
import { derivaSic, oreDaMinuti, type CedolinoSic } from "@/domain/personale/derivaSic";

const g = (n: number, ore: number, giust: [string, number][] = [], str = 0) => ({ g: n, ore, str, giust });
const ced = (x: Partial<CedolinoSic>): CedolinoSic => ({ station: "DER1", codice: "1", cf: "CF1", nome: "Persona Di Prova", qualifica: "Autista", meseLavoro: "2026-11", totCompetenze: 2000, voci: [], ratei: {}, calendario: { mese: "2026-11", giorni: [g(1, 8)] }, ...x });
const v = (descrizione: string, x: object = {}) => ({ sezione: "VOCI", codice: "X", descrizione, ...x });

describe("dai cedolini dei dipendenti alle tabelle", () => {
  it("le ore del calendario sono ore e minuti: 7,48 sono 7 ore e 48 minuti", () => {
    expect(oreDaMinuti(7.48)).toBeCloseTo(7.8);
    expect(oreDaMinuti(8)).toBe(8);
    expect(oreDaMinuti(0.3)).toBeCloseTo(0.5);
  });
  it("busta e lavoro stanno in due mesi diversi", () => {
    const o = derivaSic([ced({})], "2026-12", "2026-11");
    expect(o.bustaMese[0]).toMatchObject({ mese: "2026-12", teste: 1, lordo: 2000 });
    expect(o.mese[0]).toMatchObject({ mese: "2026-11", teste: 1, rotte: 1 });
    expect(o.lavoro[0]).toMatchObject({ meseLavoro: "2026-11", meseBusta: "2026-12" });
  });
  it("le rotte sono i giorni lavorati degli autisti, quelle a termine a parte; a GLS contano tutti", () => {
    const cs = [ced({}), ced({ codice: "2", qualifica: "Dispatcher" }), ced({ codice: "3", voci: [{ ...v("SCATTI"), nota: "Scad. T.D. 31-12-2026" }] }), ced({ codice: "4", station: "GLS", qualifica: "Team Leader" })];
    const o = derivaSic(cs, "2026-12", "2026-11");
    expect(o.mese.find((x) => x.station === "DER1")).toMatchObject({ ggLavorati: 3, rotte: 2, rotteTd: 1 });
    expect(o.mese.find((x) => x.station === "GLS")).toMatchObject({ rotte: 1, rotteTd: 0 });
    expect(o.lavoro.every((x) => x.station !== "GLS")).toBe(true);
  });
  it("malattia, infortunio, ferie, assenze; gli eventi si contano; permesso 104 e maternità non sono malattia", () => {
    const giorni = [g(1, 0, [["MA", 8]]), g(2, 0, [["MA", 8]]), g(3, 8), g(4, 0, [["MA", 8]]), g(5, 0, [["IN", 8]]), g(6, 0, [["FE", 7.48]]), g(7, 0, [["AN", 8]]), g(8, 0, [["AI", 8]]), g(9, 0, [["PH", 8]]), g(10, 0, [["MF", 8]])];
    const o = derivaSic([ced({ calendario: { mese: "2026-11", giorni } })], "2026-12", "2026-11");
    expect(o.assenze[0]).toMatchObject({ ggLavorati: 1, ggMalattia: 3, eventiMalattia: 2, ggInfortunio: 1, ggNonRetribuite: 1, ggIngiustificate: 1, ggAltre: 2 });
    expect(o.lavoro[0]).toMatchObject({ oreFerie: 7.8, ggFerie: 1, oreMalattia: 24, oreInfortunio: 8, oreOrdinarie: 8 });
    expect(o.mese[0]).toMatchObject({ persMalattia: 1, persInfortunio: 1, persAssenti: 1 });
  });
  it("straordinari e supplementari divisi, multe tra gli addebiti, righe escluse fuori", () => {
    const o = derivaSic([ced({ voci: [v("Straordinario 130%", { quantita: 3, competenza: 45 }), v("Lav. suppl. 118%", { quantita: 2, competenza: 25 }), v("Infraz. codice stradale", { trattenuta: 40 }), { ...v("Retribuzione", { competenza: 9 }), esclusa: "totale" }, v("Quota TFR", { figurato: 130 })] })], "2026-12", "2026-11");
    expect(o.lavoro[0]).toMatchObject({ oreStraord: 3, oreSuppl: 2 });
    expect(o.addebiti).toEqual([expect.objectContaining({ tipo: "MULTA", importo: 40 })]);
    expect(o.voce.find((x) => x.categoria === "RETRIBUZIONE")).toBeUndefined();
    expect(o.bustaMese[0]).toMatchObject({ tfr: 130 });
  });
  it("il saldo che manca si calcola, quello scritto resta; senza calendario la persona conta solo in busta", () => {
    const o = derivaSic([ced({ calendario: null, ratei: { "FERIE": { Matur: 22, Goduto: 15, "Res.ap": 1 }, "R.O.L.": { Matur: 40, Saldo: 2 }, "ExFEST": {} } })], "2026-12", "2026-11");
    expect(o.ratei[0]).toMatchObject({ ferieSaldo: 8, rolSaldo: 2, exfestSaldo: null });
    expect(o.mese[0]).toMatchObject({ teste: 0 });
    expect(o.assenze).toHaveLength(0);
  });
});
