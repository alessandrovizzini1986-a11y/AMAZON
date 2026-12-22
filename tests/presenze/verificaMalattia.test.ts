import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { controlloGiorni, type GiorniStation } from "@/domain/personale/malattiaTracking";
import type { Certificato } from "@/domain/personale/certificati";
import { blocchiDiGiorni, eTipoMalattia, fraseMalattia, personeFidate, richiesteMalattia, salvateDaToccare, TIPI_MALATTIA, tipoDiChiave } from "@/domain/presenze/verificaMalattia";
import { ETICHETTA_TIPO, fondiRichieste, gruppoDi, GRUPPI_TIPO, ORDINE_TIPO } from "@/domain/presenze/verifica";
import { trovateDiOperations } from "@/domain/presenze/operations";

// Titolare 22/12/2026: le righe di malattia (tracking contro certificati) nella Verifica di operations e ufficio. Dati inventati.
const leggi = (p: string) => fs.readFileSync(p, "utf8");
const MESE = "2026-12";
const giorni = (m: Record<number, string>) => Array.from({ length: 31 }, (_, i) => m[i + 1] ?? ".").join("");
const CF = { rossi: "RSSMRA80A01H501U", bianchi: "BNCLGU85B02F205X", verdi: "VRDGNN90C03L219K" };
const stazioni: GiorniStation[] = [
  { station: "DER1", finoAl: "2026-12-20", senzaCf: 0, persone: [
    // malattia il 10 senza certificato; lavoro il 3 e il 4 dentro un certificato
    { cf: CF.rossi, nome: "ROSSI MARIO", matricola: "1", giorni: giorni({ 2: "M", 3: "L", 4: "L", 10: "M" }) },
  ] },
  { station: "DLO2", finoAl: "2026-12-20", senzaCf: 0, persone: [
    // ferie il 15 e il 16 dentro un certificato, e di nuovo il 19
    { cf: CF.bianchi, nome: "BIANCHI LUIGI", matricola: "2", giorni: giorni({ 15: "F", 16: "F", 17: "M", 19: "F" }) },
  ] },
];
const cert = (cf: string, numero: string, inizio: string, fine: string): Certificato => ({ numero, cf, nome: "", matricola: "", station: "", inizio, fine, rilascio: inizio, prognosiClinica: fine, tipo: "INIZIO" });
const certificati = [cert(CF.rossi, "111222333", "2026-12-02", "2026-12-04"), cert(CF.bianchi, "444555666", "2026-12-15", "2026-12-19")];
const registro = { dal: "2026-10-01", finoAl: "2026-12-18", buchi: [] };
const esito = controlloGiorni(MESE, stazioni, certificati, registro);

