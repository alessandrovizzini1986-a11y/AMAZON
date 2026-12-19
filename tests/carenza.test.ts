import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { carenzaPerStation, controlloCarenza, dateNota, eventiDaVoci, percentualeDovuta, percentualePagata, type CertificatoEvento, type PersonaCarenza, type TipoGiorno, type VoceMalattia } from "@/domain/personale/carenza";

// dati inventati. Il calendario: L = lavorato, R = riposo, M = malattia; una lettera per giorno dal 1° del mese
const calendario = (mesi: Record<string, string>) => { const m = new Map<string, TipoGiorno>(); for (const [mese, s] of Object.entries(mesi)) [...s].forEach((c, i) => m.set(`${mese}-${String(i + 1).padStart(2, "0")}`, c as TipoGiorno)); return m; };
const gma = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const voce = (da: string, a: string, pct: string, importo = 100, station = "AAA1", giorni = 1): VoceMalattia => ({ mese: da.slice(0, 7), station, descrizione: `Carenza malattia${pct}`, giorni, importo, nota: `Dal ${gma(da)} Al ${gma(a)}` });
// una persona con il riposo ogni domenica (giorno 1, 8, 15, 22, 29 di ogni mese inventato) e malattie di un giorno il lunedì dopo
const SETTIMANA = "RLLLLLL".repeat(5).slice(0, 31);
const persona = (codice: string, voci: VoceMalattia[], station = "AAA1"): PersonaCarenza => ({ codice, cf: `CF${codice}`, nome: `PROVA ${codice}`, station, calendario: calendario({ "2030-01": SETTIMANA, "2030-02": SETTIMANA, "2030-03": SETTIMANA }), voci });
const lunedi = ["2030-01-02", "2030-01-09", "2030-01-16", "2030-01-23", "2030-02-02", "2030-02-09", "2030-02-16"];

