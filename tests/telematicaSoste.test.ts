import { describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import type { Tappa } from "@/domain/telematica";
import { chiaveLuogo } from "@/domain/telematicaCase";
import { SENZA_AUTISTA, SOGLIE_SOSTE, autistaDellaSosta, casaPersa, classificaSosta, codiciStation, confrontaSoste, giorniDaRifare, giorniGuardati, numeriSoste, riepilogoAutisti, sosteDaSalvare, sosteDeiGiorni, sosteDelGiro, type GiroLog, type SostaSalvata, type SostaTrovata } from "@/domain/telematicaSoste";
import { abbinaAutista, autistaDaSalvare, autistiDelLog, personeGls } from "@/domain/gls/autisti";
import { leggiLogGiornaliero, type Cella } from "@/domain/gls/lettoriXlsx";
import { CONFIG_DEFAULTS } from "@/lib/config";
import { fraseCopertura, fraseSoste, riassuntoAutisti, type DatiFrase } from "@/app/(app)/telematica/soste/sintesi";
import { SOLO_SUPER, bloccato, cercaPagine, pagineCercabili, schedeSezione, scrittaSopra, vociDelRuolo } from "@/components/navModel";
import { nomeAzione } from "@/domain/azioni";
import type { GiornoSoste } from "@/lib/telematica/soste";

const DEPOSITO = "Via Del Deposito, 1, Paese, Bo, Italia", CASA = "Via Delle Rose, 9, Borgo, Bo, Italia", ALTROVE = "Via Lunga, 40, Borgo, Bo, Italia";
const S = (da: string, a: string, dove: string | null): Tappa => ({ t: "S", da, a, km: 0, dove }), G = (da: string, a: string, km: number, dove = ALTROVE): Tappa => ({ t: "G", da, a, km, dove });

describe("soste del giro: quali soste contano", () => {
  const giro: Tappa[] = [S("00:00", "08:00", DEPOSITO), G("08:00", "09:00", 20), S("09:00", "09:10", ALTROVE), G("09:10", "12:00", 30, CASA), S("12:00", "12:40", CASA), G("12:40", "14:00", 20, DEPOSITO), S("14:00", "16:00", DEPOSITO), G("16:00", "17:00", 9, DEPOSITO), S("17:00", "23:59", DEPOSITO)];
  it("solo tra la prima partenza e l'ultimo rientro, e mai al deposito", () => {
    expect(sosteDelGiro(giro, new Set(["Via Del Deposito, Paese"]))).toEqual([{ dalle: "09:00", alle: "09:10", minuti: 10, luogo: "Via Lunga, Borgo" }, { dalle: "12:00", alle: "12:40", minuti: 40, luogo: "Via Delle Rose, Borgo" }]);
    // un'officina si riconosce anche dalla chiave "via|comune"
    expect(sosteDelGiro(giro, new Set(["Via Del Deposito, Paese", chiaveLuogo("V. delle Rose 3, Borgo")!])).map((s) => s.luogo)).toEqual(["Via Lunga, Borgo"]);
    expect(sosteDelGiro([S("00:00", "23:59", CASA)], new Set())).toEqual([]);
    expect(sosteDelGiro(null, new Set())).toEqual([]);
  });
  it("due soste nello stesso posto con in mezzo pochi metri sono una sola; con uno spostamento vero no", () => {
    const con = (km: number, a: string) => sosteDelGiro([G("08:00", "10:00", 20), S("10:00", "10:15", CASA), G("10:15", a, km, CASA), S(a, "10:40", CASA), G("10:40", "11:00", 5)], new Set());
    expect(con(0.1, "10:17")).toEqual([{ dalle: "10:00", alle: "10:40", minuti: 40, luogo: "Via Delle Rose, Borgo" }]);
    expect(con(0.2, "10:17")).toHaveLength(2); // 0,2 km non è «sotto»
    expect(con(0.1, "10:18")).toHaveLength(2); // tre minuti nemmeno
    // poca strada ma un altro posto: restano due
    expect(sosteDelGiro([G("08:00", "10:00", 20), S("10:00", "10:15", CASA), G("10:15", "10:16", 0.1), S("10:16", "10:40", ALTROVE), G("10:40", "11:00", 5)], new Set())).toHaveLength(2);
  });
});

describe("soste del giro: chi guidava", () => {
  const g = (persona: string | null, u1: number | null, e2: number | null): GiroLog => ({ persona, autistaIgnoto: persona === null, u1, e2 });
  it("un autista solo vale tutto il giorno, anche con due giri e senza orari", () => {
    expect(autistaDellaSosta([g("SIC:1", null, null)], "12:00")).toEqual({ persona: "SIC:1", autistaIgnoto: false });
    expect(autistaDellaSosta([g("SIC:1", 480, 700), g("SIC:1", null, null)], "19:00").persona).toBe("SIC:1");
  });
  it("due autisti: quello del giro in corso quando la sosta comincia; se non si capisce nessuno", () => {
    const due = [g("SIC:1", 480, 780), g("STD:2", 840, 1140)];
    expect(autistaDellaSosta(due, "12:59").persona).toBe("SIC:1");
    expect(autistaDellaSosta(due, "14:00").persona).toBe("STD:2");
    expect(autistaDellaSosta(due, "13:30")).toEqual({ persona: null, autistaIgnoto: false }); // tra un giro e l'altro
    expect(autistaDellaSosta([g("SIC:1", 480, 1000), g("STD:2", 900, 1140)], "15:30").persona).toBeNull(); // orari che si accavallano
    expect(autistaDellaSosta([g("SIC:1", null, null), g("STD:2", null, null)], "12:00").persona).toBeNull();
  });
  it("nome non riconosciuto e log che manca sono due cose diverse", () => {
    expect(autistaDellaSosta([g(null, 480, 1000)], "12:00")).toEqual({ persona: null, autistaIgnoto: true });
    expect(autistaDellaSosta([], "12:00")).toEqual({ persona: null, autistaIgnoto: false });
    // un riconosciuto e uno no, senza orari: non si attribuisce al riconosciuto
    expect(autistaDellaSosta([g("SIC:1", null, null), g(null, null, null)], "12:00")).toEqual({ persona: null, autistaIgnoto: false });
  });
});

describe("soste del giro: vicino a casa o lunga", () => {
  const s = (minuti: number, luogo: string | null = "Via Delle Rose, Borgo") => ({ dalle: "12:00", alle: "13:00", minuti, luogo });
  const rose = chiaveLuogo("Via Delle Rose, Borgo")!, tigli = chiaveLuogo("Via Dei Tigli, Borgo")!, mappa = { [rose]: [[11, 44, 11.001, 44.001]] as [number, number, number, number][], [tigli]: [[11.0015, 44, 11.002, 44.001]] as [number, number, number, number][] };
  it("nella via di casa di chi guidava, dalla soglia in su", () => {
    expect(classificaSosta(s(20), "V. delle Rose, Borgo", SOGLIE_SOSTE, {})).toEqual({ tipo: "CASA", metri: null });
    expect(classificaSosta(s(19), "Via Delle Rose, Borgo", SOGLIE_SOSTE, {})).toBeNull();
    // sopra la soglia delle lunghe resta una sosta a casa
    expect(classificaSosta(s(120), "Via Delle Rose, Borgo", SOGLIE_SOSTE, {})?.tipo).toBe("CASA");
    // la stessa via in un altro comune non è casa sua
    expect(classificaSosta(s(30, "Via Delle Rose, Altrove"), "Via Delle Rose, Borgo", SOGLIE_SOSTE, {})).toBeNull();
  });
  it("in una via vicina solo se la mappa la conosce, entro i metri, e non è un parcheggio", () => {
    const c = classificaSosta(s(30), "Via Dei Tigli, Borgo", SOGLIE_SOSTE, mappa)!;
    expect(c.tipo).toBe("CASA"); expect(c.metri).toBeGreaterThan(20); expect(c.metri).toBeLessThan(60);
    expect(classificaSosta(s(30), "Via Dei Tigli, Borgo", { ...SOGLIE_SOSTE, casaMetri: 10 }, mappa)).toBeNull();
    expect(classificaSosta(s(30), "Via Dei Tigli, Borgo", { ...SOGLIE_SOSTE, casaMetri: 0 }, mappa)).toBeNull();
    expect(classificaSosta(s(30), "Via Dei Tigli, Borgo", SOGLIE_SOSTE, {})).toBeNull();
    expect(classificaSosta(s(30), "Via Dei Tigli, Borgo", SOGLIE_SOSTE, mappa, new Set([rose]))).toBeNull();
  });
  it("lunga da 75 minuti, anche senza sapere chi guidava o dove", () => {
    expect(classificaSosta(s(75), null, SOGLIE_SOSTE, {})).toEqual({ tipo: "LUNGA", metri: null });
    expect(classificaSosta(s(74), null, SOGLIE_SOSTE, {})).toBeNull();
    expect(classificaSosta(s(90, null), "Via Dei Tigli, Borgo", SOGLIE_SOSTE, {})?.tipo).toBe("LUNGA");
  });
  it("il giorno intero: la casa di un altro autista non conta, il parcheggio con il civico non è tutta la via", () => {
    const riga = (targa: string, dove: string) => ({ giorno: "2031-03-04", targa, km: 80, tappe: [S("00:00", "08:00", DEPOSITO), G("08:00", "12:00", 40, dove), S("12:00", "12:45", dove), G("12:45", "17:00", 40, DEPOSITO), S("17:00", "23:59", DEPOSITO)] });
    const righe = [riga("AA111AA", CASA), riga("BB222BB", CASA), riga("CC333CC", "Via Delle Rose, 77, Borgo, Bo, Italia"), { ...riga("DD444DD", CASA), giorno: "2031-03-05" }, { ...riga("EE555EE", CASA), km: 0 }];
    const p = sosteDeiGiorni({ righe, giorni: new Set(["2031-03-04"]), luoghi: [{ luogo: "Via Delle Rose 77, Borgo", tipo: "PARCHEGGIO" }], officine: [], case_: {} });
    expect([...p.lette].sort()).toEqual(["2031-03-04|AA111AA", "2031-03-04|BB222BB", "2031-03-04|CC333CC"]);
    expect(p.soste.map((x) => x.targa)).toEqual(["AA111AA", "BB222BB"]); // CC333CC era nel parcheggio
    const giri = new Map([["2031-03-04|AA111AA", [{ persona: "SIC:1", autistaIgnoto: false, u1: 480, e2: 1020 }]], ["2031-03-04|BB222BB", [{ persona: "SIC:2", autistaIgnoto: false, u1: 480, e2: 1020 }]]]);
    const casaDi = new Map([["SIC:1", "Via Delle Rose, Borgo"], ["SIC:2", "Via Dei Tigli, Borgo"]]), nomeDi = new Map([["SIC:1", "PRIMO INVENTATO"]]);
    const t = sosteDaSalvare({ ...p, giri, casaDi, nomeDi, mappa: {}, soglie: SOGLIE_SOSTE });
    expect(t).toEqual([{ giorno: "2031-03-04", targa: "AA111AA", dalle: "12:00", alle: "12:45", minuti: 45, luogo: "Via Delle Rose, Borgo", tipo: "CASA", metri: null, persona: "SIC:1", autistaIgnoto: false, nome: "PRIMO INVENTATO" }]);
    // di tre furgoni visti, solo di due si sa chi guidava e dove abita
    expect(giorniGuardati(p.lette, giri, casaDi)).toEqual([{ giorno: "2031-03-04", viste: 3, conCasa: 2 }]);
  });
});

type Prova = SostaSalvata & { station: string };
const sosta = (x: Partial<Prova> = {}): Prova => ({ id: "s1", station: "GLS", giorno: "2031-03-04", targa: "AA111AA", dalle: "12:00", alle: "12:45", minuti: 45, luogo: "Via Delle Rose, Borgo", tipo: "CASA", persona: "SIC:1", nome: "PRIMO INVENTATO", autistaIgnoto: false, metri: null, stato: "DA_VERIFICARE", ...x });
const trovata = (x: Partial<SostaTrovata> = {}): SostaTrovata => { const { id: _i, stato: _s, station: _d, ...t } = sosta(); return { ...t, ...x }; };

describe("soste del giro: il ricalcolo non perde quello che si è deciso", () => {
  const lette = new Set(["2031-03-04|AA111AA"]);
  it("uguale = niente; cambiata = si aggiorna; nuova = si crea", () => {
    expect(confrontaSoste([trovata()], [sosta()], lette)).toEqual({ nuove: [], cambiate: [], togli: [] });
    // il log arriva dopo: una sosta lunga senza autista diventa «a casa»
    expect(confrontaSoste([trovata()], [sosta({ tipo: "LUNGA", persona: null, nome: null })], lette).cambiate).toEqual([{ id: "s1", dati: trovata() }]);
    expect(confrontaSoste([trovata()], [], lette).nuove).toEqual([trovata()]);
  });
  it("non più trovata: si toglie solo se nessuno l'ha guardata e il percorso di quel giorno c'è ancora", () => {
    expect(confrontaSoste([], [sosta()], lette).togli).toEqual(["s1"]);
    expect(confrontaSoste([], [sosta({ stato: "GIUSTIFICATO" })], lette).togli).toEqual([]);
    expect(confrontaSoste([], [sosta({ stato: "CONFERMATO" })], lette).togli).toEqual([]);
    expect(confrontaSoste([], [sosta()], new Set()).togli).toEqual([]);
  });
  it("una sosta già guardata che comincia a un altro minuto resta la stessa", () => {
    expect(confrontaSoste([trovata({ dalle: "12:01" })], [sosta({ stato: "GIUSTIFICATO" })], lette)).toEqual({ nuove: [], cambiate: [{ id: "s1", dati: trovata({ dalle: "12:01" }) }], togli: [] });
    // più tardi, nello stesso posto: è un'altra sosta
    expect(confrontaSoste([trovata({ dalle: "15:00", alle: "15:30" })], [sosta({ stato: "GIUSTIFICATO" })], lette).nuove).toHaveLength(1);
  });
});

describe("soste del giro: quello che si è deciso resta di quella persona, e le case tolte non cancellano lo storico", () => {
  const lette = new Set(["2031-03-04|AA111AA"]), altra = trovata({ persona: "SIC:2", nome: "SECONDO INVENTATO", tipo: "LUNGA", minuti: 80, alle: "13:20" });
  it("sosta confermata a cui cambia l'autista: restano persona, posto e tipo, si aggiornano solo gli orari", () => {
    for (const stato of ["CONFERMATO", "GIUSTIFICATO"]) {
      const r = confrontaSoste([altra], [sosta({ stato })], lette);
      expect(r).toEqual({ nuove: [], cambiate: [{ id: "s1", dati: trovata({ minuti: 80, alle: "13:20" }) }], togli: [] });
      expect(confrontaSoste([trovata({ persona: "SIC:2", nome: "SECONDO INVENTATO" })], [sosta({ stato })], lette)).toEqual({ nuove: [], cambiate: [], togli: [] });
    }
    // ancora da verificare: vale quello che dice il log adesso
    expect(confrontaSoste([altra], [sosta()], lette).cambiate).toEqual([{ id: "s1", dati: altra }]);
  });
  const giri = (persona: string | null) => new Map([["2031-03-04|AA111AA", [{ persona, autistaIgnoto: false, u1: 480, e2: 1020 }]]]);
  it("chi guidava non ha più una casa nel sito: la sosta non si toglie e non diventa «lunga»", () => {
    const persa = casaPersa(giri("SIC:1"), new Map());
    expect(confrontaSoste([], [sosta()], lette, persa)).toEqual({ nuove: [], cambiate: [], togli: [] });
    expect(confrontaSoste([trovata({ tipo: "LUNGA" })], [sosta({ metri: 40 })], lette, persa)).toEqual({ nuove: [], cambiate: [], togli: [] });
    // comincia un minuto dopo: è sempre lei, non una seconda sosta
    expect(confrontaSoste([trovata({ tipo: "LUNGA", dalle: "12:01" })], [sosta()], lette, persa)).toEqual({ nuove: [], cambiate: [{ id: "s1", dati: trovata({ dalle: "12:01" }) }], togli: [] });
    // la casa c'è ed è un'altra, o il log adesso dice che guidava un altro: si toglie come prima
    expect(confrontaSoste([], [sosta()], lette, casaPersa(giri("SIC:1"), new Map([["SIC:1", "Via Nuova, Borgo"]]))).togli).toEqual(["s1"]);
    expect(confrontaSoste([], [sosta()], lette, casaPersa(giri("SIC:2"), new Map())).togli).toEqual(["s1"]);
  });
  it("e il numero di uscite guardate non scende", () => {
    const prima = new Map([["2031-03-04", 1]]);
    expect(giorniGuardati(lette, giri("SIC:1"), new Map(), prima)).toEqual([{ giorno: "2031-03-04", viste: 1, conCasa: 1 }]);
    expect(giorniGuardati(lette, giri(null), new Map(), prima)[0].conCasa).toBe(0); // il log è cambiato: non si sa più chi guidava
    expect(giorniGuardati(lette, giri("STD:1"), new Map(), prima)[0].conCasa).toBe(0);
  });
  it("giorni rimasti indietro: tutti quelli dei mesi già da leggere, e un altro mese per volta", () => {
    expect(giorniDaRifare(["2031-03-04", "2031-03-03"], [])).toEqual(["2031-03-03", "2031-03-04"]);
    expect(giorniDaRifare(["2031-03-04"], ["2031-03-01", "2031-01-20", "2031-02-02", "2031-02-10", "2031-03-04"])).toEqual(["2031-02-02", "2031-02-10", "2031-03-01", "2031-03-04"]);
    expect(giorniDaRifare([], ["2031-01-20"])).toEqual(["2031-01-20"]);
  });
  it("le station si leggono anche scritte in minuscolo", () => {
    expect(codiciStation(["gls", " der2 ", "GLS", ""])).toEqual(["GLS", "DER2"]);
  });
});

describe("soste del giro: i numeri del mese", () => {
  const xs = [sosta(), sosta({ giorno: "2031-03-05", minuti: 30 }), sosta({ giorno: "2031-03-05", dalle: "15:00", minuti: 25 }), sosta({ giorno: "2031-03-06", minuti: 99, stato: "GIUSTIFICATO" }), sosta({ persona: "STD:7", nome: "TERZA INVENTATA", tipo: "LUNGA", minuti: 80 }), sosta({ persona: "SIC:2", nome: "SECONDO INVENTATO", tipo: "LUNGA", minuti: 80 }), sosta({ persona: null, nome: null, tipo: "LUNGA", minuti: 90 })];
  it("le giustificate non contano e si dicono a parte", () => {
    expect(numeriSoste(xs)).toEqual({ casa: 3, autisti: 1, minuti: 100, lunghe: 3, giustificate: 1 });
  });
  it("autista per autista: chi non ha una casa conosciuta ha un trattino, non zero; il totale è quello dei riquadri", () => {
    const r = riepilogoAutisti(xs, new Set(["SIC:1", "SIC:2"]));
    expect(r.map((x) => [x.nome, x.casa, x.minuti, x.giorni, x.lunghe, x.giustificate])).toEqual([["PRIMO INVENTATO", 3, 100, 2, 0, 1], ["SECONDO INVENTATO", 0, 0, 0, 1, 0], ["TERZA INVENTATA", null, null, null, 1, 0], [SENZA_AUTISTA, null, null, null, 1, 0]]);
    const n = numeriSoste(xs), somma = (k: "casa" | "minuti" | "lunghe" | "giustificate") => r.reduce((t, x) => t + (x[k] ?? 0), 0);
    expect([somma("casa"), somma("minuti"), somma("lunghe"), somma("giustificate")]).toEqual([n.casa, n.minuti, n.lunghe, n.giustificate]);
  });
});

describe("autisti del log di GLS", () => {
  const ced = (codice: string, nome: string, x: Partial<{ cf: string; dataAssunzione: string; dataCessazione: string; meseBusta: string }> = {}) => ({ meseBusta: "2031-02", codice, cf: "", nome, dataAssunzione: null, dataCessazione: null, ...x });
  const con = (matricola: string, cognome: string, nome: string, dataInizio: string, fineProroga: string | null) => ({ matricola, cognome, nome, dataInizio, primaFine: null, fineProroga, dataRealeFine: null });
  const abbina = (f: Partial<Parameters<typeof personeGls>[0]>) => abbinaAutista(personeGls({ cedolini: [], case_: [], std: [], ...f }));
  it("le parole in qualunque ordine, senza accenti né apostrofi; una parola in più o in meno non basta", () => {
    const a = abbina({ cedolini: [ced("10", "D'INVENTIS NICCOLO'")], std: [con("77", "FINTI", "ANNA MARIA", "2031-01-01", null)] });
    expect(a("Niccolò D’Inventis", "2031-03-04")).toBe("SIC:10"); expect(a("maria  anna finti", "2031-03-04")).toBe("STD:77");
    expect(a("FINTI ANNA", "2031-03-04")).toBeNull(); expect(a("", "2031-03-04")).toBeNull();
  });
  it("due persone con lo stesso nome: nessuna; se quel giorno una sola era in forza, lei", () => {
    expect(abbina({ cedolini: [ced("10", "FINTI MARIO"), ced("11", "MARIO FINTI")] })("Finti Mario", "2031-03-04")).toBeNull();
    // da somministrato a dipendente: due chiavi, una per volta
    const a = abbina({ cedolini: [ced("10", "FINTI MARIO", { dataAssunzione: "2031-02-01" })], std: [con("77", "FINTI", "MARIO", "2030-06-01", "2031-01-31")] });
    expect([a("FINTI MARIO", "2031-01-31"), a("FINTI MARIO", "2031-02-01"), a("FINTI MARIO", "2030-01-01")]).toEqual(["STD:77", "SIC:10", null]);
    // lo stesso codice fiscale con due codici in busta è una persona sola
    expect(abbina({ cedolini: [ced("10", "FINTI MARIO", { cf: "X1" }), ced("12", "FINTI MARIO", { cf: "X1" })] })("FINTI MARIO", "2031-03-04")).toBe("SIC:12");
  });
  it("più contratti dello stesso somministrato sono una persona, dal primo all'ultimo giorno", () => {
    const p = personeGls({ cedolini: [], case_: [], std: [con("77", "FINTI", "MARIO", "2031-02-01", "2031-03-31"), con("77", "FINTI", "MARIO", "2030-11-01", "2031-01-31")] });
    expect(p).toMatchObject([{ chiave: "STD:77", dal: "2030-11-01", al: "2031-03-31" }]);
    expect(personeGls({ cedolini: [ced("10", "NOME DELLA BUSTA")], case_: [{ chiave: "SIC:10", nome: "ALTRO" }, { chiave: "SIC:99", nome: "SOLO CASA" }], std: [] }).map((x) => x.nome)).toEqual(["NOME DELLA BUSTA", "SOLO CASA"]);
  });
  const g = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 864e5) + 25569;
  const log: Cella[][] = [["DATA", "COD", "DRIVER", "TARGA", "COD.ZONA", "GIRO", "ENTRATA 1", "USCITA 1", "ENTRATA 2", "USCITA 2", "DURATA GIRO", "TEMPO IN GIRO", "TEMPO CARICO", "KM"],
    [g("2031-03-04"), 201, "Mario Finti", "AA 111 AA"], [g("2031-03-04"), "TKS", "Saltato Inventato", "CC222CC"], [null, 9, "Senza Data", "X"], [g("2031-03-04"), 202, "Mai Visto", "BB222BB"], [g("2031-03-05"), 203, null, null]];
  it("una riga per ogni riga del log salvata, nello stesso ordine; del nome resta solo la chiave", () => {
    const a = autistiDelLog(log), l = leggiLogGiornaliero(log).righe;
    expect(a.map((x) => [x.data, x.pda, x.giro, x.targa])).toEqual(l.map((x) => [x.data, x.pda, x.giro, x.targa]));
    const s = a.map((x) => autistaDaSalvare(x, abbina({ cedolini: [ced("10", "FINTI MARIO")] })));
    expect(s).toEqual([{ persona: "SIC:10", autistaIgnoto: false }, { persona: null, autistaIgnoto: true }, { persona: null, autistaIgnoto: false }]);
    expect(JSON.stringify(s)).not.toMatch(/finti|visto/i); expect(JSON.stringify(l)).not.toMatch(/finti|visto/i);
  });
  it("il nome del log si legge solo sul server", () => {
    const file = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? file(p) : /\.tsx?$/.test(f) ? [p] : []; });
    const chi = file("src").filter((f) => /gls\/autisti"|from "\.\/autisti"/.test(readFileSync(f, "utf8")));
    expect(chi.map((f) => f.replaceAll("\\", "/")).sort()).toEqual(["src/lib/gls/autisti.ts", "src/lib/gls/autistiKpi.ts", "src/lib/gls/chiInZona.ts", "src/lib/gls/file.ts", "src/lib/gls/leggiFile.ts", "src/lib/telematica/soste.ts"]);
    for (const f of chi) expect(readFileSync(f, "utf8"), f).not.toContain('"use client"');
  });
});