describe("righe di malattia della verifica: regole", () => {
  it("i giorni di fila stanno in un blocco solo", () => {
    expect(blocchiDiGiorni(["2026-12-03", "2026-12-01", "2026-12-02", "2026-12-07"])).toEqual([["2026-12-01", "2026-12-02", "2026-12-03"], ["2026-12-07"]]);
    expect(blocchiDiGiorni(["2026-12-31", "2027-01-01"])).toEqual([["2026-12-31", "2027-01-01"]]);
  });
  it("tre tipi: lavoro durante un certificato, ferie al posto della malattia, malattia senza certificato", () => {
    const r = richiesteMalattia(esito, { stations: ["DER1", "DLO2"], finoA: "2026-12-20" });
    const di = (tipo: string) => r.filter((x) => x.tipo === tipo);
    // il 3 non conta? no: il certificato comincia il 2 (giorno di malattia), quindi il 3 e il 4 sono lavoro dentro il certificato
    expect(di("LAV_MAL").map((x) => [x.station, x.periodo])).toEqual([["DER1", "03/12–04/12"]]);
    expect(di("ASS_MAL").map((x) => [x.station, x.periodo])).toEqual([["DLO2", "15/12–16/12"], ["DLO2", "19/12"]]);
    expect(di("MAL_CERT").map((x) => [x.station, x.periodo])).toEqual([["DER1", "10/12"]]);
    for (const x of r) { expect(x.pop).toBe("SIC"); expect(x.mese).toBe(MESE); expect(eTipoMalattia(x.tipo)).toBe(true); expect(tipoDiChiave(x.chiave)).toBe(x.tipo); expect(x.testo.length).toBeLessThan(1000); expect(x.breve.length).toBeLessThan(600); }
  });
  it("la chiave non ha numeri che cambiano: persona, tipo e primo giorno del blocco", () => {
    const r = richiesteMalattia(esito, { stations: ["DER1"], finoA: "2026-12-20" });
    expect(r.find((x) => x.tipo === "MAL_CERT")!.chiave).toBe(`2026-12|DER1|SIC|${CF.rossi}|MAL_CERT|2026-12-10`);
    expect(new Set(r.map((x) => x.chiave)).size).toBe(r.length);
  });
  it("solo le station chieste e solo fino al giorno della verifica", () => {
    expect(richiesteMalattia(esito, { stations: ["DLO2"], finoA: "2026-12-20" }).every((x) => x.station === "DLO2")).toBe(true);
    expect(richiesteMalattia(esito, { stations: [], finoA: "2026-12-20" })).toEqual([]);
    const fino15 = richiesteMalattia(esito, { stations: ["DER1", "DLO2"], finoA: "2026-12-15" });
    expect(fino15.filter((x) => x.tipo === "ASS_MAL").map((x) => x.periodo)).toEqual(["15/12"]);
  });
  it("una riga non dice niente del certificato: né numero, né date, né prognosi o tipo", () => {
    for (const x of richiesteMalattia(esito, { stations: ["DER1", "DLO2"], finoA: "2026-12-31" })) {
      const tutto = `${x.testo} ${x.breve} ${x.periodo}`;
      expect(tutto).not.toMatch(/111222333|444555666|prognosi|rilasci|continuazione|ricaduta|numero/i);
      // del certificato di BIANCHI (15–19) non esce la fine: solo i giorni scritti nel tracking
      if (x.station === "DLO2") expect(tutto).not.toContain("18/12");
    }
  });
  it("«senza certificato» nasce solo dove i certificati sono già arrivati", () => {
    const corto = controlloGiorni(MESE, stazioni, certificati, { dal: "2026-10-01", finoAl: "2026-12-09", buchi: [] });
    expect(richiesteMalattia(corto, { stations: ["DER1"], finoA: "2026-12-20" }).filter((x) => x.tipo === "MAL_CERT")).toEqual([]);
  });
  it("i tre tipi hanno nome, gruppo e posto nell'ordine", () => {
    for (const t of TIPI_MALATTIA) { expect(ETICHETTA_TIPO[t]).toBeTruthy(); expect(gruppoDi(t)).toBe("MALATTIA"); expect(ORDINE_TIPO).toContain(t); }
    // nel gruppo c'è anche la riga che nasce dal controllo con Amazon, in cima
    expect(GRUPPI_TIPO.find((g) => g.id === "MALATTIA")!.tipi).toEqual(["MAL_AMZ", ...TIPI_MALATTIA]);
    expect(ORDINE_TIPO[0]).toBe("MAL_AMZ");
    expect(eTipoMalattia("MAL_AMZ")).toBe(false);
    // ogni tipo della verifica sta in un gruppo solo
    const tutti = GRUPPI_TIPO.flatMap((g) => g.tipi as readonly string[]);
    expect(new Set(tutti).size).toBe(tutti.length);
    expect([...tutti].sort()).toEqual([...ORDINE_TIPO].sort());
  });
});

