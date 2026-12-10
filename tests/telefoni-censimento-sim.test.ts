import { describe, expect, it } from "vitest";
import { fasiPossibili, giorniAllaCessazione, giroCensimento, leggiFileCensimento, recordDaRisposte, schedeFile, usoDa, valutaCensimento, type SimDelSito } from "@/domain/telefoni/censimentoSim";

// numeri e nomi inventati
const sim: SimDelSito[] = [
  { numero: "3400000001", iccid: "8939000000000000001", station: "DER1", assegnatario: "Prova Uno", inWind: true },
  { numero: "3400000002", iccid: null, station: "GLS", assegnatario: null, inWind: true },
  { numero: "3400000003", iccid: null, station: "DER1", assegnatario: null, inWind: true },
  { numero: "3400000004", iccid: null, station: null, assegnatario: null, inWind: false },
];
const H = ["Numero", "ICCID", "Uso", "Assegnato a", "Ruolo", "Note", "Compilato da"];

describe("censimento SIM: file", () => {
  it("una scheda per station, più quella senza station", () => {
    const s = schedeFile(sim);
    expect(s.find((x) => x.scheda === "DER1")!.righe.map((r) => r.numero)).toEqual(["3400000001", "3400000003"]);
    expect(s.find((x) => x.scheda === "Senza station")!.righe.map((r) => r.numero)).toEqual(["3400000004"]);
  });

  it("riconosce gli usi scritti in modi diversi", () => {
    expect(["Assegnato", "assegnata", "ROTAZIONE", "Ufficio", "Ferma (telefono rotto o nel cassetto)", "nel cassetto", "non trovata", "Non è nostra", "non la conosco", "boh", ""].map(usoDa))
      .toEqual(["ASSEGNATO", "ASSEGNATO", "ROTAZIONE", "UFFICIO", "FERMA", "FERMA", "NON_TROVATA", "NON_NOSTRA", "NON_NOSTRA", null, null]);
  });

  it("legge le schede e i numeri in più; segnala quello che non capisce", () => {
    const { risposte, problemi } = leggiFileCensimento([
      { nome: "Istruzioni", righe: [["leggi"]] },
      { nome: "DER1", righe: [["Censimento"], H, ["340 000 0001", "x", "Assegnato", "Prova Uno", "Driver", null, "Disp. PRV"], ["3400000003", null, "", null, null, null, null]] },
      { nome: "GLS", righe: [H, ["3400000002", null, "Non è nostra", null, null, null, "Disp. GLS"], ["12345", null, "Ufficio", null, null, null, null]] },
      { nome: "Numeri in più", righe: [["Numero", "Station", "Uso", "Assegnato a", "Ruolo", "Note", "Compilato da"], ["+39 3400000002", "der1", "Rotazione", null, "Driver", null, "Disp. PRV"], ["3400000009", "", "Boh", null, null, null, null]] },
    ]);
    expect(risposte.map((r) => [r.scheda, r.numero, r.station, r.uso])).toEqual([
      ["DER1", "3400000001", "DER1", "ASSEGNATO"], ["DER1", "3400000003", "DER1", null], ["GLS", "3400000002", "GLS", "NON_NOSTRA"],
      ["Numeri in più", "3400000002", "DER1", "ROTAZIONE"], ["Numeri in più", "3400000009", "", null],
    ]);
    expect(problemi).toHaveLength(3);
  });
});

