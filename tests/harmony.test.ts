import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  domenicaDi, durataMinuti, giorniHarmony, kmConfermati, kmWeeklyReport, leggiCsv, leggiFileHarmony, numero, righeServiceDetails, rotteHarmony, sostituisce, stazioneDa,
} from "@/domain/harmony";

// CSV anonimo della settimana 51 di DER1 (driver DRIVER_nnn, percorsi rinumerati): valori attesi dalle consegne del 16/12/2026
const csv = readFileSync(join(__dirname, "fixtures/harmony_der1_2026-12-13_anonimo.csv"), "utf8");
const TESTA = "Data,Stazione,Codice breve del fornitore,Affiliato consegna,Percorso,Tipo di servizio,Durata pianificata,Inizio turno,Fine turno,Distanza totale pianificata,Indennità Distanza Totale,Unità di misura distanza,Pacchetti pianificati consegnati,Pacchi restituiti,Pacchetti di ritiro pianificati,Escluso?";
const riga = (x: Partial<Record<"data" | "driver" | "percorso" | "tipo" | "durata" | "km" | "pacchi" | "escluso", string>>) =>
  [x.data ?? "2026-12-01", "Bologna (DER1)", "PROF", x.driver ?? "DRIVER_A", x.percorso ?? "R1", x.tipo ?? "Standard Parcel", x.durata ?? "7 h 48 min", "", "", "", x.km ?? "", "chilometri", x.pacchi ?? "", "", "", x.escluso ?? "no"].join(",");

describe("Harmony: settimana 51 di DER1", () => {
  const f = leggiFileHarmony(csv);
  const g = (d: string) => f.giorni.find((x) => x.data === d)!;

  it("legge tutte le 224 righe", () => { expect(f.righe).toBe(224); expect(f.stazione).toBe("DER1"); expect(f.settimana).toBe("2026-12-13"); });

  it("dà i valori attesi per giorno", () => {
    const attesi = [
      ["2026-12-13", 35, 4617, 0, 0, 35, 4617, 0],
      ["2026-12-14", 43, 5522, 17, 2230, 60, 7752, 0],
      ["2026-12-15", 55, 6974, 11, 1437, 66, 8411, 11],
    ] as const;
    for (const [d, normali, kmNormali, swa, kmSwa, rotte, km, provv] of attesi) {
      const x = g(d);
      expect([x.rotte - x.rotteSwa, x.km - x.kmSwa, x.rotteSwa, x.kmSwa, x.rotte, x.km, x.provvisorie]).toEqual([normali, kmNormali, swa, kmSwa, rotte, km, provv]);
    }
  });

  it("totale 20780 km e 161 rotte, 11 provvisorie", () => {
    expect(f.giorni.reduce((t, x) => t + x.km, 0)).toBe(20780);
    expect(f.giorni.reduce((t, x) => t + x.rotte, 0)).toBe(161);
    expect(f.giorni.reduce((t, x) => t + x.provvisorie, 0)).toBe(11);
  });

  it("non cade negli errori tipici (22687 = SWA del 14/12 contate due volte, 19343 = senza le provvisorie del 15/12)", () => {
    const righe = righeServiceDetails(csv);
    expect(righe.reduce((t, r) => t + (r.kmPagati ?? 0), 0)).toBe(22687);
    expect(righe.filter((r) => !r.escluso).reduce((t, r) => t + (r.kmPagati ?? 0), 0)).toBe(19343);
  });

  it("i km confermati del 15/12 sono quelli della testata del portale (6974, 55 rotte)", () => {
    expect(kmConfermati(f.rotte, "DER1", "2026-12-15")).toBe(6974);
    expect(f.rotte.filter((r) => r.data === "2026-12-15" && !r.provvisoria).length).toBe(55);
  });

  it("segnala i buchi nella sequenza SWAIN del 15/12 (le 3 SWA chieste)", () => {
    expect(g("2026-12-15").swaMancanti).toEqual(["SWAIN2", "SWAIN5", "SWAIN6"]);
    expect(g("2026-12-14").swaMancanti).toEqual([]);
  });

  it("una rotta con due driver conta una volta e somma i pacchi; i km sono su una riga", () => {
    const r = f.rotte.find((x) => x.data === "2026-12-13" && x.percorso === "CA_A147")!;
    expect([r.nDriver, r.pacchiConsegnati, r.kmPagati, r.pacchiResi]).toEqual([2, 174, 96, 5]);
  });

  it("legge «9 ora» e porta i check-in nella rotta", () => {
    const r = f.rotte.find((x) => x.data === "2026-12-15" && x.percorso === "CA_A240")!;
    expect(r.durataMin).toBe(540);
    expect(r.checkIn).toBe("2026-12-15T06:24:06.246Z");
    expect(r.checkOut).toBe("2026-12-15T19:31:22.701Z");
  });

  it("nessun nome o ID di driver nelle rotte", () => {
    expect(JSON.stringify(f.rotte)).not.toMatch(/DRIVER_/);
  });

  it("nessun avviso sul file buono", () => { expect(f.avvisi).toEqual([]); });
});

