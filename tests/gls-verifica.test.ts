import { describe, it, expect } from "vitest";
import type { Cell, SheetGrid } from "@/domain/presenze/grid";
import { aggiungiOreFestive, type PersonaGrigliaGls } from "@/domain/gls/presenze";
import { abbinaLog, chiaveDriverLog, isLogGls, leggiLogGls } from "@/domain/gls/verifica";
import { csvVerificaGls, isGiornalieroGls, isTimbrature, isZucchetti, leggiGiornalieroGls, leggiTimbrature, leggiZucchetti, minutiDi, oreTimbrate, riepilogoVerificaGls, senzaDoppie, verificaGls, type Timbratura } from "@/domain/gls/verifica";

const grid = (name: string, rows: Cell[][]): SheetGrid => ({ name, rows, formulas: new Set(), notes: new Map() });
const D = (g: number) => new Date(Date.UTC(2026, 10, g));
const ora = (h: number, m = 0) => new Date(Date.UTC(1899, 11, 30, h, m));
// persone inventate: A tempo pieno, B part-time (mar-gio), C somministrato, D non nello Zucchetti
const CF = { A: "AAAAAA80A01A000A", B: "BBBBBB80A01B000B", C: "CCCCCC80A01C000C", D: "DDDDDD80A01D000D", Z: "ZZZZZZ80A01Z000Z" };
const TESTA = ["SIC/STD", "MAN.", "PT/FT", "Ore Giorno", "Giorno", "Data", "Codice fiscale", "NOME E COGNOME", "Progetto", "ENTRATA 1", "USCITA 1", "ENTRATA 1", "USCITA 1", "Ore lavorate", "ORE DECIMALE", "Ore riposo", "Giorni consecutivi di lavoro", "CHECK RIPOSO", "Giornata intera straordinaria", "Ore Ferie", "Ore Ex Fest.", "ROL", "Ore 104", "Permesso sindacale", "Ore MALATTIA", "PNR", "Permesso Visita medica", "Donazione Sangue", "..", "Ore Ferie+Rol+Exf", "Ore Extra", "Ore Ordinarie", "Ore tot.", "Ore in Notturna", "x", "Controllo", "Tipo Giorno quota Diurna", "y", "z", "w", "STATUS"];
type R = { cf: string; tipo?: string; pct?: number; g: number; ore?: number; pieno?: boolean; ferie?: number; malattia?: number; altri?: number; extra?: number; riposo?: string; festivo?: boolean };
const riga = (x: R): Cell[] => {
  const r: Cell[] = TESTA.map(() => null);
  const set = (n: string, v: Cell, quale = 0) => { let k = -1; for (let i = 0, q = 0; i < TESTA.length; i++) if (TESTA[i] === n && q++ === quale) { k = i; break; } r[k] = v; };
  set("SIC/STD", x.tipo ?? "SIC"); set("MAN.", "Autista"); set("PT/FT", x.pct ?? 1); set("Ore Giorno", 7.8); set("Data", D(x.g)); set("Codice fiscale", x.cf); set("NOME E COGNOME", `Persona ${x.cf[0]}`);
  if (x.ore) { set("ENTRATA 1", ora(8)); set("USCITA 1", ora(12)); set("ENTRATA 1", ora(13), 1); set("USCITA 1", ora(13 + Math.floor(x.ore - 4), Math.round(((x.ore - 4) % 1) * 60)), 1); }
  set("ORE DECIMALE", x.ore ?? 0); set("Ore Ferie", x.ferie ?? null); set("Ore MALATTIA", x.malattia ?? null); set("..", x.altri ?? null); set("Ore Extra", x.extra ?? 0); set("CHECK RIPOSO", x.riposo ?? null);
  set("Tipo Giorno quota Diurna", x.festivo ? "Festivo" : "Feriale"); set("STATUS", "Attivo");
  return r;
};
// settimana 2–6 novembre 2026 (lun–ven)
const presenze = (righe: R[]) => [grid("Presenze", [["ANAGRAFICA"], TESTA, ...righe.map(riga)]), grid("NOVEMBRE", [[null, null, null, null, D(2)]])];
const zucchetti = (pers: { cf: string; pt: number; giorni: number[] }[]) => {
  const giorni = [2, 3, 4, 5, 6, 7, 8];
  const rows: Cell[][] = [[], ["AZIENDA", "MATR", "CODICE FISCALE", "COGNOME NOME", "%PT", "VERSO", ...giorni.map(D)]];
  for (const p of pers) for (const [v, t] of [["E1", ora(8)], ["U1", ora(12)], ["E2", ora(13)], ["U2", ora(16, 48)], ["TOTALE", null]] as const)
    rows.push([3000, `S${p.cf[0]}`, p.cf, `Persona ${p.cf[0]}`, p.pt, v, ...giorni.map((g) => (v !== "TOTALE" && p.giorni.includes(g) ? t : null))]);
  return [grid("ORARI", rows)];
};
const timbrature = (t: [string, number, string, "E" | "U"][]) => [grid("Timbrature verticali", [[], [null, "Nome", "Cognome", "Codice", "Matricola", "D", "H", "V", "Tag", "Note"], ...t.map(([cf, g, h, v]) => [null, "P", cf[0], cf, "", `${String(g).padStart(2, "0")}/11/2026`, h, v, "", ""] as Cell[])])];
const T = (...x: [number, "E" | "U"][]): Timbratura[] => x.map(([min, verso]) => ({ min, verso, nota: "" }));