describe("carenza di malattia (CCNL logistica, art. 54 bis)", () => {
  it("percentuali dovute: pieno fino al terzo evento, poi 75, 50, 25, niente", () => {
    expect([1, 3, 4, 5, 6, 7, 9].map(percentualeDovuta)).toEqual([100, 100, 75, 50, 25, 0, 0]);
  });

  it("legge la percentuale pagata dalla voce: anche la non retribuita e il 37,50%", () => {
    expect(percentualePagata("Carenza malattia 100%")).toBe(100);
    expect(percentualePagata("Carenza malattia")).toBe(100);
    expect(percentualePagata("Carenza malattia 75%")).toBe(75);
    expect(percentualePagata("Carenza malattia 37,50%")).toBe(37.5);
    expect(percentualePagata("Carenza malat.non retr*")).toBe(0);
    expect(percentualePagata("Carenza infortunio")).toBeNull();
    expect(percentualePagata("Integr.malattia")).toBeNull();
  });

  it("legge le date del certificato dalla nota della voce", () => {
    expect(dateNota("Dal 12/12/2029 Al 14/12/2029")).toEqual({ da: "2029-12-12", a: "2029-12-14" });
    expect(dateNota("Dal11/04/30 Al 13/04/30")).toEqual({ da: "2030-04-11", a: "2030-04-13" });
    expect(dateNota(null)).toBeNull(); expect(dateNota("senza date")).toBeNull();
  });

  it("un evento = le voci con date attaccate; la fine arriva dalle integrazioni; conta se è a ridosso di un riposo e breve", () => {
    const p = persona("P1", [
      voce("2030-01-02", "2030-01-02", " 100%"), voce("2030-01-03", "2030-01-04", " 100%", 200, "AAA1", 2),   // un evento solo, 3 giorni di carenza
      { mese: "2030-01", station: "AAA1", descrizione: "Integr.malattia", giorni: 2, importo: 50, nota: "Dal 05/01/2030 Al 06/01/2030" },
      voce("2030-01-11", "2030-01-11", " 100%"),   // giovedì, in mezzo a giorni lavorati: non a ridosso
      voce("2030-01-16", "2030-01-18", " 100%", 300, "AAA1", 3),
      { mese: "2030-01", station: "AAA1", descrizione: "Integr.malattia", giorni: 6, importo: 90, nota: "Dal 19/01/2030 Al 24/01/2030" },   // 9 giorni: lunga
    ]);
    const { eventi } = eventiDaVoci(p, [], []);
    expect(eventi.map((e) => [e.inizio, e.fine, e.durata, e.giorni, e.importo, e.aRidosso, e.breve, e.contato, e.n])).toEqual([
      ["2030-01-02", "2030-01-06", 5, 3, 300, true, true, true, 1],
      ["2030-01-11", "2030-01-11", 1, 1, 100, false, true, false, null],
      ["2030-01-16", "2030-01-24", 9, 3, 300, true, false, false, null],
    ]);
  });

  it("dove la riduzione è applicata un evento dal quarto pagato pieno è da verificare; altrove è solo «quanto varrebbe»", () => {
    const tutte = lunedi.map((d) => voce(d, d, " 100%"));
    const giusta = lunedi.map((d, i) => voce(d, d, [" 100%", " 100%", " 100%", " 75%", " 50%", " 25%", ""][i].replace(/^$/, " non retr*"), [100, 100, 100, 75, 50, 25, 0][i])).map((v, i) => (i === 6 ? { ...v, descrizione: "Carenza malat.non retr*" } : v));
    const { righe, eventi } = controlloCarenza([
      persona("A", tutte, "AAA1"),                                             // station attiva, mai ridotto
      persona("B", giusta, "AAA1"),                                            // station attiva, ridotto come da regola
      persona("C", tutte.map((v) => ({ ...v, station: "BBB2" })), "BBB2"),     // station dove la riduzione non è applicata
    ], new Map(), ["AAA1"], 2030);
    const di = (c: string) => righe.find((r) => r.codice === c)!;
    // A: 4° 75% (in più 25), 5° 50% (50), 6° 25% (75), 7° niente (100) = 250
    expect(di("A")).toMatchObject({ eventi: 7, aRidosso: 7, inPiu: 250, potenziale: 0, segnale: true });
    expect(di("A").daRidurre.map((e) => [e.n, e.percentuale, e.pagata, e.inPiu])).toEqual([[4, 75, 100, 25], [5, 50, 100, 50], [6, 25, 100, 75], [7, 0, 100, 100]]);
    expect(di("B")).toMatchObject({ aRidosso: 7, inPiu: 0, potenziale: 0, segnale: false, giorniRidotti: 4, giorniPieni: 3 });
    // C: stessi eventi, ma lì pagare pieno è corretto: nessun segnale, l'importo è «quanto varrebbe»
    expect(di("C")).toMatchObject({ inPiu: 0, potenziale: 250, segnale: false });
    // la somma per station è la somma degli eventi
    const st = carenzaPerStation(eventi, ["AAA1"]);
    expect(st.find((s) => s.station === "AAA1")).toMatchObject({ attiva: true, persone4: 2, eventiDal4: 8, ridotti: 3, pieni: 4, personePieni: 1, importo: 250 });
    expect(st.find((s) => s.station === "BBB2")).toMatchObject({ attiva: false, persone4: 1, eventiDal4: 4, ridotti: 0, pieni: 4, importo: 250 });
    expect(st.reduce((a, s) => a + s.importo, 0)).toBe(righe.reduce((a, r) => a + r.inPiu + r.potenziale, 0));
  });

  it("con il certificato valgono il suo tipo e la sua prognosi: continuazione, ricaduta e prognosi di 7 giorni non contano", () => {
    const voci = lunedi.slice(0, 5).map((d) => voce(d, d, " 100%"));
    const cert: CertificatoEvento[] = [
      { inizio: "2030-01-09", fine: "2030-01-10", tipo: "CONT" },      // continuazione: non è un evento nuovo
      { inizio: "2030-01-16", fine: "2030-01-22", tipo: "INIZIO" },    // prognosi di 7 giorni: esclusa, anche se in busta sembra di un giorno
      { inizio: "2030-01-23", fine: "2030-01-24", tipo: "RICAD" },     // ricaduta
      { inizio: "2030-02-02", fine: "2030-02-03", tipo: "INIZIO" },
    ];
    const senza = controlloCarenza([persona("D", voci)], new Map(), ["AAA1"], 2030).righe[0];
    const con = controlloCarenza([persona("D", voci)], new Map([["CFD", cert]]), ["AAA1"], 2030);
    expect(senza).toMatchObject({ aRidosso: 5, segnale: true });
    expect(con.righe[0]).toMatchObject({ eventi: 5, aRidosso: 2, segnale: false, inPiu: 0 });
    expect(con.eventi.map((e) => [e.fonte, e.tipo, e.prognosi, e.contato])).toEqual([["busta", null, null, true], ["certificato", "CONT", 2, false], ["certificato", "INIZIO", 7, false], ["certificato", "RICAD", 2, false], ["certificato", "INIZIO", 2, true]]);
  });

  it("conta solo gli eventi dell'anno, e segna le voci senza date", () => {
    const r = controlloCarenza([persona("E", [voce("2029-12-31", "2029-12-31", " 100%"), voce("2030-01-02", "2030-01-02", " 100%"), { mese: "2030-01", station: "AAA1", descrizione: "Carenza malattia 100%", giorni: 1, importo: 80, nota: null }])], new Map(), [], 2030).righe[0];
    expect(r).toMatchObject({ eventi: 1, senzaDate: 1 });
  });

  it("gli avvisi del sito non dicono più che sono soldi da recuperare", () => {
    for (const f of ["src/lib/coda.ts", "src/lib/semafori.ts", "src/app/(app)/personale-buste/controlli/page.tsx", "src/lib/assistente/viste.ts"]) expect(readFileSync(f, "utf8"), f).not.toMatch(/si recuperano dall'ufficio paghe|pagata piena dove andava ridotta/);
    expect(readFileSync("src/app/(app)/personale-buste/controlli/page.tsx", "utf8")).toContain("La riduzione non scatta da sola");
    // le station dove la riduzione è applicata stanno in Configurazione
    expect(readFileSync("src/lib/config.ts", "utf8")).toContain('"carenza.sedi.attive"');
  });
});