describe("la frase in testa", () => {
  const giorno = (x: Partial<GiornoSoste>): GiornoSoste => ({ giorno: "2031-03-04", uscite: 40, viste: 16, note: 38, ignoti: 2, daGuardare: 12, conCasa: 12, ...x });
  const base: DatiFrase = { mese: "2031-03", oggi: "2031-03-05", soste: [], giorni: [giorno({})], scaricati: ["2031-03-04"], ieriLavorativo: true };
  it("ieri: quanti furgoni, contati una volta sola, senza le giustificate", () => {
    const due = [sosta(), sosta({ dalle: "15:00" }), sosta({ targa: "BB222BB" }), sosta({ targa: "CC333CC", stato: "GIUSTIFICATO" }), sosta({ targa: "DD444DD", tipo: "LUNGA" })];
    expect(fraseSoste({ ...base, soste: due })).toBe("Ieri 2 furgoni si sono fermati vicino a casa di chi guidava, e un furgone ha fatto una sosta lunga altrove.");
    expect(fraseSoste({ ...base, soste: [sosta()] })).toBe("Ieri un furgone si è fermato vicino a casa di chi guidava.");
  });
  it("solo giustificate: ci sono state, non si dice «nessuno»", () => {
    const g = sosta({ stato: "GIUSTIFICATO" });
    expect(fraseSoste({ ...base, soste: [g, { ...g, dalle: "15:00" }] })).toBe("Ieri un furgone si è fermato vicino a casa di chi guidava, ma è già giustificato.");
    expect(fraseSoste({ ...base, soste: [g, { ...g, targa: "BB222BB" }, sosta({ targa: "CC333CC", tipo: "LUNGA" })] })).toBe("Ieri 2 furgoni si sono fermati vicino a casa di chi guidava, ma sono già giustificati. Un furgone ha fatto una sosta lunga altrove.");
    const passato = { ...base, oggi: "2031-05-20" };
    expect(fraseSoste({ ...passato, soste: [g] })).toBe("A marzo 2031 ho trovato una sola sosta vicino a casa di chi guidava, già giustificata.");
    expect(fraseSoste({ ...passato, soste: [g, { ...g, dalle: "15:00" }] })).toBe("A marzo 2031 ho trovato 2 soste vicino a casa di chi guidava, tutte già giustificate.");
    expect(riassuntoAutisti([g], true)).toBe("una sola sosta vicino a casa, già giustificata");
    expect(riassuntoAutisti([g, sosta(), sosta({ dalle: "15:00" }), sosta({ tipo: "LUNGA", stato: "GIUSTIFICATO" })], true)).toBe("1 autista vicino a casa, 2 soste (più 1 giustificata)");
    expect(riassuntoAutisti([sosta({ tipo: "LUNGA" })], true)).toContain("nessuno si è fermato"); expect(riassuntoAutisti([], false)).toBe("di questo mese non lo so dire");
  });
  it("mai Amazon e GLS in una cifra sola", () => {
    const l = (targa: string, station: string) => sosta({ targa, station, tipo: "LUNGA", persona: null, nome: null }), xs = [l("AA", "GLS"), l("BB", "GLS"), l("CC", "DER2")];
    expect(fraseSoste({ ...base, soste: xs })).toContain("2 furgoni di GLS e 1 di Amazon hanno fatto una sosta lunga altrove.");
    expect(fraseSoste({ ...base, soste: xs.slice(2) })).toContain("Un furgone di Amazon ha fatto una sosta lunga altrove.");
    expect(fraseSoste({ ...base, oggi: "2031-05-20", soste: xs })).toContain("Ho trovato anche 2 soste lunghe altrove di GLS e 1 di Amazon.");
  });
  it("uno zero vale solo per le uscite che il sito può guardare", () => {
    expect(fraseSoste(base)).toBe("Ieri nessuno si è fermato vicino a casa, nelle 12 uscite di cui so chi guidava e dove abita.");
  });
  it("di ieri non si sa: si dice perché, e si risponde per l'ultimo giorno buono", () => {
    const x = { ...base, oggi: "2031-03-06" };
    expect(fraseSoste(x)).toBe("Martedì 04/03 nessuno si è fermato vicino a casa, nelle 12 uscite di cui so chi guidava e dove abita. Di ieri non so dirlo: manca il log dei giri di GLS di ieri, e senza non so chi guidava.");
    expect(fraseSoste({ ...x, giorni: [giorno({}), giorno({ giorno: "2031-03-05", viste: 0, daGuardare: 0, conCasa: 0 })] })).toContain("Di ieri non so dirlo: manca la telematica di ieri.");
    expect(fraseSoste({ ...x, scaricati: ["2031-03-05"], giorni: [giorno({}), giorno({ giorno: "2031-03-05", conCasa: 0 })] })).toContain("Di ieri non so dirlo: il log di ieri è arrivato, ma le soste non le ho ancora cercate.");
    // domenica o festa: niente da spiegare
    expect(fraseSoste({ ...x, ieriLavorativo: false })).not.toContain("Di ieri");
  });
  it("niente da guardare in tutto il mese: «Non so dirlo» con il motivo, mai zero", () => {
    expect(fraseSoste({ ...base, giorni: [] })).toBe("Non so dirlo: manca il log dei giri di GLS di marzo 2031, e senza non so chi guidava.");
    expect(fraseSoste({ ...base, giorni: [giorno({ viste: 0, daGuardare: 0, conCasa: 0 })] })).toContain("il GPS non ne ha vista nessuna");
    expect(fraseSoste({ ...base, giorni: [giorno({ note: 0, ignoti: 0, daGuardare: 0, conCasa: 0 })] })).toContain("ma non so ancora chi guidava");
    expect(fraseSoste({ ...base, giorni: [giorno({ daGuardare: 0, conCasa: 0 })] })).toContain("non so chi guidava, o non so dove abita");
  });
  it("un mese passato si riassume; le case tolte dopo l'uscita di una persona non cancellano quello che si era trovato", () => {
    const x = { ...base, oggi: "2031-05-20" };
    expect(fraseSoste({ ...x, soste: [sosta(), sosta({ dalle: "15:00" }), sosta({ tipo: "LUNGA", targa: "ZZ" })] })).toBe("A marzo 2031 ho trovato 2 soste vicino a casa di chi guidava, di 1 autista, e 1 sosta lunga altrove.");
    expect(fraseSoste({ ...x, soste: [sosta()], giorni: [giorno({ daGuardare: 0, conCasa: 0 })] })).toContain("ho trovato 1 sosta");
    expect(fraseSoste({ ...x, soste: [sosta({ tipo: "LUNGA" })] })).toBe("A marzo 2031 nessuno si è fermato vicino a casa, nelle 12 uscite di cui so chi guidava e dove abita. Ho trovato anche 1 sosta lunga altrove.");
    expect(fraseSoste(x)).toBe("A marzo 2031 nessuno si è fermato vicino a casa, nelle 12 uscite di cui so chi guidava e dove abita.");
  });
  it("la copertura si dice sempre", () => {
    expect(fraseCopertura([giorno({}), giorno({ giorno: "2031-03-05", uscite: 60, viste: 24 })])).toBe("Il GPS vede 40 uscite di GLS su 100 di questo mese (40%): delle altre non so niente.");
    expect(fraseCopertura([])).toContain("non lo so");
  });
});