describe("GLS: lettori", () => {
  it("riconosce i tre file", () => {
    expect(isGiornalieroGls(presenze([{ cf: CF.A, g: 2, ore: 7.8 }]))).toBe(true);
    expect(isZucchetti(zucchetti([{ cf: CF.A, pt: 100, giorni: [2] }]))).toBe(true);
    expect(isTimbrature(timbrature([[CF.A, 2, "08:00", "E"]]))).toBe(true);
    expect(isZucchetti(presenze([{ cf: CF.A, g: 2 }]))).toBe(false);
  });
  it("orari: orario di Excel, frazione di giorno e testo", () => {
    expect([minutiDi(ora(16, 48)), minutiDi(0.5), minutiDi("09:36"), minutiDi(""), minutiDi(null)]).toEqual([1008, 720, 576, null, null]);
  });
  it("file presenze: ore, giustificativi (la colonna «..» è Altri giustificativi) e festivo", () => {
    const g = leggiGiornalieroGls(presenze([{ cf: CF.A, g: 2, ore: 7.8 }, { cf: CF.A, g: 3, ferie: 7.8 }, { cf: CF.A, g: 4, altri: 7.8, festivo: true }]), "2026-11").giorni;
    expect(g.map((x) => [x.data.slice(8), x.oreLavorate, x.giustificativi, x.festivo])).toEqual([["02", 7.8, {}, false], ["03", 0, { Ferie: 7.8 }, false], ["04", 0, { "Altri giustificativi": 7.8 }, true]]);
    expect([g[0].e1, g[0].u1, g[0].e2, g[0].u2]).toEqual([480, 720, 780, 1008]);
  });
  it("Zucchetti: orario standard per giorno, part-time compreso", () => {
    const z = leggiZucchetti(zucchetti([{ cf: CF.A, pt: 100, giorni: [2, 3, 4, 5, 6] }, { cf: CF.B, pt: 58.86, giorni: [3, 4, 5] }]));
    expect(z.mese).toBe("2026-11");
    expect(z.persone.map((p) => [p.cf, p.pct, Object.keys(p.giorni).length, p.giorni["2026-11-03"]?.ore])).toEqual([[CF.A, 1, 5, 7.8], [CF.B, 0.5886, 3, 7.8]]);
  });
  it("timbrature: doppie, tasto sbagliato, dispari", () => {
    expect(senzaDoppie(T([660, "E"], [660, "E"], [1140, "U"], [1168, "U"])).map((x) => x.min)).toEqual([660, 1168]);
    expect(oreTimbrate(T([515, "U"], [516, "E"], [996, "U"]))).toMatchObject({ ore: 8, dispari: false }); // uscita premuta per sbaglio prima di entrare
    expect(oreTimbrate(T([1196, "U"]))).toMatchObject({ ore: null, dispari: true });
    // entrata e uscita nello stesso minuto = un tocco solo: all'arrivo vale entrata, all'uscita vale uscita
    expect(oreTimbrate(T([555, "E"], [555, "U"], [555, "U"], [1033, "E"], [1033, "U"], [1033, "U"]))).toMatchObject({ ore: 7.97, coppie: 1, dispari: false });
    expect(oreTimbrate(T([506, "E"], [506, "U"], [891, "E"], [891, "U"], [986, "U"]))).toMatchObject({ ore: 8, coppie: 1 });
    expect(oreTimbrate(T([1027, "E"], [1027, "U"]))).toMatchObject({ ore: null, dispari: true }); // un tocco solo in tutto il giorno
    expect(oreTimbrate(T([480, "E"], [720, "U"], [780, "E"], [1008, "U"]))).toMatchObject({ ore: 7.8, coppie: 2 });
    const t = leggiTimbrature(timbrature([[CF.A, 2, "16:48", "U"], [CF.A, 2, "08:00", "E"], [CF.A, 1, "08:00", "E"]]), "2026-11").persone[0];
    expect(t.giorni["2026-11-02"].map((x) => x.verso)).toEqual(["E", "U"]);
  });
});

