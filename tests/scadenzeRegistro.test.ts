import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CASELLE_GLS, DOMINIO, cellaFileGls, cellaGiorni, cellaMese, fraseMese, hrefBuco, nonLettiInParole, quantiCiechi, scadenzaBreve, statoArrivo, type Cella, type IdDominio, type RigaRegistro } from "@/domain/completezza";
import { CASELLE, DA_QUANDO_GLS, caselleDeiGiorni, chiaveAssente, dovutoFinoGls, dovutoIlGls, giorniAttesi, type Casella } from "@/domain/gls/fileGls";
import { unaVocePerBuco } from "@/domain/coda";
import { rigaDati } from "@/app/(app)/cruscotto/sintesi";
import { sintesiFile, sintesiRegistro, statoDi } from "@/app/(app)/caricamenti/sintesi";

/** Titolare 24/12/2026: «in ritardo» ha una regola sola, e i file di GLS entrano nel registro di completezza. Dati inventati. */
const riga = (dominio: IdDominio, station: string, celle: Record<string, Cella>): RigaRegistro => ({ dominio, station, celle, mancaDal: null, mai: false });
const NATALE = new Set(["2030-12-25", "2030-12-26", "2031-01-01", "2031-01-06"]);

describe("file di GLS: tre giorni lavorativi, da lunedì a sabato senza i festivi", () => {
  it("il lunedì è dovuto giovedì; domenica e festivi non contano, il sabato sì", () => {
    expect(dovutoIlGls("2030-12-02", NATALE)).toBe("2030-12-05"); // lunedì → giovedì
    expect(dovutoIlGls("2030-12-06", NATALE)).toBe("2030-12-10"); // venerdì → sabato, lunedì, martedì
    expect(dovutoIlGls("2030-12-24", NATALE)).toBe("2030-12-30"); // Natale, Santo Stefano e domenica saltati
    expect(dovutoFinoGls("2030-12-05", NATALE)).toBe("2030-12-02");
    expect(dovutoFinoGls("2030-12-08", NATALE)).toBe("2030-12-05"); // domenica
    expect(dovutoFinoGls("2031-01-02", NATALE)).toBe("2030-12-28"); // 31, 30 e sabato 28
  });
  /** le caselle fino a ieri: tutte piene tranne `senza` (chiavi giorno|tipo) */
  const caselle = (mesi: string[], oggi: string, senza: string[] = [], assenti: string[] = [], conFile: string[] = []) => {
    const giorni = mesi.flatMap((m) => giorniAttesi(m, oggi, new Set(conFile), NATALE));
    const presenti = Object.fromEntries(CASELLE.map((c) => [c, new Set(giorni.filter((g) => !senza.includes(chiaveAssente(g, c))))])) as unknown as Record<Casella, Set<string>>;
    return caselleDeiGiorni(giorni, presenti, new Set(assenti));
  };
  const file = (oggi: string, g: ReturnType<typeof caselle>, mese = "2030-12") => cellaFileGls(mese, oggi, g, CASELLE_GLS["file-gls"], NATALE);
  const mandati = (oggi: string, g: ReturnType<typeof caselle>, mese = "2030-12") => cellaFileGls(mese, oggi, g, CASELLE_GLS["mandati-gls"], NATALE);

  it("si conta solo dal 1° dicembre 2026: lo storico non è un buco", () => {
    expect(DA_QUANDO_GLS).toBe("2026-12-01");
    expect(cellaFileGls("2026-11", "2026-12-24", [], CASELLE_GLS["file-gls"], NATALE).stato).toBe("prima");
  });
  it("un file che manca da ieri è ancora in regola; dopo tre giorni lavorativi manca, e solo nel suo dato", () => {
    const senza = [chiaveAssente("2030-12-10", "CONSEGNE")];
    expect(file("2030-12-12", caselle(["2030-12"], "2030-12-12", senza))).toMatchObject({ stato: "parziale", finoAl: "2030-12-09" });
    const c = file("2030-12-13", caselle(["2030-12"], "2030-12-13", senza));
    expect(c).toMatchObject({ stato: "mancante", finoAl: "2030-12-09", dovutoIl: "2030-12-13", nota: "manca un file, del 10/12/2030: consegne" });
    expect(c.perFile).toEqual({ CONSEGNE: { dal: "2030-12-10", giorni: 1, buco: false } });
    expect(mandati("2030-12-13", caselle(["2030-12"], "2030-12-13", senza)).stato).toBe("parziale");
  });
  it("sabato senza stampe, «non c'è» e festivi non sono buchi", () => {
    const sabato = "2030-12-07", stampe = ["CONSEGNE", "RITIRI_ORARIO", "RITIRI_PANNELLO"].map((t) => chiaveAssente(sabato, t));
    expect(file("2030-12-20", caselle(["2030-12"], "2030-12-20", stampe, [], [sabato])).stato).toBe("parziale");
    const buco = chiaveAssente("2030-12-10", "CONSEGNE");
    expect(file("2030-12-20", caselle(["2030-12"], "2030-12-20", [buco], [buco])).stato).toBe("parziale");
  });
  it("mese finito e completo = c'è; mese appena cominciato = non ancora dovuto", () => {
    const g = caselle(["2030-12", "2031-01"], "2031-01-08");
    expect(file("2031-01-08", g).stato).toBe("ok");
    const due = caselle(["2030-12", "2031-01"], "2031-01-03");
    expect(file("2031-01-03", due, "2031-01").stato).toBe("atteso");
  });
  it("tanti giorni senza file sono una cella sola, quindi una voce sola nelle Decisioni", () => {
    const senza = ["2030-12-03", "2030-12-04", "2030-12-05"].flatMap((d) => [chiaveAssente(d, "LOG_GIORNALIERO"), chiaveAssente(d, "CONSEGNE")]);
    const c = file("2030-12-12", caselle(["2030-12"], "2030-12-12", senza));
    expect(c.nota).toBe("mancano 6 file in 3 giorni, dal 03/12/2030: consegne, log giornaliero");
    expect(unaVocePerBuco([], [{ dominio: "file-gls", mese: "2030-12" }]).buchi).toHaveLength(1);
  });
  it("in Caricamenti ogni file ha il suo stato: indietro se manca l'ultimo giorno dovuto, solo una nota se il buco è più vecchio", () => {
    const senza = [chiaveAssente("2030-12-04", "CONSEGNE"), chiaveAssente("2030-12-10", "LOG_GIORNALIERO"), chiaveAssente("2030-12-11", "LOG_GIORNALIERO")];
    const righe = [riga("file-gls", "GLS", { "2030-12": file("2030-12-14", caselle(["2030-12"], "2030-12-14", senza)) })];
    expect(statoArrivo(righe, ["file-gls"], "2030-12-14", "LOG_GIORNALIERO")).toEqual({ indietro: true, nota: "mancano 2 giorni, dal 10/12/2030" });
    expect(statoArrivo(righe, ["file-gls"], "2030-12-14", "CONSEGNE")).toMatchObject({ indietro: false, nota: expect.stringContaining("prima manca qualcosa") });
    expect(statoArrivo(righe, ["file-gls"], "2030-12-14", "RITIRI_ORARIO")).toEqual({ indietro: false, nota: null });
  });
  it("un mandato che manca in mezzo, con gli altri arrivati, non fa del mandato un file indietro", () => {
    const con = (senza: string[]) => [riga("mandati-gls", "GLS", { "2030-12": mandati("2030-12-14", caselle(["2030-12"], "2030-12-14", senza)) })];
    // con la casella (Caricamenti) e senza (chi guarda il dato intero) la risposta è la stessa
    for (const casella of ["MANDATO", undefined] as const) {
      expect(statoArrivo(con([chiaveAssente("2030-12-04", "MANDATO")]), ["mandati-gls"], "2030-12-14", casella)).toMatchObject({ indietro: false, nota: expect.stringContaining("prima manca qualcosa") });
      expect(statoArrivo(con([chiaveAssente("2030-12-11", "MANDATO")]), ["mandati-gls"], "2030-12-14", casella)!.indietro).toBe(true);
    }
    // più file mancanti: basta che uno sia indietro perché il dato intero lo sia
    const c = file("2030-12-14", caselle(["2030-12"], "2030-12-14", [chiaveAssente("2030-12-04", "CONSEGNE"), chiaveAssente("2030-12-11", "LOG_GIORNALIERO")]));
    expect(c.buco).toBeUndefined();
    expect(readFileSync("src/lib/caricamenti.ts", "utf8")).toMatch(/id: "mandato-gls"[^\n]*casella: "MANDATO"/);
  });
  it("il collegamento apre File GLS sul mese che manca", () => {
    for (const id of ["mandati-gls", "file-gls"] as const) expect(hrefBuco(id, "2026-12")).toBe("/gls/file?mese=2026-12#manca");
    expect(readFileSync("src/app/(app)/gls/file/page.tsx", "utf8")).toContain("sp.mese");
  });
});