describe("righe di malattia: cosa si tocca e cosa no", () => {
  const riga = (station: string, tipo: string, stato = "DA_FARE") => ({ chiave: `${MESE}|${station}|SIC|${CF.verdi}|${tipo}|2026-12-05`, stato: stato as "DA_FARE", testo: "x" });
  it("dove il confronto non si è potuto fare, una riga di malattia salvata non sparisce da sola", () => {
    const salvate = [riga("DER1", "MAL_CERT"), riga("DLO2", "LAV_MAL"), riga("DLO2", "7GG")];
    // confronto non riuscito: nessuna riga di malattia si tocca, le altre sì
    expect(salvateDaToccare(salvate, null).map((x) => x.chiave.split("|")[4])).toEqual(["7GG"]);
    // DLO2 senza i giorni del tracking: la sua riga di malattia resta fuori, quella di DER1 si tocca
    const parziale = salvateDaToccare(salvate, { righe: 0, giudicatoFinoAl: "2026-12-17", certificatiFinoAl: "2026-12-18", senzaGiorni: ["DLO2"], conGiorni: 1 });
    expect(parziale.map((x) => `${x.chiave.split("|")[1]} ${x.chiave.split("|")[4]}`)).toEqual(["DER1 MAL_CERT", "DLO2 7GG"]);
    const f = fondiRichieste(parziale, [], ["DER1", "DLO2"], MESE);
    expect(f.aggiorna.map((a) => `${a.chiave.split("|")[1]} ${a.stato}`).sort()).toEqual(["DER1 RISOLTA", "DLO2 RISOLTA"]);
  });
  it("tracking corretto: la riga di malattia sparisce da sola, come le altre", () => {
    const salvate = richiesteMalattia(esito, { stations: ["DER1"], finoA: "2026-12-20" }).map((x) => ({ chiave: x.chiave, stato: "DA_FARE" as const, testo: x.testo, breve: x.breve }));
    const corretto = controlloGiorni(MESE, [{ ...stazioni[0], persone: [{ ...stazioni[0].persone[0], giorni: giorni({ 2: "M", 3: "M", 4: "M", 10: "F" }) }] }], certificati, registro);
    const f = fondiRichieste(salvateDaToccare(salvate, { righe: 0, giudicatoFinoAl: "2026-12-17", certificatiFinoAl: "2026-12-18", senzaGiorni: [], conGiorni: 1 }), richiesteMalattia(corretto, { stations: ["DER1"], finoA: "2026-12-20" }), ["DER1"], MESE);
    expect(f.crea).toEqual([]);
    expect(f.aggiorna.every((a) => a.stato === "RISOLTA")).toBe(true);
    expect(f.aggiorna.length).toBe(salvate.length);
  });
  it("un operations: le righe di malattia delle sue station passano, quelle delle altre no", () => {
    const r = richiesteMalattia(esito, { stations: ["DER1", "DLO2"], finoA: "2026-12-20" });
    expect(trovateDiOperations(r, ["DER1"], new Set()).every((x) => x.station === "DER1")).toBe(true);
    expect(trovateDiOperations(r, ["DER1"], new Set()).length).toBe(r.filter((x) => x.station === "DER1").length);
  });
  it("i giorni mandati da un operations: solo le persone delle sue station, e quelle messe dall'ufficio restano", () => {
    const fidati = new Set([CF.rossi]);
    const mandate = [{ cf: CF.rossi, giorni: "nuovi" }, { cf: CF.bianchi, giorni: "di un altro" }];
    const salvate = [{ cf: CF.rossi, giorni: "vecchi" }, { cf: CF.verdi, giorni: "dall'ufficio" }];
    expect(personeFidate(mandate, salvate, fidati)).toEqual([{ cf: CF.rossi, giorni: "nuovi" }, { cf: CF.verdi, giorni: "dall'ufficio" }]);
    expect(personeFidate(mandate, [], new Set())).toEqual([]);
  });
});

describe("righe di malattia: la frase sotto la verifica", () => {
  it("dice fino a che giorno sono arrivati i certificati, senza date in cui «arriveranno»", () => {
    expect(fraseMalattia({ righe: 2, giudicatoFinoAl: "2026-12-17", certificatiFinoAl: "2026-12-18", senzaGiorni: [], conGiorni: 7 }, MESE)).toBe("Certificati arrivati fino al 18/12: le malattie cominciate dopo il 17/12 non le posso ancora giudicare.");
    expect(fraseMalattia({ righe: 0, giudicatoFinoAl: "2026-12-31", certificatiFinoAl: "2027-01-04", senzaGiorni: [], conGiorni: 7 }, MESE)).toBe("Malattie confrontate con i certificati di tutto il mese.");
    expect(fraseMalattia({ righe: 0, giudicatoFinoAl: "2026-12-17", certificatiFinoAl: "2026-12-18", senzaGiorni: ["DLO4"], conGiorni: 6 }, MESE)).toContain("Per DLO4 il confronto non c'è");
    expect(fraseMalattia({ righe: 0, giudicatoFinoAl: null, certificatiFinoAl: null, senzaGiorni: ["DER1"], conGiorni: 0 }, MESE)).toContain("manca il tracking dei dipendenti");
    expect(fraseMalattia(null, MESE)).toContain("Le righe di prima restano com'erano");
  });
});