describe("GLS: verifica", () => {
  const P = presenze([
    { cf: CF.A, g: 2, ore: 7.8 }, { cf: CF.A, g: 3 }, { cf: CF.A, g: 4, ore: 7 }, { cf: CF.A, g: 5, ferie: 7.8 }, { cf: CF.A, g: 6, ore: 7.8, malattia: 7.8 },
    { cf: CF.B, g: 2, ore: 7.8, pct: 0.5886 }, { cf: CF.B, g: 3, ore: 7.8, pct: 0.5886 }, { cf: CF.B, g: 7, ore: 6, extra: 6, pct: 0.5886 },
    { cf: CF.C, tipo: "STD", g: 2, ore: 7.8 }, { cf: CF.C, tipo: "STD", g: 3, ore: 7.8 },
    { cf: CF.D, g: 2, ore: 7.8, riposo: "RIPOSO OBBLIGATORIO" },
  ]);
  const Z = zucchetti([{ cf: CF.A, pt: 100, giorni: [2, 3, 4, 5, 6] }, { cf: CF.B, pt: 61.54, giorni: [3, 4, 5] }, { cf: CF.Z, pt: 100, giorni: [2, 3] }]);
  const TB = timbrature([
    [CF.A, 2, "08:00", "E"], [CF.A, 2, "16:50", "U"], // 8,83 h lorde per 7,8 nel file: a posto
    [CF.A, 4, "08:00", "E"], [CF.A, 4, "14:00", "U"], // 6 h timbrate per 7 nel file
    [CF.A, 5, "08:00", "E"], [CF.A, 5, "16:00", "U"], // ferie, ma ha timbrato
    [CF.A, 6, "08:00", "E"],
    [CF.B, 2, "08:00", "E"], [CF.B, 2, "19:00", "U"], // 11 h timbrate per 7,8
    [CF.D, 2, "08:00", "E"], [CF.D, 2, "16:50", "U"],
  ]);
  const cod = (e: ReturnType<typeof verificaGls>, cf: string) => e.richieste.filter((r) => r.cf === cf).map((r) => `${r.codice}${r.data ? ":" + r.data.slice(8) : ""}`).sort();

  it("solo il file presenze: giustificativo e lavoro insieme, avviso di riposo", () => {
    const e = verificaGls({ giornaliero: leggiGiornalieroGls(P, "2026-11") });
    expect(e.conZucchetti || e.conTimbrature).toBe(false);
    expect(e.richieste.map((r) => `${r.cf[0]}:${r.codice}`).sort()).toEqual(["A:TROPPE", "D:RIPOSO"]);
  });
  it("con lo Zucchetti: orario di contratto, part-time fuori giorno, chi manca", () => {
    const e = verificaGls({ giornaliero: leggiGiornalieroGls(P, "2026-11"), zucchetti: leggiZucchetti(Z) });
    expect(cod(e, CF.A)).toEqual(["MANCANO:04", "TROPPE:06", "VUOTO:03"]);
    expect(cod(e, CF.B)).toEqual(["FUORI_CONTRATTO:02", "PT_DIVERSO"]); // lunedì non è suo; il sabato è già tutto extra
    expect(cod(e, CF.C)).toEqual([]); // i somministrati non stanno nello Zucchetti
    expect(cod(e, CF.D)).toEqual(["NON_IN_ZUCCHETTI", "RIPOSO:02"]);
    expect(cod(e, CF.Z)).toEqual(["NON_IN_PRESENZE"]);
    expect(e.richieste.find((r) => r.codice === "MANCANO")?.ore).toBeCloseTo(0.8, 5);
  });
  it("uno Zucchetti di un altro mese non conta", () => {
    const z = { ...leggiZucchetti(Z), mese: "2026-10" };
    expect(verificaGls({ giornaliero: leggiGiornalieroGls(P, "2026-11"), zucchetti: z }).conZucchetti).toBe(false);
  });
  it("con le timbrature: chi non timbra mai, giorni senza timbratura, ore sopra e sotto", () => {
    const e = verificaGls({ giornaliero: leggiGiornalieroGls(P, "2026-11"), timbrature: leggiTimbrature(TB, "2026-11") });
    expect(cod(e, CF.A)).toEqual(["DISPARI:06", "ORE_SOPRA:04", "TIMBRA_SENZA_ORE:05", "TROPPE:06"]);
    expect(cod(e, CF.B)).toEqual(["NON_TIMBRA:03", "NON_TIMBRA:07", "ORE_SOTTO:02"]);
    expect(cod(e, CF.C)).toEqual(["MAI_TIMBRA"]); // una riga sola, non una per giorno
    const b = e.persone.find((p) => p.cf === CF.B)!;
    expect([b.giorniLavorati, b.giorniTimbrati, b.giorniSenzaTimbratura, b.oreFile, b.oreTimbrate]).toEqual([3, 1, 2, 21.6, 11]);
    expect(riepilogoVerificaGls(e).map((r) => r.codice)).toEqual(["TROPPE", "RIPOSO", "MAI_TIMBRA", "NON_TIMBRA", "TIMBRA_SENZA_ORE", "DISPARI", "ORE_SOPRA", "ORE_SOTTO"]);
    expect(csvVerificaGls(e).split("\r\n")).toHaveLength(e.richieste.length + 1);
  });
  it("le chiavi delle righe sono stabili e uniche", () => {
    const e = verificaGls({ giornaliero: leggiGiornalieroGls(P, "2026-11"), zucchetti: leggiZucchetti(Z), timbrature: leggiTimbrature(TB, "2026-11") });
    expect(new Set(e.richieste.map((r) => r.chiave)).size).toBe(e.richieste.length);
  });
});

