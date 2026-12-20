import { describe, expect, it } from "vitest";
import { controlloGiorni, giorniDaTracking, giorniDelMese, giorniInParole, GIORNI_VALIDI, letteraGiorno, totaleGiorni, type GiorniStation } from "@/domain/personale/malattiaTracking";
import type { Certificato } from "@/domain/personale/certificati";
import type { Lavoratore } from "@/domain/presenze/lavoratori";

const M = "2026-11";
const cert = (cf: string, inizio: string, fine: string | null, tipo: Certificato["tipo"] = "INIZIO", n = `${cf}-${inizio}`): Certificato => ({ numero: n, cf, nome: "PROVA", matricola: "", station: "DER1", inizio, fine, rilascio: inizio, prognosiClinica: null, tipo });
/** lettere dal giorno 1: il resto del mese è vuoto */
const persona = (cf: string, inizio: string) => ({ cf, nome: `PROVA ${cf.slice(0, 6)}`, matricola: "1", giorni: inizio.padEnd(30, ".") });
const st = (persone: ReturnType<typeof persona>[], station = "DER1", finoAl = "2026-11-30"): GiorniStation => ({ station, finoAl, persone, senzaCf: 0 });
const REG = { dal: "2026-10-01", finoAl: "2026-12-18", buchi: [] };
const A = "PRVUNO80A01H501X", B = "PRVDUE80A01H501X";

describe("lettere del tracking", () => {
  it("un giorno diventa una lettera; la malattia vince, con il lavoro diventa «m»", () => {
    expect(letteraGiorno(undefined)).toBe(".");
    expect(letteraGiorno({ Standard: 8 })).toBe("L");
    expect(letteraGiorno({ MALATTIA: 8 })).toBe("M");
    expect(letteraGiorno({ MALATTIA: 4, Standard: 4 })).toBe("m");
    expect(letteraGiorno({ FERIE: 8 })).toBe("F");
    expect(letteraGiorno({ ROL: 2, Standard: 6 })).toBe("R");
    expect(letteraGiorno({ ExF: 8 })).toBe("R");
    expect(letteraGiorno({ "104": 8 })).toBe("P");
    expect(letteraGiorno({ ASS_INGIUST: 8 })).toBe("N");
    expect(letteraGiorno({ INFORTUNIO: 8 })).toBe("I");
    expect(letteraGiorno({ Standard: 0 })).toBe(".");
  });
  it("dal tracking letto: una stringa lunga quanto il mese, chi non ha il codice fiscale si conta a parte", () => {
    const l = (cf: string, giorni: Lavoratore["giorni"]): Lavoratore => ({ nome: "PROVA", cf, contratto: "", driverId: "", matricola: "7", giorni });
    const r = giorniDaTracking([l(A.toLowerCase(), { "2026-11-02": { Standard: 8 }, "2026-11-03": { MALATTIA: 8 } }), l("", { "2026-11-02": { Standard: 8 } }), l(A, { "2026-11-04": { FERIE: 8 }, "2026-11-02": { MALATTIA: 8 } })], M, "DER1");
    expect(r.senzaCf).toBe(1);
    expect(r.persone).toHaveLength(1);
    expect(r.persone[0].cf).toBe(A);
    expect(r.persone[0].giorni).toHaveLength(30);
    expect(r.persone[0].giorni).toMatch(GIORNI_VALIDI);
    // la stessa persona due volte: la seconda riga riempie solo i giorni vuoti della prima
    expect(r.persone[0].giorni.slice(0, 5)).toBe(".LMF.");
    expect(r.finoAl).toBe("2026-11-04");
    expect(giorniDelMese("2026-02")).toHaveLength(28);
  });
});

