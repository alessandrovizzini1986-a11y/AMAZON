import { describe, expect, it } from "vitest";
import { controlloCarenza, controlloForfait, costoRottaStd, percentualeCarenza, tipoOreExtra, trattenutePerPersona } from "@/domain/personale/controlliBuste";

describe("carenza di malattia", () => {
  const v = (codice: string, descrizione: string, giorni: number, importo: number) => ({ codice, nome: `Prova ${codice}`, station: "PRV1", descrizione, giorni, importo });
  it("percentuale dalla voce", () => {
    expect(percentualeCarenza("Carenza malattia 100%")).toBe(100);
    expect(percentualeCarenza("Carenza malattia 50%")).toBe(50);
    expect(percentualeCarenza("Carenza malattia")).toBe(100);
    expect(percentualeCarenza("Carenza infortunio")).toBeNull();
    expect(percentualeCarenza("Integr.malattia")).toBeNull();
  });
  it("segnala chi ha almeno 4 eventi e nessuna carenza ridotta", () => {
    const r = controlloCarenza([v("A", "Carenza malattia 100%", 6, 500), v("B", "Carenza malattia 100%", 3, 250), v("B", "Carenza malattia 50%", 2, 80), v("C", "Carenza malattia 100%", 2, 150)], [{ codice: "A", eventi: 3 }, { codice: "A", eventi: 2 }, { codice: "B", eventi: 6 }, { codice: "C", eventi: 1 }]);
    expect(r[0]).toMatchObject({ codice: "A", eventi: 5, giorniPieni: 6, segnale: true });
    expect(r.find((x) => x.codice === "B")).toMatchObject({ giorniRidotti: 2, pagatoRidotto: 80, segnale: false });
    expect(r.find((x) => x.codice === "C")?.segnale).toBe(false);
  });
});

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

import { controlloAssenze, famigliaDaCodice, famigliaDaVoce } from "@/domain/personale/controlliBuste";
describe("assenze non retribuite", () => {
  const b = { nome: "PROVA UNO", station: "DER1" };
  it("riconosce codici e voci", () => {
    expect(famigliaDaCodice("SPS")).toBe("SOSPENSIONE"); expect(famigliaDaCodice("FE")).toBeNull();
    expect(famigliaDaVoce("Permessi non retr.")).toBe("PERMESSO"); expect(famigliaDaVoce("Assenza per malattia")).toBeNull();
    expect(famigliaDaCodice("SOC")).toBeNull(); expect(famigliaDaVoce("Sospensione cautelare *")).toBeNull(); expect(famigliaDaVoce("Sospensione disciplin.")).toBe("SOSPENSIONE");
  });
  it("confronta sull'anno: la trattenuta del mese dopo conta, chi non l'ha mai avuta è segnalato", () => {
    const r = controlloAssenze([
      { ...b, codice: "PRV1", famiglia: "SOSPENSIONE", mese: "2026-08", ore: 80, giorni: 10, trattenuta: 0 },
      { ...b, codice: "PRV1", famiglia: "SOSPENSIONE", mese: "2026-09", ore: 0, giorni: 0, trattenuta: 880 },
      { ...b, codice: "PRV2", famiglia: "SOSPENSIONE", mese: "2026-03", ore: 40, giorni: 5, trattenuta: 0 },
      { ...b, codice: "PRV3", famiglia: "SOSPENSIONE", mese: "2026-03", ore: 40, giorni: 5, trattenuta: 440 },
      { ...b, codice: "PRV4", famiglia: "SOSPENSIONE", mese: "2026-03", ore: 40, giorni: 5, trattenuta: 110 },
    ]);
    const di = (c: string) => r.find((x) => x.codice === c)!;
    expect(di("PRV1").segnale).toBe(""); expect(di("PRV1").mesiTrattenuta).toEqual(["2026-09"]);
    expect(di("PRV2").segnale).toBe("mai trattenuta"); expect(di("PRV2").mancante).toBe(440);
    expect(di("PRV4").segnale).toBe("trattenuta bassa"); expect(di("PRV4").mancante).toBe(330);
    expect(r[0].codice).toBe("PRV2");
  });
  it("part-time: il valore dell'ora viene dalla sua retribuzione, non dalla mediana", () => {
    const mov = [
      { ...b, codice: "PRV1", famiglia: "SCIOPERO" as const, mese: "2026-03", ore: 8, giorni: 1, trattenuta: 88 },
      { ...b, codice: "PRV5", famiglia: "SCIOPERO" as const, mese: "2026-03", ore: 8, giorni: 1, trattenuta: 53 },
    ];
    expect(controlloAssenze(mov).find((x) => x.codice === "PRV5")!.segnale).toBe("trattenuta bassa");
    expect(controlloAssenze(mov, new Map([["PRV5", 1168]])).find((x) => x.codice === "PRV5")!.segnale).toBe("");
  });
});