describe("righe di malattia: i blocchi sono sul server", () => {
  const azioni = leggi("src/app/(app)/presenze/actions.ts"), giorniTrk = leggi("src/app/(app)/presenze/giorniTracking.ts"), pagina = leggi("src/app/(app)/presenze/verifica/VerificaClient.tsx");
  it("le righe di malattia le calcola il sito: quelle mandate dal browser si scartano", () => {
    expect(azioni).toContain("!eTipoMalattia(t.tipo)");
    expect(azioni).toContain("richiesteMalattiaMese(mese, stations, finoA, trovate)");
    expect(azioni).toContain("salvateDaToccare(salvate, malattia)");
    expect(leggi("src/lib/presenze/verificaMalattia.ts")).toMatch(/^import "server-only";/);
  });
  it("la pagina non legge mai i certificati: riceve solo le righe", () => {
    expect(pagina).not.toMatch(/personale\/certificati|certificatoMalattia|controlloGiorni/);
    expect(pagina).toContain("await giorniInviati");
    expect(pagina).toContain('id="malattia"');
  });
  it("i giorni del tracking: l'ufficio per tutte, un operations solo per le sue station e le sue persone", () => {
    expect(giorniTrk).toContain('can(user, "presenze.station") ? accessoScrittura(user) : null');
    expect(giorniTrk).toContain("copre(accesso, r.station)");
    expect(giorniTrk).toContain("cfDelleStation(accesso.stations)");
    // il riquadro con i numeri del mese resta del solo titolare
    expect(giorniTrk).toContain("if (!user.superAdmin ||");
  });
});