describe("tracking contro certificati, giorno per giorno", () => {
  it("malattia con il certificato: niente da dire", () => {
    const r = controlloGiorni(M, [st([persona(A, "LMMML")])], [cert(A, "2026-11-02", "2026-11-04")], REG);
    expect(r.senzaCertificato).toHaveLength(0); expect(r.lavoroConCertificato).toHaveLength(0);
    expect(r.copertura.conMalattia).toBe(1); expect(r.copertura.giorniMalattia).toBe(3);
  });
  it("malattia senza certificato: i giorni scoperti, anche quando il certificato copre solo una parte", () => {
    const r = controlloGiorni(M, [st([persona(A, "LMMMM"), persona(B, ".MM")])], [cert(A, "2026-11-02", "2026-11-03")], REG);
    // in ordine di station e nome
    expect(r.senzaCertificato.map((x) => [x.cf, x.giorni])).toEqual([[B, ["2026-11-02", "2026-11-03"]], [A, ["2026-11-04", "2026-11-05"]]]);
    expect(totaleGiorni(r.senzaCertificato)).toBe(4);
  });
  it("giorno lavorato dentro un certificato: si segnala, ma non il giorno in cui la malattia comincia", () => {
    const r = controlloGiorni(M, [st([persona(A, ".LLL")])], [cert(A, "2026-11-02", "2026-11-04")], REG);
    expect(r.lavoroConCertificato).toEqual([{ cf: A, nome: `PROVA ${A.slice(0, 6)}`, station: "DER1", giorni: ["2026-11-03", "2026-11-04"] }]);
    // il primo giorno di una continuazione invece conta: la malattia era già in corso
    const c = controlloGiorni(M, [st([persona(A, ".MML")])], [cert(A, "2026-11-02", "2026-11-03"), cert(A, "2026-11-04", "2026-11-06", "CONT")], REG);
    expect(c.lavoroConCertificato[0].giorni).toEqual(["2026-11-04"]);
  });
  it("malattia e lavoro nello stesso giorno («m») non è un giorno lavorato con il certificato", () => {
    const r = controlloGiorni(M, [st([persona(A, ".Lm")])], [cert(A, "2026-11-02", "2026-11-03")], REG);
    expect(r.lavoroConCertificato).toHaveLength(0);
  });
  it("ferie o permesso in un giorno coperto da un certificato", () => {
    const r = controlloGiorni(M, [st([persona(A, ".MFRP")])], [cert(A, "2026-11-02", "2026-11-05")], REG);
    expect(r.altraAssenza).toHaveLength(1);
    expect(r.altraAssenza[0].giorni).toEqual(["2026-11-03", "2026-11-04", "2026-11-05"]);
    expect(r.altraAssenza[0].cosa).toBe("ferie, ROL o ex festività, permesso");
  });
  it("riposo, infortunio e giorni vuoti dentro un certificato non si segnalano", () => {
    const r = controlloGiorni(M, [st([persona(A, ".M.I")])], [cert(A, "2026-11-02", "2026-11-04")], REG);
    expect(r.lavoroConCertificato).toHaveLength(0); expect(r.altraAssenza).toHaveLength(0); expect(r.senzaCertificato).toHaveLength(0);
  });
  it("un certificato senza fine copre fino alla prognosi, o solo il primo giorno", () => {
    const aperto = { ...cert(A, "2026-11-02", null), prognosiClinica: "2026-11-03" };
    const r = controlloGiorni(M, [st([persona(A, ".MMM")])], [aperto], REG);
    expect(r.senzaCertificato[0].giorni).toEqual(["2026-11-04"]);
  });
  it("«manca il certificato» si dice solo dove il registro ha il giorno e quello dopo", () => {
    // il registro arriva al 18/11: una malattia che comincia il 18 potrebbe avere il certificato del 19, che non c'è ancora
    const corto = { dal: "2026-10-01", finoAl: "2026-11-18", buchi: [] };
    const r = controlloGiorni(M, [st([persona(A, "................MM"), persona(B, ".................MMM")])], [], corto);
    expect(r.senzaCertificato.map((x) => x.cf)).toEqual([A]);
    expect(r.copertura.nonGiudicabili).toBe(3);
    expect(r.copertura.giudicatoFinoAl).toBe("2026-11-17");
    // un giorno di rilascio che manca nel registro: la malattia cominciata quel giorno o il giorno prima non si giudica
    const buco = controlloGiorni(M, [st([persona(A, "...MM"), persona(B, ".......MM")])], [], { ...REG, buchi: [{ da: "2026-11-05", a: "2026-11-05" }] });
    expect(buco.senzaCertificato.map((x) => x.cf)).toEqual([B]);
    expect(buco.copertura.nonGiudicabili).toBe(2);
  });
  it("un mese prima dell'inizio del registro non si giudica", () => {
    const r = controlloGiorni("2026-09", [st([persona(A, ".MM")], "DER1", "2026-09-30")], [], REG);
    expect(r.senzaCertificato).toHaveLength(0);
    expect(r.copertura.nonGiudicabili).toBe(2);
    expect(r.copertura.giudicatoFinoAl).toBeNull();
  });
  it("dice su cosa ha lavorato: station lette, persone senza codice fiscale, station senza tracking", () => {
    const r = controlloGiorni(M, [{ ...st([persona(A, "L")]), senzaCf: 2 }], [], REG, ["DER1", "DER2"]);
    expect(r.copertura.stationSenzaTracking).toEqual(["DER2"]);
    expect(r.copertura.persone).toBe(1); expect(r.copertura.senzaCf).toBe(2);
    expect(r.copertura.station).toEqual([{ station: "DER1", finoAl: "2026-11-30", persone: 1, senzaCf: 2 }]);
  });
  it("i certificati si abbinano per codice fiscale, anche se scritto in minuscolo nel registro", () => {
    const r = controlloGiorni(M, [st([persona(A, ".MM")])], [cert(A.toLowerCase(), "2026-11-02", "2026-11-03")], REG);
    expect(r.senzaCertificato).toHaveLength(0);
  });
});

describe("giorni in parole", () => {
  it("i giorni di fila diventano un intervallo", () => {
    expect(giorniInParole(["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-09", "2026-11-12", "2026-11-13"])).toBe("3–5, 9, 12–13");
    expect(giorniInParole(["2026-11-30"])).toBe("30");
  });
});