describe("GLS: ore lavorate nei festivi", () => {
  const H = ["Data", "Codice fiscale", "ordinaria feriale diurna", "ordinaria festiva diurna", "straordinario feriale diurno", "straordinario festivo diurno"];
  const foglio = [grid("Presenze", [[], H, [D(27), CF.A, 7.8, 0, 1, 0], [D(30), CF.A, 0, 7.8, 0, 1.2], [D(30), CF.B, 0, 6, 0, 0]])];
  it("il foglio del mese somma solo le feriali: le festive si aggiungono dal foglio Presenze", () => {
    const g: PersonaGrigliaGls[] = [{ cf: CF.A, nome: "A", mansione: "", voci: { Ordinarie: { "2026-11-27": 7.8 }, Straordinari: { "2026-11-27": 1 } } }, { cf: CF.B, nome: "B", mansione: "", voci: {} }];
    expect(aggiungiOreFestive(foglio, "2026-11", g)).toBe(15);
    expect(g[0].voci).toEqual({ Ordinarie: { "2026-11-27": 7.8, "2026-11-30": 7.8 }, Straordinari: { "2026-11-27": 1, "2026-11-30": 1.2 } });
    expect(g[1].voci.Ordinarie).toEqual({ "2026-11-30": 6 });
    // un file che le ha già nella griglia non si conta due volte
    expect(aggiungiOreFestive(foglio, "2026-11", g)).toBe(0);
  });
  it("senza le colonne festive non cambia niente", () => {
    expect(aggiungiOreFestive([grid("Presenze", [[], ["Data", "Codice fiscale"], [D(30), CF.A]])], "2026-11", [])).toBe(0);
  });
});