describe("Harmony: casi del file", () => {
  it("BOM, virgole tra virgolette, righe vuote, a capo Windows", () => {
    const t = `﻿${TESTA}\r\n"2026-12-01","Bologna (DER1)","PROF","Rossi, Mario","R1","Standard Parcel","7 h 48 min",,,"80","88",chilometri,"1.234",0,0,no\r\n\r\n`;
    const r = righeServiceDetails(t);
    expect(r).toHaveLength(1);
    expect([r[0].driver, r[0].kmPagati, r[0].consegnati, r[0].stazione]).toEqual(["Rossi, Mario", 88, 1234, "DER1"]);
    expect(leggiCsv('a,"b ""c""",d\n')).toEqual([["a", 'b "c"', "d"]]);
  });

  it("numeri: vuoto e N/D sono null, virgola decimale", () => {
    expect([numero(""), numero("N/D"), numero("12,5"), numero("1.234"), numero("88")]).toEqual([null, null, 12.5, 1234, 88]);
  });

  it("durate", () => {
    expect([durataMinuti("7 h 48 min"), durataMinuti("9 ora"), durataMinuti("3 h 54 min"), durataMinuti("45 min"), durataMinuti("PT7H48M"), durataMinuti("N/D"), durataMinuti("")]).toEqual([468, 540, 234, 45, 468, null, null]);
  });

  it("rotta sia «sì» sia «no»: valgono solo le «no», non provvisoria", () => {
    const t = [TESTA, riga({ percorso: "SWAIN1", tipo: "MFN Pickup - Large Full Van", driver: "X", km: "106", pacchi: "1", escluso: "sì" }), riga({ percorso: "SWAIN1", tipo: "MFN Pickup - Large Full Van", driver: "", km: "102" })].join("\n");
    const [r] = rotteHarmony(righeServiceDetails(t));
    expect([r.kmPagati, r.provvisoria, r.swa, r.nDriver]).toEqual([102, false, true, 0]);
  });

  it("SWA solo «sì»: pagata e provvisoria", () => {
    const t = [TESTA, riga({ percorso: "SWAIN3", tipo: "MFN Pickup - Large Full Van", km: "71", pacchi: "1", escluso: "sì" })].join("\n");
    const f = leggiFileHarmony(t);
    expect([f.giorni[0].rotte, f.giorni[0].km, f.giorni[0].provvisorie]).toEqual([1, 71, 1]);
    expect(f.giorni[0].swaMancanti).toEqual(["SWAIN1", "SWAIN2"]);
  });

  it("escluso di un tipo nuovo: si conta come pagato (provvisorio) e si segnala", () => {
    const t = [TESTA, riga({ percorso: "R9", tipo: "Standard Parcel", km: "90", escluso: "sì" }), riga({ percorso: "R1", km: "50" })].join("\n");
    const f = leggiFileHarmony(t);
    expect([f.giorni[0].rotte, f.giorni[0].km, f.giorni[0].daVerificare, f.giorni[0].provvisorie]).toEqual([2, 140, 1, 1]);
    expect(f.avvisi[0]).toMatch(/R9.*non è una SWA/);
  });

  it("riga senza km: zero, non errore; riga Training Day senza driver conta come rotta (decisione del titolare)", () => {
    const t = [TESTA, riga({ percorso: "TD", tipo: "Training Day", driver: "" })].join("\n");
    const f = leggiFileHarmony(t);
    expect([f.giorni[0].rotte, f.giorni[0].km]).toEqual([1, 0]);
  });

  it("controllo con il Weekly Report: segnala km che non tornano", () => {
    const wr = "Data,Stazione,Codice breve del fornitore,Tipo di servizio,Durata pianificata,Distanza totale pianificata,Indennità Distanza Totale,Unità di distanza pianificata\n2026-12-01,Bologna (DER1),PROF,Standard Parcel,7 h 48 min,40,N/D,chilometri\n2026-12-01,Bologna (DER1),PROF,Standard Parcel,9 ora,40,60,chilometri";
    expect(kmWeeklyReport(wr).get("DER1|2026-12-01")).toBe(60);
    const t = [TESTA, riga({ percorso: "R1", km: "50" })].join("\n");
    expect(leggiFileHarmony(t, wr).avvisi[0]).toMatch(/non tornano/);
    expect(leggiFileHarmony(t, wr.replace(",60,", ",50,")).avvisi).toEqual([]);
  });

  it("colonne mancanti: errore chiaro", () => {
    expect(() => righeServiceDetails("Data,Stazione\n2026-12-01,DER1")).toThrow(/mancano le colonne/);
  });

  it("reimportazione: si sostituisce solo con un file estratto dopo (o lo stesso)", () => {
    expect(sostituisce("2026-12-16T12:44:32.000Z", null)).toBe(true);
    expect(sostituisce("2026-12-16T12:44:32.000Z", "2026-12-16T12:44:32.000Z")).toBe(true);
    expect(sostituisce("2026-12-17T08:00:00.000Z", "2026-12-16T12:44:32.000Z")).toBe(true);
    expect(sostituisce("2026-12-15T08:00:00.000Z", "2026-12-16T12:44:32.000Z")).toBe(false);
  });

  it("settimana Amazon da domenica; station dal nome", () => {
    expect([domenicaDi("2026-12-13"), domenicaDi("2026-12-16"), domenicaDi("2026-12-19")]).toEqual(["2026-12-13", "2026-12-13", "2026-12-13"]);
    expect([stazioneDa("Bologna (DER1)"), stazioneDa("Castegnago (DLO5)")]).toEqual(["DER1", "DLO5"]);
  });

  it("più giorni e station si tengono separati", () => {
    const t = [TESTA, riga({ data: "2026-12-01", km: "10" }), riga({ data: "2026-12-02", km: "20" })].join("\n");
    expect(giorniHarmony(rotteHarmony(righeServiceDetails(t))).map((g) => [g.data, g.km])).toEqual([["2026-12-01", 10], ["2026-12-02", 20]]);
  });
});