describe("«è in ritardo»: solo l'ultimo periodo dovuto, con le scadenze del registro", () => {
  const OGGI = "2030-12-24", fatt = DOMINIO.fatturato;
  const fatture = (st: string, nov: string | null, dic: string | null) => riga("fatturato", st, { "2030-11": cellaGiorni(fatt, "2030-11", OGGI, nov), "2030-12": cellaGiorni(fatt, "2030-12", OGGI, dic) });
  it("basta una station in ritardo, e la nota dice quale e da quando", () => {
    expect(statoArrivo([fatture("AA1", "2030-11-30", "2030-12-20"), fatture("BB2", "2030-11-30", "2030-12-05")], ["fatturato"], OGGI)).toEqual({ indietro: true, nota: "manca dal 06/12/2030 per BB2" });
    expect(statoArrivo([fatture("AA1", "2030-11-28", null), fatture("BB2", "2030-11-28", null)], ["fatturato"], OGGI)!.nota).toBe("manca dal 29/11/2030 in tutte le station");
  });
  it("un buco vecchio non fa di un file un file indietro, ma si dice", () => {
    const a = statoArrivo([fatture("AA1", "2030-11-10", "2030-12-20")], ["fatturato"], OGGI)!;
    expect(a.indietro).toBe(false);
    expect(a.nota).toContain("Cosa c'è e cosa manca");
    // telematica: un giorno saltato in mezzo, ma l'ultimo giorno dovuto c'è
    const tele = DOMINIO.telematica, c = (ha: string[]) => riga("telematica", "tutte", { "2030-12": cellaGiorni(tele, "2030-12", OGGI, "2030-12-04", { ha: new Set(ha) }) });
    expect(statoArrivo([c(["2030-12-22"])], ["telematica"], OGGI)!.indietro).toBe(false);
    expect(statoArrivo([c(["2030-12-20"])], ["telematica"], OGGI)).toEqual({ indietro: true, nota: "manca dal 05/12/2030" });
  });
  it("Q8: una station senza rifornimenti negli ultimi giorni non è un file che manca, se le altre arrivano in fondo", () => {
    const o = "2031-02-10", q8 = (st: string, gen: string | null, dic = "2030-12-31") => riga("carburante", st, { "2030-12": cellaGiorni(DOMINIO.carburante, "2030-12", o, dic, { dopo: !!gen }), "2031-01": cellaGiorni(DOMINIO.carburante, "2031-01", o, gen), "2031-02": cellaGiorni(DOMINIO.carburante, "2031-02", o, null) });
    const di = (...r: RigaRegistro[]) => statoArrivo(r, ["carburante"], o)!;
    expect(di(q8("AA1", "2031-01-31"), q8("GLS", "2031-01-30"))).toEqual({ indietro: false, nota: "il file c'è tutto: l'ultimo rifornimento di GLS è del 30/01/2031" });
    // anche se l'ultimo giorno del mese non ha fatto rifornimento nessuno
    expect(di(q8("AA1", "2031-01-29"), q8("GLS", "2031-01-20")).indietro).toBe(false);
    // il file si ferma tre giorni prima della fine: manca per tutte
    expect(di(q8("AA1", "2031-01-28"), q8("GLS", "2031-01-20"))).toEqual({ indietro: true, nota: "manca dal 29/01/2031 per AA1; manca dal 21/01/2031 per GLS" });
    // nel mese dovuto quella station non ha nessun rifornimento
    expect(di(q8("AA1", "2031-01-31"), q8("GLS", null))).toEqual({ indietro: true, nota: "manca dal 01/01/2031 per GLS" });
  });
  it("il tracking guarda dipendenti e somministrati; il mese in corso non è ancora dovuto", () => {
    const t = (id: "presenze-sic" | "presenze-std", st: string, nov: boolean) => riga(id, st, { "2030-10": cellaMese(DOMINIO[id], "2030-10", OGGI, true), "2030-11": cellaMese(DOMINIO[id], "2030-11", OGGI, nov), "2030-12": cellaMese(DOMINIO[id], "2030-12", OGGI, false, { fileCaricato: true }) });
    const dati = ["presenze-sic", "presenze-std"] as const;
    expect(statoArrivo([t("presenze-sic", "AA1", true), t("presenze-std", "AA1", true)], [...dati], OGGI)).toEqual({ indietro: false, nota: null });
    expect(statoArrivo([t("presenze-sic", "AA1", true), t("presenze-std", "AA1", false), t("presenze-std", "BB2", true)], [...dati], OGGI)).toEqual({ indietro: true, nota: "somministrati: manca novembre 2030 per AA1" });
  });
  it("un dato che il registro non ha non è «a posto»: non si può dire", () => {
    expect(statoArrivo([], ["adit"], OGGI)).toBeNull();
  });
  it("il Report ore di Adecco ha la stessa scadenza dell'ADIT", () => {
    for (const m of ["2030-10", "2030-11"]) expect(DOMINIO["ore-adecco"].scadenza!(m)).toBe(DOMINIO.adit.scadenza!(m));
    expect(cellaMese(DOMINIO["ore-adecco"], "2030-10", "2030-12-06", false).stato).toBe("mancante");
  });
  it("la scadenza si dice in poche parole", () => {
    expect((["fatturato", "carburante", "buste-std", "file-gls", "ore-adecco", "certificati", "presenze-sic"] as const).map(scadenzaBreve)).toEqual(["ogni giorno entro 7 giorni", "tutto il mese entro il 7 del mese dopo", "entro il 27 del mese dopo", "ogni giorno entro 3 giorni lavorativi", "entro 5 settimane dalla fine del mese", "ogni giorno entro 8 giorni", "entro il 5 del mese dopo"]);
  });
});