describe("soste del giro: chi le vede e dove stanno", () => {
  it("solo il super admin: pagina, azione, menu", () => {
    expect(SOLO_SUPER).toContain("/telematica/soste"); expect(bloccato("/telematica/soste", SOLO_SUPER)).toBe(true);
    expect(vociDelRuolo("ADMIN").flatMap((g) => g.items.map((i) => i.href))).not.toContain("/telematica/soste");
    for (const r of ["DRIVER", "CONTROLLO", "OPERATIONS", "RESP_MEZZI"] as const) expect(pagineCercabili(r).map((p) => p.href), r).not.toContain("/telematica/soste");
    expect(readFileSync("src/app/(app)/telematica/soste/page.tsx", "utf8")).toMatch(/SosteGiroPage[^\n]*\n\s*await requireSuperAdmin\(\);/);
    expect(readFileSync("src/app/(app)/telematica/soste/actions.ts", "utf8")).toMatch(/segnaSosta[^\n]*\n\s*const user = await requireSuperAdmin\(\);/);
  });
  it("scheda di «Dove sono i furgoni» subito dopo «A casa», e si trova cercandola", () => {
    const s = schedeSezione("ADMIN", [], "telematica").map((v) => v.short ?? v.label);
    expect(s.indexOf("Soste del giro")).toBe(s.indexOf("A casa") + 1);
    expect(cercaPagine("soste del giro", pagineCercabili("ADMIN"))[0].href).toBe("/telematica/soste");
    expect(scrittaSopra("/telematica/soste")).toBe("Mezzi · Dove sono i furgoni"); expect(nomeAzione("telematica.sosta")).toBe("Telematica: sosta del giro");
  });
  it("le soglie in Configurazione sono quelle delle regole", () => {
    for (const k of ["casaMinuti", "casaMetri", "lungaMinuti"] as const) expect(Number(CONFIG_DEFAULTS[`telematica.soste.${k}`].value), k).toBe(SOGLIE_SOSTE[k]);
    expect(CONFIG_DEFAULTS["telematica.soste.station"].value).toBe('["GLS"]');
  });
});