describe("censimento SIM: regola di sicurezza", () => {
  const risposte = leggiFileCensimento([
    { nome: "DER1", righe: [H, ["3400000001", null, "Assegnato", "Prova Uno", "Driver", null, null], ["3400000003", null, "Non trovata", null, null, null, null]] },
    { nome: "GLS", righe: [H, ["3400000002", null, "Non è nostra", null, null, null, null]] },
    { nome: "Numeri in più", righe: [["Numero", "Station", "Uso"], ["3400000002", "DER1", "Rotazione"], ["3400000099", "DLO2", "Assegnato"]] },
  ]).risposte;
  const rec = recordDaRisposte(risposte).map((r) => ({ ...r, fase: null, faseIl: null, faseNota: null }));

  it("un numero che GLS non conosce e DER1 ha in mano passa a DER1, non alla chiusura", () => {
    const v = valutaCensimento(sim, rec);
    const n2 = v.numeri.find((n) => n.numero === "3400000002")!;
    expect([n2.stato, n2.nuovaStation, n2.spostata, n2.candidata]).toEqual(["RIVENDICATA", "DER1", true, false]);
    expect(v.candidate.map((n) => n.numero)).toEqual(["3400000003"]);
    expect(v.fuoriElenco.map((r) => r.numero)).toEqual(["3400000099"]);
    expect(v.tutteComplete).toBe(false); // il numero senza station non è compilato
  });

  it("conflitto se due station rivendicano lo stesso numero", () => {
    const r = recordDaRisposte(leggiFileCensimento([
      { nome: "DER1", righe: [H, ["3400000001", null, "Assegnato", "Prova Uno"]] },
      { nome: "Numeri in più", righe: [["Numero", "Station", "Uso"], ["3400000001", "DLO2", "Ufficio"]] },
    ]).risposte);
    expect(r[0]).toMatchObject({ station: "DER1", altre: "DLO2" });
  });

  it("le fasi vanno in ordine; sospendere e cessare solo il titolare, con tutte le schede compilate e dopo 30 giorni", () => {
    const c = { tutteComplete: false, oggi: "2027-01-20", titolare: true };
    expect(fasiPossibili({ candidata: true, fase: null, faseIl: null }, c)).toEqual(["ELENCO_A_TUTTI"]);
    expect(fasiPossibili({ candidata: true, fase: "ELENCO_A_TUTTI", faseIl: null }, c)).toEqual(["RISPONDE", "NON_RISPONDE"]);
    expect(fasiPossibili({ candidata: true, fase: "NON_RISPONDE", faseIl: null }, c)).toEqual(["RISPONDE"]);
    expect(fasiPossibili({ candidata: true, fase: "NON_RISPONDE", faseIl: null }, { ...c, tutteComplete: true })).toEqual(["RISPONDE", "SOSPESA"]);
    expect(fasiPossibili({ candidata: true, fase: "NON_RISPONDE", faseIl: null }, { ...c, tutteComplete: true, titolare: false })).toEqual(["RISPONDE"]);
    expect(fasiPossibili({ candidata: true, fase: "SOSPESA", faseIl: "2027-01-01" }, c)).toEqual(["RIATTIVATA"]);
    expect(fasiPossibili({ candidata: true, fase: "SOSPESA", faseIl: "2026-12-20" }, c)).toEqual(["RIATTIVATA", "CESSATA"]);
    expect(fasiPossibili({ candidata: false, fase: null, faseIl: null }, c)).toEqual([]);
    expect(giorniAllaCessazione("2027-01-01", "2027-01-20")).toBe(11);
    // SIM ferma (telefono rotto): la station ce l'ha, decide il titolare
    expect(fasiPossibili({ candidata: false, ferma: true, fase: null, faseIl: null }, c)).toEqual(["SOSPESA"]);
    expect(fasiPossibili({ candidata: false, ferma: true, fase: null, faseIl: null }, { ...c, titolare: false })).toEqual([]);
  });
});

describe("censimento SIM: ogni 6 mesi", () => {
  it("giri dal 14 dicembre e dal 14 giugno, scadenza il 15 del mese dopo", () => {
    expect(giroCensimento("2026-12-10")).toEqual({ inizio: "2026-12-14", scadenza: "2027-01-15", soglia: null, prossimo: "2027-06-14" });
    expect(giroCensimento("2027-01-10")).toMatchObject({ inizio: "2026-12-14", scadenza: "2027-01-15" });
    expect(giroCensimento("2027-06-14")).toEqual({ inizio: "2027-06-14", scadenza: "2027-07-15", soglia: "2027-05-31", prossimo: "2027-12-14" });
    expect(giroCensimento("2028-03-01")).toMatchObject({ inizio: "2027-12-14", scadenza: "2028-01-15", prossimo: "2028-06-14" });
  });
});