describe("Harmony: ogni rescue vale una rotta (titolare 28/12/2026)", () => {
  const R = (x: Parameters<typeof riga>[0] = {}) => riga({ driver: "", percorso: "Elf", tipo: "Rescue", km: "100", ...x });
  const RIEP = "Data,Stazione,Codice breve del fornitore,Tipo di servizio,Durata pianificata,Distanza totale pianificata,Indennità Distanza Totale,Unità di distanza pianificata,Annullamento AMZL in ritardo,Annullamento tardivo del provider,Copertura bonus,accettato,completato";
  const riep = (km: number, n: number) => [RIEP, `2026-12-01,Bologna (DER1),PROF,Rescue,7 h 48 min,,${km},chilometri,,,,${n},${n}`].join("\n");
  const due = [riga({ driver: "DRIVER_A", km: "80", pacchi: "10" }), riga({ driver: "DRIVER_B", pacchi: "5" })];

  it("cinque righe con lo stesso percorso sono cinque rotte, con nomi diversi e gli stessi km", () => {
    const f = leggiFileHarmony([TESTA, ...due, R(), R(), R(), R(), R()].join("\n"));
    expect(f.rotte.filter((r) => r.tipoServizio === "Rescue").map((r) => [r.percorso, r.kmPagati])).toEqual([["Elf", 100], ["Elf #2", 100], ["Elf #3", 100], ["Elf #4", 100], ["Elf #5", 100]]);
    expect([f.giorni[0].rotte, f.giorni[0].km]).toEqual([6, 580]); // la rotta con due driver resta una
    expect(new Set(f.rotte.map((r) => `${r.stazione}|${r.data}|${r.percorso}`)).size).toBe(f.rotte.length);
  });

  it("anche senza chilometri: due righe vuote sono due rescue", () => {
    expect(leggiFileHarmony([TESTA, R({ km: "" }), R({ km: "" })].join("\n")).giorni[0].rotte).toBe(2);
  });

  it("una rescue ancora esclusa e la stessa confermata non si contano due volte", () => {
    const f = leggiFileHarmony([TESTA, R({ escluso: "sì" }), R()].join("\n"));
    expect([f.giorni[0].rotte, f.giorni[0].provvisorie]).toEqual([1, 0]);
  });

  it("se Amazon ne mette più d'una su una riga sola vale il numero del riepilogo, e i km non cambiano", () => {
    const f = leggiFileHarmony([TESTA, R({ km: "500" })].join("\n"), riep(500, 5));
    expect([f.giorni[0].rotte, f.giorni[0].km, f.avvisi]).toEqual([5, 500, []]);
    expect(leggiFileHarmony([TESTA, R({ km: "250" })].join("\n"), riep(250, 3)).rotte.map((r) => r.kmPagati)).toEqual([84, 83, 83]);
  });

  it("se il conto e il riepilogo non tornano lo dice", () => {
    expect(leggiFileHarmony([TESTA, R(), R()].join("\n"), riep(200, 3)).avvisi.join()).toContain("le rescue contate dal sito sono 2, il riepilogo di Amazon ne scrive 3");
  });
});
