import { describe, expect, it } from "vitest";
import { adeguaTariffe, cessato, costoPiuComune, data, dataDalNome, inScadenzaNelMese, leggiQueryStd, numero, riepilogoStd, tariffeMedie } from "@/domain/personale/std";

// intestazione come nel file dell'agenzia (estratto), dati inventati
const H = ["Codice Filiale", "Matricola", "Contratto", "CodiceFiscale", "Cognome", "Nome", "MansioneSpecifica", "Livello", "Tipo Contratto", "Percentuale", "Indirizzo", "CDC", "PROGETTO", "Progetto OF", "STATION/PLANT/PV", "Data Inizio Contratto", "Data prima Fine Contratto", "Data Fine Proroga 1", "DataReale Fine", "Numero Contratti Lavoratore presso il cliente", "Motivo Cessazione", "Costo", "Tariffa", "TipoContratto", "EmailLavoratore", "Cellulare", "NumProroga", "Orario Settimanale"];
const riga = (x: Record<string, unknown>) => H.map((h) => x[h] ?? "");
const base = { Matricola: "1000001", Contratto: "C1", CodiceFiscale: "XXXXXX00X00X000X", Cognome: "Rossi", Nome: "Mario", MansioneSpecifica: "Autista", Livello: "G1.-", "Tipo Contratto": "PT", Percentuale: "61,54", CDC: "5569", PROGETTO: "AMAZON ITALIA TRANSPORT SRL", "Progetto OF": "AMZ - Gestione Delivery station", "STATION/PLANT/PV": "DER2", "Data Inizio Contratto": "01/10/2026", "Data prima Fine Contratto": "31/10/2026", "Data Fine Proroga 1": "30/11/2026", "DataReale Fine": "31/12/2026", Costo: "20,86", Tariffa: "22,53", TipoContratto: "Assunto STD", EmailLavoratore: "x@y.z", Cellulare: "3330000000", NumProroga: "2", "Orario Settimanale": "24" };

