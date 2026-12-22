import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { assentiIl, confrontoTracking, copertura, dataCella, estremiMese, freschezza, isRegistroMalattie, leggiRegistro, meseCoperto, nonAncoraInBusta, prognosi, stationDiAppalto, type Certificato } from "@/domain/personale/certificati";

// dati inventati: nomi, codici fiscali, numeri di certificato e clienti non esistono
const TESTA = ["LAVORATORE", "MATR", "APPALTO", "Num. Cert.", "Codice Fiscale", "Inizio Malattia/Inizio Ricovero", "Fine Malattia/Data Dimissione", "Data Rilascio", "Prognosi clinica fino al", "Iniz./Cont./Ricad./Ricovero"];
const riga = (nome: string, appalto: string, num: string, cf: string, inizio: unknown, fine: unknown, ril: unknown, tipo: string) => [nome, "S000001", appalto, num, cf, inizio, fine, ril, null, tipo];
const cert = (cf: string, inizio: string, fine: string | null, tipo: Certificato["tipo"] = "INIZIO", station = "DER1", rilascio = inizio): Certificato => ({ numero: `${cf}-${inizio}`, cf, nome: `PROVA ${cf}`, matricola: "", station, inizio, fine, rilascio, prognosiClinica: null, tipo });

describe("registro dei certificati di malattia", () => {
  it("riconosce le nostre station dall'appalto e scarta tutti gli altri clienti", () => {
    expect(stationDiAppalto("ORIGGIO AMAZON SIC DLO2")).toBe("DLO2");
    expect(stationDiAppalto("VALSAMOGGIA AMAZON CRESPELLANO SIC DER1")).toBe("DER1");
    expect(stationDiAppalto("SANTARC-AMAZON DI ROMAGNA SIC DER2")).toBe("DER2");
    expect(stationDiAppalto("CASTEL MAGGIORE_GENERAL LOGISTICS SYSTEMS ENTERPRISE S.R.L.")).toBe("GLS");
    // un'altra sede dello stesso cliente, una station che non è nostra, un cliente qualsiasi
    expect(stationDiAppalto("ALTRACITTA_GENERAL LOGISTICS SYSTEMS ENTERPRISE S.R.L.")).toBeNull();
    expect(stationDiAppalto("CITTA AMAZON SIC DXX9")).toBeNull();
    expect(stationDiAppalto("CITTA_CLIENTE INVENTATO SPA")).toBeNull();
  });

  it("legge le date in tutte le forme del file", () => {
    expect(dataCella(new Date(Date.UTC(2030, 9, 28)))).toBe("2030-10-28");
    expect(dataCella("2030-10-28T00:00:00.000Z")).toBe("2030-10-28");
    expect(dataCella("28/10/2030")).toBe("2030-10-28");
    expect(dataCella(47784)).toBe("2030-10-28");
    expect(dataCella("")).toBeNull(); expect(dataCella(null)).toBeNull();
  });

  it("legge il foglio: tiene solo le righe nostre, conta le altre, un certificato scritto due volte vale una volta", () => {
    const rows = [TESTA,
      riga("PROVA UNO", "CITTA AMAZON SIC DER1", "900001", "prvuno80a01h501x", new Date(Date.UTC(2030, 9, 5)), new Date(Date.UTC(2030, 9, 7)), "05/10/2030", "Inizio"),
      riga("PROVA UNO", "CITTA AMAZON SIC DER1", "900002", "PRVUNO80A01H501X", "2030-10-08", "2030-10-10", "2030-10-08", "Cont."),
      riga("PROVA DUE", "CASTEL MAGGIORE_GENERAL LOGISTICS SYSTEMS", "900003", "PRVDUE80A01H501X", "2030-10-06", "", "2030-10-06", ""),
      riga("PROVA DUE", "CASTEL MAGGIORE_GENERAL LOGISTICS SYSTEMS", "900003", "PRVDUE80A01H501X", "2030-10-06", "", "2030-10-06", ""),
      riga("ALTRO TIZIO", "CITTA_CLIENTE INVENTATO SPA", "900004", "LTRTZO80A01H501X", "2030-10-06", "2030-10-07", "2030-10-06", "Inizio"),
      riga("PROVA TRE", "CITTA AMAZON SIC DLO2", "", "PRVTRE80A01H501X", "2030-10-06", "2030-10-07", "2030-10-06", "Ricad."),
      [null, null, null, null, null, null, null, null, null, null],
    ];
    expect(isRegistroMalattie(rows)).toBe(true);
    expect(isRegistroMalattie([["CDC", "Matricola", "Cognome"]])).toBe(false);
    const r = leggiRegistro(rows)!;
    expect(r.nostri.map((c) => [c.numero, c.cf, c.station, c.inizio, c.fine, c.rilascio, c.tipo])).toEqual([
      ["900001", "PRVUNO80A01H501X", "DER1", "2030-10-05", "2030-10-07", "2030-10-05", "INIZIO"],
      ["900002", "PRVUNO80A01H501X", "DER1", "2030-10-08", "2030-10-10", "2030-10-08", "CONT"],
      ["900003", "PRVDUE80A01H501X", "GLS", "2030-10-06", null, "2030-10-06", ""],
    ]);
    expect(r).toMatchObject({ altri: 1, scartate: 1, rilascioDa: "2030-10-05", rilascioA: "2030-10-08" });
    expect(leggiRegistro([["una", "tabella"], ["qualsiasi", 1]])).toBeNull();
    // le righe degli altri clienti non escono mai dalla lettura
    expect(JSON.stringify(r.nostri)).not.toContain("INVENTATO");
  });

  it("dice chi è in malattia in un giorno, da quando (certificati attaccati) e fino a quando", () => {
    const cs = [cert("A", "2030-10-01", "2030-10-03"), cert("A", "2030-10-04", "2030-10-08", "CONT"), cert("B", "2030-10-01", "2030-10-02"), cert("C", "2030-10-06", null, "", "GLS"), cert("D", "2030-08-01", null)];
    expect(assentiIl(cs, "2030-10-06").map((a) => [a.cf, a.station, a.dal, a.fino, a.tipo])).toEqual([["A", "DER1", "2030-10-01", "2030-10-08", "CONT"], ["C", "GLS", "2030-10-06", null, ""]]);
    // nella stessa station prima chi rientra prima
    expect(assentiIl(cs, "2030-10-02").map((a) => a.cf)).toEqual(["B", "A"]);
    expect(assentiIl(cs, "2030-10-09")).toHaveLength(1);
    expect(prognosi(cs[0])).toBe(3); expect(prognosi(cs[3])).toBeNull();
  });

  it("copertura del registro: unisce i file, trova i buchi, dice se è fresco e se copre un mese", () => {
    const c = copertura([{ da: "2030-10-30", a: "2030-12-02" }, { da: "2030-09-30", a: "2030-10-28" }, { da: "2030-11-30", a: "2030-12-18" }]);
    expect(c).toEqual({ tratti: [{ da: "2030-09-30", a: "2030-10-28" }, { da: "2030-10-30", a: "2030-12-18" }], buchi: [{ da: "2030-10-29", a: "2030-10-29" }], dal: "2030-09-30", finoAl: "2030-12-18" });
    expect(meseCoperto(c.tratti, "2030-11")).toBe(true);
    expect(meseCoperto(c.tratti, "2030-10")).toBe(false);   // manca il 29, e il mese finisce il 31
    expect(meseCoperto(c.tratti, "2030-12")).toBe(false);
    expect(estremiMese("2030-02")).toEqual({ primo: "2030-02-01", ultimo: "2030-02-28" });
    expect(estremiMese("2030-12")).toEqual({ primo: "2030-12-01", ultimo: "2030-12-31" });
    expect(freschezza("2030-12-18", "2030-12-19")).toEqual({ giorni: 1, fresco: true });
    expect(freschezza("2030-12-11", "2030-12-19")).toEqual({ giorni: 8, fresco: true });
    expect(freschezza("2030-12-10", "2030-12-19")).toEqual({ giorni: 9, fresco: false });
    expect(freschezza(null, "2030-12-19")).toEqual({ giorni: null, fresco: false });
    expect(copertura([])).toEqual({ tratti: [], buchi: [], dal: null, finoAl: null });
  });

  it("tracking contro certificati: malattia senza certificato e certificato senza ore", () => {
    const tr = [
      { cf: "A", nome: "PROVA A", station: "DER1", oreMalattia: 16 },   // certificato a cavallo del mese: 2 giorni dentro novembre
      { cf: "B", nome: "PROVA B", station: "DER1", oreMalattia: 8 },    // nessun certificato
      { cf: "C", nome: "PROVA C", station: "DLO2", oreMalattia: 0 },    // certificato, zero ore
      { cf: "D", nome: "PROVA D", station: "DLO2", oreMalattia: 0 },    // niente di niente
      { cf: "", nome: "SENZA CF", station: "DLO2", oreMalattia: 8 },    // senza codice fiscale non si abbina
    ];
    const cs = [cert("A", "2030-10-30", "2030-11-02"), cert("C", "2030-11-10", "2030-11-12"), cert("C", "2030-11-13", "2030-11-14", "CONT"), cert("Z", "2030-11-05", "2030-11-06")];
    const r = confrontoTracking(tr, cs, "2030-11");
    expect(r).toMatchObject({ persone: 4, conMalattia: 2, conCertificato: 2 });
    expect(r.senzaCertificato.map((x) => [x.cf, x.oreMalattia])).toEqual([["B", 8]]);
    expect(r.senzaOre.map((x) => [x.cf, x.giorniCertificati, x.certificati])).toEqual([["C", 5, 2]]);
  });

  it("malattie non ancora in busta: solo i certificati di inizio dopo l'ultimo mese delle buste", () => {
    const cs = [cert("A", "2030-10-20", "2030-10-21"), cert("A", "2030-11-03", "2030-11-04"), cert("A", "2030-11-05", "2030-11-20", "CONT"), cert("B", "2030-12-01", "2030-12-10"), cert("C", "2030-11-07", "2030-11-07", "INIZIO", "GLS")];
    const r = nonAncoraInBusta(cs, "2030-10");
    expect(r.certificati).toHaveLength(3);
    expect(r.station).toEqual([{ station: "DER1", certificati: 2, brevi: 1, persone: 2 }, { station: "GLS", certificati: 1, brevi: 1, persone: 1 }]);
    expect(nonAncoraInBusta(cs, null).certificati).toHaveLength(4);
  });

  it("le pagine con i certificati le apre solo il titolare, e il caricamento aspetta la conferma", () => {
    expect(readFileSync("src/app/(app)/personale-assenze/certificati/page.tsx", "utf8")).toContain("await requireSuperAdmin()");
    const azioni = readFileSync("src/app/(app)/personale-assenze/certificati/actions.ts", "utf8");
    expect(azioni.match(/await requireSuperAdmin\(\)/g)?.length).toBe(2);
    expect(readFileSync("src/app/(app)/personale-fabbisogno/page.tsx", "utf8")).toContain("await requireSuperAdmin()");
    const carica = readFileSync("src/app/(app)/personale-assenze/certificati/CaricaRegistro.tsx", "utf8");
    expect(carica).toContain("useDaConfermare"); expect(carica).toContain("condividi={false}"); expect(carica).toContain("archivio={false}");
    // nel codice non c'è il nome di nessun altro cliente dell'azienda: i nostri si riconoscono da «AMAZON … SIC» e da Castel Maggiore
    expect(readFileSync("src/domain/personale/certificati.ts", "utf8")).not.toMatch(/OREAL|METRO|UNICOMM|ACCENTURE|BOCCHIOTTI/i);
  });
});