const TESTA_LOG = ["DATA", "COD", "DRIVER", "TARGA", "COD.ZONA", "GIRO", "ENTRATA 1", "USCITA 1", "ENTRATA 2", "USCITA 2", "DURATA GIRO", "TEMPO IN GIRO", "TEMPO CARICO", "KM", "DIFF KM", "FULL", "1/2", "gz", "ASSENTE"];
const giro = (g: number, cod: number, driver: string, da = 9, a = 17, nota = ""): Cell[] => [D(g), cod, driver, "AA000AA", "Z1", 1, ora(da), ora(da + 1), ora(a - 1), ora(a), ora(a - da), null, null, 100, 10, null, null, null, nota];
const log = (righe: Cell[][]) => [grid("LOG_GIORNALIERO", [["GLS LOG"], [], TESTA_LOG, ...righe])];
describe("GLS: log giornaliero", () => {
  const pers = (nome: string, cf: string, ...giorni: number[]) => ({ cf, nome, giorni: new Set(giorni.map((g) => `2026-11-${String(g).padStart(2, "0")}`)) });

  it("riconosce il file e legge durata e note", () => {
    const L = log([giro(2, 200, "ROSSI MARIO"), giro(2, 201, "BIANCHI ANNA", 8, 14, "aff 200"), [D(40), 1, "X"]]);
    expect(isLogGls(L)).toBe(true);
    const l = leggiLogGls(L, "2026-11");
    expect(l.giri.map((x) => [x.driver, x.durata, x.e1, x.u2, x.nota])).toEqual([["ROSSI MARIO", 8, 540, 1020, ""], ["BIANCHI ANNA", 6, 480, 840, "aff 200"]]);
  });
  it("abbina i nomi scritti a mano: ordine diverso, una lettera, spazi, nome tagliato", () => {
    const p = [pers("ROSSI MARIO", "R"), pers("GERARDI IVANO", "G"), pers("DE LUCA ANNA MARIA", "B"), pers("VERDI GIUSEPPE ANTONIO MARIA", "V")];
    const g = (cod: string, driver: string) => ({ cod, driver, data: "2026-11-02" });
    const giri = [g("1", "MARIO ROSSI"), g("2", "GHERARDI IVANO"), g("3", "DELUCA ANNAMARIA"), g("4", "VERDI GIUSEPPE ANT"), g("5", "NERI LUCA")];
    const a = abbinaLog(giri, p);
    expect(giri.map((x) => a.cf.get(chiaveDriverLog(x)) ?? null)).toEqual(["R", "G", "B", "V", null]);
    expect(a.senza).toEqual(["NERI LUCA"]);
  });
  it("omonimi: decide chi ha lavorato negli stessi giorni; se non si capisce, non abbina", () => {
    const p = [pers("ROSINI ALDO", "X", 2, 3, 4), pers("ROSSINI ALDO", "Y", 9, 10)];
    const g = (cod: string, driver: string, giorno: number) => ({ cod, driver, data: `2026-11-${String(giorno).padStart(2, "0")}` });
    const giri = [g("320", "ALDO ROSSINI", 2), g("320", "ALDO ROSSINI", 3), g("320", "ALDO ROSSINI", 4), g("982", "ROSINI ALDO", 9), g("982", "ROSINI ALDO", 10), g("7", "ALDO ROSINI", 20)];
    const a = abbinaLog(giri, p);
    expect([a.cf.get(chiaveDriverLog(giri[0])), a.cf.get(chiaveDriverLog(giri[3])), a.cf.get(chiaveDriverLog(giri[5]))]).toEqual(["X", "Y", undefined]);
    // secondo nome diverso (Alberto / Maria): vale solo perché tornano i giorni
    const q = [pers("BIANCHI CARLO MARIA", "C", 3, 4, 5)];
    expect(abbinaLog([g("1", "BIANCHI CARLO ALBERTO", 3), g("1", "BIANCHI CARLO ALBERTO", 4)], q).cf.size).toBe(1);
    expect(abbinaLog([g("1", "BIANCHI CARLO ALBERTO", 20)], q).senza).toEqual(["BIANCHI CARLO ALBERTO"]);
  });
  it("incrocio con le presenze: in giro senza ore, ore senza giro, durata", () => {
    const P = presenze([
      { cf: CF.A, g: 2, ore: 7.8 }, { cf: CF.A, g: 3, malattia: 7.8 }, { cf: CF.A, g: 4, ore: 7.8 }, { cf: CF.A, g: 5, ore: 7.8 }, { cf: CF.A, g: 6, ore: 4 },
      { cf: CF.C, tipo: "STD", g: 2, ore: 7.8 },
    ]);
    const L = log([giro(2, 200, "Persona A"), giro(3, 200, "Persona A"), giro(5, 200, "Persona A", 9, 15), giro(6, 200, "Persona A", 8, 19), giro(4, 300, "SCONOSCIUTO TIZIO")]); // il 4 il log c'è, ma A non è in giro
    const e = verificaGls({ giornaliero: leggiGiornalieroGls(P, "2026-11"), log: leggiLogGls(L, "2026-11") });
    expect(e.conLog).toBe(true);
    expect(e.richieste.filter((r) => r.cf === CF.A).map((r) => `${r.codice}:${r.data?.slice(8)}`).sort()).toEqual(["LOG_ORE_SOPRA:05", "LOG_ORE_SOTTO:06", "MAL_GIRO:03", "ORE_SENZA_LOG:04"]); // il 3 è malattia nel file e in giro nel log
    // chi nel log non compare mai (magazzino, ufficio) non si segnala giorno per giorno
    expect(e.richieste.filter((r) => r.cf === CF.C)).toEqual([]);
    expect(e.richieste.filter((r) => r.codice === "LOG_SENZA_NOME").map((r) => r.nome)).toEqual(["SCONOSCIUTO TIZIO"]);
    const a = e.persone.find((p) => p.cf === CF.A)!;
    expect([a.giorniLog, a.oreLog]).toEqual([4, 33]);
  });
});

