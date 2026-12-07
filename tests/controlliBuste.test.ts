import { describe, expect, it } from "vitest";
import { controlloForfait, costoRottaStd, tipoOreExtra, trattenutePerPersona } from "@/domain/personale/controlliBuste";

describe("straordinario a forfait", () => {
  const v = (mese: string, codice: string, descrizione: string, importo: number, quantita = 0) => ({ mese, station: "PRV1", gruppo: "SIC", codice, nome: `Prova ${codice}`, descrizione, quantita, importo });
  const c = controlloForfait([
    v("2030-01", "A", "Straordinario a forfait", 250), v("2030-01", "A", "Straordinario 130%", 60, 4), v("2030-01", "A", "Magg. Festiva 50%", 30),
    v("2030-02", "A", "Straordinario a forfait", 250),
    v("2030-01", "B", "Straordinario 130%", 90, 6), // B non ha il forfait: non è un errore
    v("2030-03", "C", "Straordinario a forfait", 400), v("2030-03", "C", "Lav. suppl. 118%", 20, 2),
  ]);
  it("segna solo i mesi con forfait e straordinari o supplementari pagati", () => {
    expect(c.righe).toHaveLength(3);
    expect(c.conErrore.map((x) => `${x.codice} ${x.mese}`)).toEqual(["A 2030-01", "C 2030-03"]);
    expect(c.conErrore[0]).toMatchObject({ forfait: 250, straordinari: 60, oreStraordinari: 4, maggiorazioni: 30 });
  });
  it("riepilogo per persona", () => {
    expect(c.persone[0]).toMatchObject({ codice: "A", mesiForfait: 2, forfait: 500, straordinari: 60, mesiConErrore: 1 });
    expect(c.persone.find((p) => p.codice === "B")).toBeUndefined();
  });
  it("tipi di voce", () => {
    expect(tipoOreExtra("Straordinario a forfait")).toBe("FORFAIT");
    expect(tipoOreExtra("SUPPLEMENTARE 18% M.C.")).toBe("SUPPLEMENTARE");
    expect(tipoOreExtra("Retribuzione")).toBeNull();
  });
});

describe("costo per rotta degli STD", () => {
  const b = (mese: string, codice: string, competenze: number, giorni: number, station = "PRV1") => ({ mese, station, codice, nome: `Somm ${codice}`, competenze, giorni });
  const r = costoRottaStd([b("2030-01", "X", 1000, 20), b("2030-01", "Y", 3000, 10), b("2030-02", "X", 2000, 20), b("2030-03", "X", 9999, 20)], [{ mese: "2030-01", station: "PRV1", costo: 8000 }, { mese: "2030-02", station: "PRV1", costo: 3200 }]);
  it("divide il costo dell'agenzia in proporzione alle buste, solo nei mesi con il consuntivo", () => {
    expect(r.mesi).toEqual(["2030-01", "2030-02"]);
    expect(r.stationMese[0]).toMatchObject({ coefficiente: 2, persone: 2, giorni: 30, costoRotta: 266.67 });
    const x = r.righe.find((p) => p.codice === "X")!, y = r.righe.find((p) => p.codice === "Y")!;
    expect(x).toMatchObject({ mesi: 2, costo: 5200, giorni: 40, costoRotta: 130 });
    expect(y).toMatchObject({ costo: 6000, giorni: 10, costoRotta: 600 });
    expect(r.righe[0].codice).toBe("Y"); // il più caro in cima
    const s = costoRottaStd([b("2030-01", "X", 1000, 0), b("2030-02", "X", 1000, 10)], [{ mese: "2030-01", station: "PRV1", costo: 500 }, { mese: "2030-02", station: "PRV1", costo: 900 }]);
    expect(s.senzaCalendario).toEqual(["2030-01"]);
    expect(s.righe[0]).toMatchObject({ costo: 900, giorni: 10, costoRotta: 90 });
  });
});

describe("trattenute per persona", () => {
  const t = (codice: string, voce: string, descrizione: string, importo: number) => ({ gruppo: "SIC", station: "PRV1", codice, nome: `Prova ${codice}`, voce, descrizione, importo, mesi: 2 });
  it("somma per tipo e lascia fuori le assenze", () => {
    const r = trattenutePerPersona([t("A", "TN518", "Infraz. codice stradale", 80), t("A", "TN600", "PIGNORAMENTO PRESSO TERZI", 300), t("A", "PXR100", "Assenza per malattia", 500), t("B", "TN100", "Tratt.sindacale", 20)]);
    expect(r[0]).toMatchObject({ codice: "A", totale: 380, T_MULTE: 80, T_TERZI: 300, T_SINDACALI: 0 });
    expect(r[1]).toMatchObject({ codice: "B", totale: 20, T_SINDACALI: 20 });
  });
});