describe("query STD dell'agenzia", () => {
  it("numeri e date all'italiana, data dal nome del file", () => {
    expect(numero("22,53")).toBe(22.53); expect(numero("1.234,5")).toBe(1234.5); expect(numero("")).toBeNull();
    expect(data("30/11/26")).toBe("2026-11-30"); expect(data(new Date("2026-11-30T00:00:00Z"))).toBe("2026-11-30");
    expect(dataDalNome("1126_Query STD-SL al 30.11.26.xlsx")).toBe("2026-11-30");
  });
  it("tiene Amazon 5569 e solo il delivery GLS di Bologna, scarta il resto e non legge dati personali", () => {
    const l = leggiQueryStd([H.map(String), riga(base),
      riga({ ...base, Contratto: "C2", CDC: "5565", PROGETTO: "GENERAL LOGISTICS SYSTEMS ENTERPRISE SRL", "Progetto OF": "GLS - Servizi di distribuzione Bologna", "STATION/PLANT/PV": "" }),
      riga({ ...base, Contratto: "C3", CDC: "5565", "Progetto OF": "GLS - Servizi di handling e distribuzione Sordio" }),
      riga({ ...base, Contratto: "C4", CDC: "5542", "Progetto OF": "L'Oreal - Servizi di logistica" }),
      riga({ ...base, Contratto: "C5", "STATION/PLANT/PV": "DVN1/DER1/DLZ2" })]);
    expect(l.mancano).toEqual([]);
    expect(l.righe.map((r) => [r.contratto, r.cliente, r.station])).toEqual([["C1", "AMAZON", "DER2"], ["C2", "GLS", "GLS"], ["C5", "AMAZON", "PIU_STATION"]]);
    expect(l.scartate).toBe(2);
    const r = l.righe[0];
    expect(r).toMatchObject({ pctPt: 61.54, tariffa: 22.53, costoOrario: 20.86, dataInizio: "2026-10-01", fineProroga: "2026-11-30", dataRealeFine: "2026-12-31", numProroghe: 2, oreSettimana: 24 });
    expect(JSON.stringify(l.righe)).not.toMatch(/XXXXXX|x@y\.z|3330000000/);
  });
  it("senza le colonne giuste dice cosa manca", () => {
    expect(leggiQueryStd([["Matricola", "CDC", "Cognome"], ["1", "5569", "Rossi"]]).mancano).toContain("contratto");
  });
  it("cessati, scadenze del mese e tariffe medie pesate sulle ore", () => {
    const cs = [
      { motivoCessazione: null, dataRealeFine: "2026-12-31" }, { motivoCessazione: "D1 Dimissioni", dataRealeFine: "2026-11-20" },
      { motivoCessazione: null, dataRealeFine: "2026-11-25" }, { motivoCessazione: null, dataRealeFine: "2027-01-31" },
    ];
    expect(cs.map((c) => cessato(c, "2026-11-30"))).toEqual([false, true, true, false]);
    expect(inScadenzaNelMese(cs, "2026-12-03")).toHaveLength(1);
    const l = leggiQueryStd([H.map(String), riga(base), riga({ ...base, Contratto: "C9", Tariffa: "24,53", "Orario Settimanale": "8" })]).righe;
    expect(tariffeMedie(l, "2026-11-30")[0]).toEqual({ cliente: "AMAZON", contratti: 2, tariffa: 23.03, costo: 20.86 });
  });
  it("riepilogo per station", () => {
    const l = leggiQueryStd([H.map(String), riga(base), riga({ ...base, Contratto: "C2", "Motivo Cessazione": "D1 Dimissioni", "DataReale Fine": "2026-11-10" }),
      riga({ ...base, Contratto: "C3", "DataReale Fine": "2027-02-28", NumProroga: "", "Tipo Contratto": "FT", TipoContratto: "Assegnazione a Tempo Indeterminato" }),
      riga({ ...base, Contratto: "C4", CDC: "5565", "Progetto OF": "GLS - Servizi di distribuzione Bologna", "STATION/PLANT/PV": "" })]).righe;
    expect(riepilogoStd(l, "2026-11-30", "2026-12-03")).toEqual([
      { station: "DER2", attivi: 2, tempoPieno: 1, indeterminato: 1, prorogati: 1, cessati: 1, scadono: 1 },
      { station: "GLS", attivi: 1, tempoPieno: 0, indeterminato: 0, prorogati: 1, cessati: 0, scadono: 1 },
    ]);
  });
  it("adegua le tariffe ADIT solo se il prezzo dell'ora del file cambia oltre l'1%", () => {
    const l = leggiQueryStd([H.map(String), riga(base), riga({ ...base, Contratto: "C2" }), riga({ ...base, Contratto: "C3", Costo: "21,92", "Orario Settimanale": "40" }),
      riga({ ...base, Contratto: "C4", Costo: "25", "Motivo Cessazione": "D1 Dimissioni" })]).righe;
    expect(costoPiuComune(l, "2026-11-30")).toBe(20.86); // 48 ore a 20,86 contro 40 a 21,92; il cessato non conta
    const t = { STANDARD: 20.86, MAGG50: 28.56, SUPP18: 18.25, STR30: 20.11, STR65: 25.52, SUPP65: 25.52, FESTIVITA: 15.4, FERIE_PERM_GOD: 4.63, CARENZA_PCT: 0.007, CTRB_H: 0.117 };
    expect(adeguaTariffe(t, 20.9)).toEqual({ tariffe: t, fattore: null });
    expect(adeguaTariffe(t, null).fattore).toBeNull();
    const a = adeguaTariffe(t, 21.69);
    expect(a.fattore).toBeCloseTo(1.0398, 3);
    expect(a.tariffe).toMatchObject({ STANDARD: 21.69, MAGG50: 29.696, CARENZA_PCT: 0.007, CTRB_H: 0.117 });
  });
});