// Titolare 22/12/2026: «devo poter selezionare la data fino alla quale voglio controllare le presenze»; «per ora mi interessa
// se il lavoratore era presente oppure no»; «e poi c'è il tema malattie, proprio come Amazon». Dati inventati.
describe("GLS: fino a che giorno, solo presente o assente, malattie", async () => {
  const { ultimoGiornoCompilatoGls, CODICI_ORE } = await import("@/domain/gls/verifica");
  const { giorniGls, letteraGls, richiesteMalattiaGls } = await import("@/domain/gls/malattia");
  const { controlloGiorni } = await import("@/domain/personale/malattiaTracking");
  const fs = await import("node:fs");
  const P = presenze([
    { cf: CF.A, g: 2, ore: 7.8 }, { cf: CF.A, g: 3, ore: 7.8 }, { cf: CF.A, g: 4, malattia: 7.8 }, { cf: CF.A, g: 5 }, { cf: CF.A, g: 6 }, { cf: CF.A, g: 20, ferie: 7.8 },
    { cf: CF.B, g: 2, ore: 7.8 }, { cf: CF.B, g: 3, ferie: 7.8 }, { cf: CF.B, g: 4, ore: 7.8 }, { cf: CF.B, g: 5 },
    { cf: CF.C, tipo: "STD", g: 2, ore: 7.8 }, { cf: CF.C, tipo: "STD", g: 3, malattia: 7.8 },
  ]);
  const gio = leggiGiornalieroGls(P, "2026-11");
  const L = leggiLogGls(log([giro(2, 200, "Persona A"), giro(3, 200, "Persona A", 9, 12), giro(5, 200, "Persona A"), giro(6, 200, "Persona A"), giro(2, 300, "Persona B"), giro(5, 300, "Persona B")]), "2026-11");

  it("l'ultimo giorno compilato è l'ultimo con ore lavorate prima di oggi: le ferie già scritte più avanti non contano", () => {
    expect(ultimoGiornoCompilatoGls(gio, "2026-11-25")).toBe("2026-11-04");
    // oggi non si conta mai: le presenze si scrivono dopo
    expect(ultimoGiornoCompilatoGls(gio, "2026-11-04")).toBe("2026-11-03");
    expect(ultimoGiornoCompilatoGls(leggiGiornalieroGls(presenze([{ cf: CF.A, g: 2, ferie: 7.8 }]), "2026-11"), "2026-11-25")).toBe(null);
  });
  it("oltre il giorno scelto non si guarda niente: le uscite del log dei giorni dopo non sono errori", () => {
    const tutto = verificaGls({ giornaliero: gio, log: L }, { confrontaOre: false });
    expect(tutto.richieste.filter((r) => r.codice === "LOG_SENZA_ORE").map((r) => `${r.cf[0]}${r.data!.slice(8)}`).sort()).toEqual(["A05", "A06", "B05"]);
    const fino4 = verificaGls({ giornaliero: gio, log: L }, { finoA: "2026-11-04", confrontaOre: false });
    expect(fino4.richieste.filter((r) => r.codice === "LOG_SENZA_ORE")).toEqual([]);
    expect(fino4.richieste.every((r) => !r.data || r.data <= "2026-11-04")).toBe(true);
    // anche i conti per persona si fermano lì
    expect(fino4.persone.find((p) => p.cf === CF.A)!.giorniLog).toBe(2);
    expect(tutto.persone.find((p) => p.cf === CF.A)!.giorniLog).toBe(4);
  });
  it("solo presente o assente: i confronti sulle ore si spengono, «in giro senza ore» resta", () => {
    const conOre = verificaGls({ giornaliero: gio, log: L });
    const senza = verificaGls({ giornaliero: gio, log: L }, { confrontaOre: false });
    expect(conOre.richieste.some((r) => CODICI_ORE.includes(r.codice))).toBe(true);
    expect(senza.richieste.some((r) => CODICI_ORE.includes(r.codice))).toBe(false);
    const soloPresenza = (e: typeof conOre) => e.richieste.filter((r) => !CODICI_ORE.includes(r.codice)).map((r) => r.chiave);
    expect(soloPresenza(senza)).toEqual(soloPresenza(conOre));
  });
  it("malattia: il file presenze in lettere, solo i dipendenti e solo fino al giorno scelto", () => {
    expect([letteraGls({ oreLavorate: 7.8, giustificativi: {} }), letteraGls({ oreLavorate: 0, giustificativi: { Malattia: 7.8 } }), letteraGls({ oreLavorate: 2, giustificativi: { Malattia: 5 } }), letteraGls({ oreLavorate: 0, giustificativi: { Ferie: 7.8 } }),
      letteraGls({ oreLavorate: 0, giustificativi: { ROL: 4 } }), letteraGls({ oreLavorate: 0, giustificativi: { PNR: 7.8 } }), letteraGls({ oreLavorate: 0, giustificativi: { "Legge 104": 7.8 } }), letteraGls({ oreLavorate: 0, giustificativi: {} })]).toEqual(["L", "M", "m", "F", "R", "N", "P", "."]);
    const g = giorniGls(gio, "2026-11-10");
    expect(g.map((p) => p.cf).sort()).toEqual([CF.A, CF.B]); // il somministrato non c'è
    const a = g.find((p) => p.cf === CF.A)!;
    expect(a.giorni.length).toBe(30);
    expect(a.giorni.slice(0, 6)).toBe(".LLM..");
    expect(a.giorni[19]).toBe("."); // le ferie del 20 sono dopo il giorno scelto
    expect(giorniGls(gio, null).find((p) => p.cf === CF.A)!.giorni[19]).toBe("F");
  });
  it("malattia: tre tipi di riga, senza niente del certificato", () => {
    const cert = (cf: string, numero: string, inizio: string, fine: string) => ({ numero, cf, nome: "", matricola: "", station: "GLS", inizio, fine, rilascio: inizio, prognosiClinica: fine, tipo: "INIZIO" as const });
    // A: malattia il 4 senza certificato. B: certificato dal 2 al 4 → ferie il 3 e lavoro il 4 dentro il certificato (il 2, primo giorno, non conta)
    const c = controlloGiorni("2026-11", [{ station: "GLS", finoAl: "2026-11-10", senzaCf: 0, persone: giorniGls(gio, "2026-11-10") }], [cert(CF.B, "999888777", "2026-11-02", "2026-11-04")], { dal: "2026-10-01", finoAl: "2026-11-20", buchi: [] });
    const r = richiesteMalattiaGls(c);
    expect(r.map((x) => `${x.cf[0]} ${x.codice} ${x.data!.slice(8)}`).sort()).toEqual(["A MAL_CERT 04", "B ASS_MAL 03", "B LAV_MAL 04"]);
    for (const x of r) { expect(x.chiave).toBe(`2026-11|GLS|${x.cf}|${x.codice}|${x.data}`); expect(`${x.breve} ${x.chiave}`).not.toMatch(/999888777|prognosi|rilasci|ricaduta/i); expect(x.tipo).toBe("SIC"); }
    // entrano nell'elenco e nel CSV come le altre righe
    const e = verificaGls({ giornaliero: gio }, { finoA: "2026-11-10" });
    expect(csvVerificaGls({ ...e, richieste: [...e.richieste, ...r] })).toContain("Malattia e certificati;Malattia senza certificato");
    expect(riepilogoVerificaGls({ ...e, richieste: r }).map((x) => x.area)).toEqual(["MALATTIA", "MALATTIA", "MALATTIA"]);
  });
  it("caso scuola: malattia nel file presenze ma in giro nel log è una riga a parte, e il sito dice solo se il certificato c'è", async () => {
    const { statoCertificato } = await import("@/domain/personale/malattiaTracking");
    const Q = leggiGiornalieroGls(presenze([{ cf: CF.A, g: 2, ore: 7.8 }, { cf: CF.A, g: 3, malattia: 7.8 }, { cf: CF.A, g: 4, ferie: 7.8 }, { cf: CF.A, g: 5, malattia: 7.8 }]), "2026-11");
    const e = verificaGls({ giornaliero: Q, log: leggiLogGls(log([giro(2, 200, "Persona A"), giro(3, 200, "Persona A"), giro(4, 200, "Persona A")]), "2026-11") }, { confrontaOre: false });
    // il 3 malattia e in giro → riga a parte; il 4 ferie e in giro → resta «in giro senza ore»; il 5 malattia ma non in giro → niente qui
    expect(e.richieste.map((r) => `${r.codice}:${r.data?.slice(8)}`).sort()).toEqual(["LOG_SENZA_ORE:04", "MAL_GIRO:03"]);
    expect(e.richieste.find((r) => r.codice === "MAL_GIRO")!.breve).toBe("nel file presenze è segnata malattia, ma nel log quel giorno è in giro (09:00–17:00): da verificare subito.");
    const c = controlloGiorni("2026-11", [{ station: "GLS", finoAl: null, senzaCf: 0, persone: giorniGls(Q, null) }], [], { dal: "2026-10-01", finoAl: "2026-11-20", buchi: [] });
    expect(statoCertificato(c, CF.A, "2026-11-03")).toBe("senza");
    // il giorno già detto dalla riga più grave non torna come «malattia senza certificato»; il 5 sì
    expect(richiesteMalattiaGls(c, "SIC", new Set([`${CF.A}|2026-11-03`])).map((x) => `${x.codice}:${x.data!.slice(8)}`)).toEqual(["MAL_CERT:05"]);
    const azione = fs.readFileSync("src/app/(app)/presenze/gls/actions.ts", "utf8");
    expect(azione).toContain("statoCertificato(c, x.cf, x.giorno)");
  });
  it("il confronto con i certificati lo fa il sito, solo per chi fa i controlli delle presenze, e al browser tornano solo le righe", () => {
    const azione = fs.readFileSync("src/app/(app)/presenze/gls/actions.ts", "utf8"), pagina = fs.readFileSync("src/app/(app)/presenze/gls/VerificaGlsClient.tsx", "utf8");
    expect(azione).toContain('if (!can(user, "presenze.run")) return null;');
    expect(azione).toContain('righe: richiesteMalattiaGls(c, "SIC", salta)');
    // quello che torna: righe, conteggi e due date. Niente che venga da un certificato
    const ritorno = azione.slice(azione.lastIndexOf("return {"));
    expect(ritorno).not.toMatch(/certificati[^F]|numero|prognosi|inizio|rilascio:|\bcert\b/);
    expect(pagina).not.toMatch(/certificatoMalattia|personale\/certificati/);
    // la pagina propone l'ultimo giorno compilato e di base non confronta le ore
    expect(pagina).toContain("ultimoGiornoCompilatoGls(f.presenze.dati, oggiIso())");
    expect(pagina).toContain("useState(false);\n  const compilatoFinoA");
    // e apre da sola gli ultimi file caricati in questa zona, più il file presenze trascinato in Costi GLS o in Metà mese
    expect(pagina).toContain('daAprireInVerifica(await elencoFileCondivisi(PAGINE_PRESENZE_GLS), "/presenze/gls", ZONA, ULTIMI)');
  });
});