describe("un registro letto a metà non dice «ci sono tutti»", () => {
  const ok: Cella = { stato: "ok", finoAl: null, scadenza: "2031-01-05", nota: "c'è" }, no: Cella = { ...ok, stato: "mancante" };
  const righe = [riga("fatturato", "AA1", { "2030-12": ok })], GLS: IdDominio[] = ["mandati-gls", "file-gls"];
  it("i dati non letti si dicono per nome, e lo zero non si sa", () => {
    expect(nonLettiInParole([])).toBeNull();
    expect(nonLettiInParole(GLS)).toBe("Mandati GLS e File del giorno di GLS");
    expect(nonLettiInParole(GLS, ["fatturato"])).toBeNull();
    expect(quantiCiechi({ righe, nonLetti: [] })).toBe(0);
    expect(quantiCiechi({ righe, nonLetti: GLS })).toBeNull();
    expect(quantiCiechi({ righe: [riga("fatturato", "AA1", { "2030-12": no })], nonLetti: GLS })).toBe(1);
    expect(sintesiRegistro(righe, "2030-12", GLS).perGruppo.map((g) => g.nonLetti)).toEqual([0, 2, 0]);
  });
  it("un file non controllato non conta né tra gli indietro né tra quelli a posto", () => {
    const boh = { gruppo: "Soldi", stato: "ok", nonControllato: true } as const;
    expect(statoDi(boh)).toBe("dubbio");
    expect(sintesiFile([boh, { gruppo: "Soldi", stato: "ok" }])).toMatchObject({ conScadenza: 2, ok: 1, indietro: 0, mai: 0, dubbio: 1 });
  });
  it("Cruscotto: «in regola» solo se si è letto tutto", () => {
    const DUE = "novembre e dicembre";
    expect(rigaDati([], null, DUE)).toEqual({ testo: "Dati: non riesco a leggere se manca qualcosa, ricarica la pagina", tono: "warn" });
    expect(rigaDati([], [], DUE)).toEqual({ testo: "Dati di Amazon di novembre e dicembre: a posto", tono: "ok" });
    expect(rigaDati([], GLS, DUE)).toEqual({ testo: "Dati: non so dire se manca qualcosa, adesso non riesco a leggere Mandati GLS e File del giorno di GLS", tono: "warn" });
    expect(rigaDati([{ stato: "mancante" }, { stato: "atteso" }], GLS, DUE)).toMatchObject({ testo: expect.stringContaining("Manca un dato di novembre e dicembre che doveva già esserci"), tono: "danger" });
    expect(rigaDati([{ stato: "atteso" }], [], DUE)).toMatchObject({ tono: "warn" });
  });
  it("registro e semafori letti a metà non restano un'ora in cache", () => {
    for (const f of ["completezza", "semafori"]) { const t = readFileSync(`src/lib/${f}.ts`, "utf8"); expect(t, f).toContain("tieniSeCompleto(["); expect(t, f).not.toContain("unstable_cache"); }
  });
});