// Caso scuola del titolare (22/12/2026): malattia nel tracking, nessun certificato, e quel giorno 134 pacchi consegnati su Amazon.
describe("malattia nel tracking, ma ha consegnato su Amazon", async () => {
  const { conCertificatoAmazon, TIPO_MAL_AMAZON } = await import("@/domain/presenze/verificaMalattia");
  const { richiesteDaAmazon } = await import("@/domain/presenze/verifica");
  const { statoCertificato, fraseCertificato } = await import("@/domain/personale/malattiaTracking");
  const riga = (cf: string, giorno: string, station = "DER1", pop = "SIC") => ({ chiave: `${MESE}|${station}|${pop}|${cf}|MAL_AMZ|${giorno}`, mese: MESE, station, pop, driver: "ROSSI MARIO", tipo: TIPO_MAL_AMAZON, rif: giorno, periodo: "10/12", testo: "il 10/12 nel tracking è segnata malattia (8 h), ma quel giorno su Amazon ha consegnato 134 pacchi: da verificare subito.", breve: "Malattia nel tracking, ma su Amazon ha consegnato 134 pacchi: da verificare subito" });
  it("ogni giorno di malattia ha il suo stato: senza certificato, coperto, o non ancora giudicabile", () => {
    expect(statoCertificato(esito, CF.rossi, "2026-12-10")).toBe("senza");
    expect(statoCertificato(esito, CF.rossi, "2026-12-02")).toBe("coperto");
    expect(statoCertificato(esito, CF.rossi, "2026-12-03")).toBe(null); // quel giorno nel tracking è lavoro
    expect(statoCertificato(esito, CF.verdi, "2026-12-10")).toBe(null);
    const corto = controlloGiorni(MESE, stazioni, certificati, { dal: "2026-10-01", finoAl: "2026-12-09", buchi: [] });
    expect(statoCertificato(corto, CF.rossi, "2026-12-10")).toBe("attesa");
    expect([fraseCertificato("senza"), fraseCertificato("coperto"), fraseCertificato("attesa"), fraseCertificato(null)].map((x) => x.trim().slice(0, 28))).toEqual(["Per quel giorno non risulta ", "Per quel giorno risulta anch", "I certificati di quel giorno", ""]);
  });
  it("il sito aggiunge alla riga se il certificato c'è, e «malattia senza certificato» non ripete quel giorno", () => {
    const { trovate, giaDetti } = conCertificatoAmazon(esito, [riga(CF.rossi, "2026-12-10"), riga(CF.rossi, "2026-12-02")], ["DER1"]);
    expect(trovate[0].testo).toMatch(/consegnato 134 pacchi: da verificare subito\. Per quel giorno non risulta un certificato\.$/);
    expect(trovate[0].breve).toContain("(non risulta un certificato)");
    expect(trovate[1].testo).toMatch(/Per quel giorno risulta anche un certificato di malattia\.$/);
    expect([...giaDetti]).toEqual([`${CF.rossi}|2026-12-10`]);
    // la riga «malattia senza certificato» del 10 non nasce più: c'è già quella più grave
    const r = richiesteMalattia(esito, { stations: ["DER1"], finoA: "2026-12-20", salta: giaDetti });
    expect(r.filter((x) => x.tipo === "MAL_CERT")).toEqual([]);
    expect(richiesteMalattia(esito, { stations: ["DER1"], finoA: "2026-12-20" }).filter((x) => x.tipo === "MAL_CERT").length).toBe(1);
    // niente del certificato nemmeno qui
    for (const x of trovate) expect(`${x.testo} ${x.breve}`).not.toMatch(/111222333|prognosi|rilasci/i);
  });
  it("senza i certificati, per un somministrato o per una station non sua la riga resta com'è", () => {
    const base = riga(CF.rossi, "2026-12-10");
    expect(conCertificatoAmazon(null, [base], ["DER1"]).trovate[0]).toEqual(base);
    expect(conCertificatoAmazon(esito, [base], ["DLO2"]).trovate[0]).toEqual(base);
    const std = riga("A1B2C3", "2026-12-10", "DER1", "STD");
    expect(conCertificatoAmazon(esito, [std], ["DER1"]).trovate[0]).toEqual(std);
    // un giorno che nel tracking salvato non è malattia: nessuna frase (il browser non può far dire al sito se un certificato c'è)
    const lavoro = riga(CF.rossi, "2026-12-03");
    expect(conCertificatoAmazon(esito, [lavoro], ["DER1"]).trovate[0]).toEqual(lavoro);
  });
  it("la riga nasce dal controllo con Amazon: malattia e rotta lo stesso giorno, anche in un'altra station", () => {
    const g = (x: Record<string, unknown>) => ({ station: "DER1", tipo: "SIC", driver: "ROSSI MARIO", driverId: "A1", cf: CF.rossi, contratto: "FT", data: "2026-12-10", giorno: "gio", ore: 0, oreAssenza: 8, trasferta: 0, trasfRicalcolata: 0, pacchi: 134, match: "ID", riposo: "", inRotta: 1, esitoBase: "ALERT -1", categoriaBase: "", notaBase: "", categoria: "", nota: "", noteCelle: "", oreMalattia: 8, oreAccordo: 0, valoreAnomalo: "", extra: [], ...x });
    const e = { station: "DER1", dettaglio: [g({ malattiaConRotta: { pacchi: 134 } }), g({ data: "2026-12-11", cf: "", driverId: "B2", tipo: "STD", malattiaConRotta: { pacchi: 90, dove: "DER2" } }), g({ data: "2026-12-12" })], anomalie: [], nonInTracking: [] } as never;
    const r = richiesteDaAmazon(e, MESE).filter((x) => x.tipo === "MAL_AMZ");
    expect(r.map((x) => x.chiave)).toEqual([`${MESE}|DER1|SIC|${CF.rossi}|MAL_AMZ|2026-12-10`, `${MESE}|DER1|STD|B2|MAL_AMZ|2026-12-11`]);
    expect(r[0].testo).toBe("il 10/12 nel tracking è segnata malattia (8 h), ma quel giorno su Amazon ha consegnato 134 pacchi: da verificare subito.");
    expect(r[1].testo).toContain("ha consegnato 90 pacchi (rotta su DER2)");
  });
  it("il controllo con Amazon segna il giorno senza cambiare la regola delle ore (malattia batte il lavorato: nessun −1)", () => {
    const controllo = leggi("src/domain/presenze/controlloSettimanale.ts");
    expect(controllo).toContain("r.malattiaConRotta = { pacchi: r.pacchi ?? 0 };");
    expect(controllo).toContain("r.malattiaConRotta = { pacchi: pacchiAltrove.get(kAltrove) ?? 0, dove };");
    expect(controllo.match(/Malattia batte il lavorato/g)!.length).toBeGreaterThanOrEqual(2);
    expect(leggi("src/lib/presenze/verificaMalattia.ts")).toContain("conCertificatoAmazon(c, trovate,");
  });
});