describe("una regola sola nel codice", () => {
  const s = readFileSync("src/lib/caricamenti.ts", "utf8"), con = s.slice(s.indexOf("export async function caricamenti("), s.indexOf("export async function caricamentiSenzaScadenza"));
  it("i file con un dato nel registro non hanno più una tolleranza loro; il registro lo passa chi chiama", () => {
    for (const id of ["buste-sic", "buste-std", "certificati-malattia", "ore-adecco", "tracking", "payroll", "adit", "consuntivo", "fatture", "portale-amazon", "mandato-gls", "harmony", "q8", "telepass", "telematica"]) expect(con, id).toMatch(new RegExp(`id: "${id}"[^\\n]*dati: \\["`));
    // i file trascinati in Presenze sono un'altra cosa dal tracking salvato con Fine mese
    expect(con).toMatch(/id: "presenze"[^\n]*tolleranza: 21/);
    expect(s).not.toContain("registroCompletezza(");
    expect(readFileSync("src/lib/completezza.ts", "utf8")).not.toContain("caricamenti\"");
  });
  it("le tabelle nuove cambiano la versione dei dati", () => {
    const v = readFileSync("src/lib/versioneDati.ts", "utf8");
    for (const t of ["MandatoFile", "GlsFile", "GlsFileAssente", "AdeccoOreGiorno"]) expect(v).toContain(`"${t}"`);
  });
  it("gli avvisi dei mesi di Amazon non nominano i file di GLS", () => {
    for (const p of ["cruscotto", "conto-economico", "fatture-amazon/rimborsi", "fatture-amazon/carburante"]) expect(readFileSync(`src/app/(app)/${p}/page.tsx`, "utf8"), p).not.toMatch(/"(mandati|file)-gls"/);
    const g = riga("file-gls", "GLS", { "2030-12": { stato: "mancante", finoAl: null, scadenza: "2031-01-03", nota: "" } });
    expect(fraseMese([g], "2030-12", ["fatturato", "carburante"])).toEqual([]);
  });
});
