import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buchiVerifica, chiusuraVerifica, passoDopoVerifica, rispostaVerifica, type EsitoLavoro, type Letto } from "@/app/(app)/presenze/verifica/sintesi";
import { fraseStatoMese, ultimoSalvato } from "@/app/(app)/presenze/fine-mese/sintesi";
import { statoOreSalvate } from "@/domain/presenze/oreSalvate";
import { fraseTutte, fraseUltimo, ultimoControllo, type EsitoStation } from "@/domain/presenze/zucchettiOps";
import { mancaPerScadenza } from "@/domain/presenze/scadenzeOperations";
import { rispostaOps } from "@/app/(app)/presenze/archivio/sintesi";
import { PASSO, percorsoCostiFineMese, percorsoPresenze } from "@/domain/percorsi/percorso";

const leggi = (p: string) => readFileSync(p, "utf8");
const righe = (daFare: number, chieste: number, ok = 0, sparite = 0) => [["DA_FARE", daFare], ["RICHIESTA", chieste], ["OK", ok], ["RISOLTA", sparite]].flatMap(([stato, n]) => Array.from({ length: n as number }, () => ({ stato: stato as string })));

describe("Verifica tracking: la risposta in testa", () => {
  it("ufficio: quante da chiedere e quante aspettano risposta", () => {
    expect(rispostaVerifica(righe(12, 5, 3), "dicembre 2026", false)).toEqual({ testo: "Dicembre 2026: 12 righe da chiedere alle station, 5 aspettano risposta.", tono: "no", aperte: 17 });
    expect(rispostaVerifica(righe(1, 0), "dicembre 2026", false).testo).toBe("Dicembre 2026: 1 riga da chiedere alle station.");
    expect(rispostaVerifica(righe(0, 1, 2), "dicembre 2026", false)).toEqual({ testo: "Dicembre 2026: niente da chiedere, 1 riga aspetta risposta.", tono: "attesa", aperte: 1 });
    expect(rispostaVerifica(righe(0, 0, 2, 3), "dicembre 2026", false)).toEqual({ testo: "Dicembre 2026: niente di aperto, le 5 richieste sono tutte chiuse.", tono: "ok", aperte: 0 });
  });
  it("operations: con le parole di chi il file lo corregge", () => {
    expect(rispostaVerifica(righe(3, 2), "dicembre 2026", true).testo).toBe("Dicembre 2026: 3 errori da correggere e 2 a cui stai lavorando.");
    expect(rispostaVerifica(righe(0, 2), "dicembre 2026", true).testo).toBe("Dicembre 2026: niente di nuovo da correggere, 2 a cui stai lavorando.");
    expect(rispostaVerifica(righe(0, 0, 1), "dicembre 2026", true).testo).toBe("Dicembre 2026: niente di aperto, l'errore trovato è a posto.");
  });
  it("con zero righe non dice che la verifica non è stata fatta: il sito non lo sa", () => {
    for (const ops of [true, false]) {
      const r = rispostaVerifica([], "dicembre 2026", ops);
      expect(r.tono).toBe("vuoto");
      expect(r.testo).toMatch(/^Per dicembre 2026 non c'è nessun/);
      expect(r.testo).not.toMatch(/ancora|verifica/);
    }
  });
  it("la pagina: niente frase prima della lettura, i bersagli del giro guidato ci sono in ogni stato, i messaggi restano aperti", () => {
    const p = leggi("src/app/(app)/presenze/verifica/VerificaClient.tsx");
    expect(p).toMatch(/lettura === "leggo" && punto !== "non-salvata" \?/);
    expect(p).toMatch(/<section data-tour="ops-verifica"[\s\S]{0,2500}Fai la verifica/);
    expect(p).toMatch(/id="elenco-errori" data-tour="ops-errori"/);
    expect(p).toMatch(/\{righe\.length === 0 && \(\s*<p data-tour="ops-errori"/);
    expect(p).toMatch(/<Esplodi aperto titolo=\{`Messaggi pronti/);
    // sempre in vista fino a che giorno sono arrivati i certificati (titolare 22/12/2026)
    expect(p).toMatch(/riassunto=\{<><b className="text-ink">\{arrivati\}<\/b>/);
  });
});

describe("Verifica tracking: il verde solo se è fatta, salvata e intera", () => {
  const chiudi = (rs: { stato: string }[], esito: EsitoLavoro, buchi: string[] = [], ops = false) =>
    chiusuraVerifica({ risposta: rispostaVerifica(rs, "dicembre 2026", ops), righe: rs.length, esito, buchi, nomeMese: "dicembre 2026", ops });
  it("fatta ma non salvata: mai il verde né il passo dopo, nemmeno con le righe di prima tutte chiuse", () => {
    for (const rs of [[], righe(0, 0, 3), righe(2, 0)]) {
      const c = chiudi(rs, "non-salvata");
      expect(c.finita).toBe(false);
      expect(c.risposta.tono).toBe("attesa");
      expect(c.risposta.testo).toMatch(/^Ho fatto il controllo, ma non so se le righe sono state salvate: rifai la verifica\./);
    }
    expect(chiudi([], "senza-permesso").finita).toBe(false);
    for (const e of ["in-corso", "fermata"] as const) expect(chiudi(righe(0, 0, 3), e).finita).toBe(false);
  });
  it("salvata e intera: finita, e con zero righe lo dice", () => {
    expect(chiudi([], "salvata")).toEqual({ risposta: { testo: "Verifica fatta: per dicembre 2026 nessuna richiesta da fare.", tono: "ok", aperte: 0 }, finita: true, nota: null });
    expect(chiudi(righe(0, 0, 2), "salvata").finita).toBe(true);
    expect(chiudi(righe(1, 0), "salvata").finita).toBe(false);
    // senza una verifica fatta qui non c'è mai il verde: le righe chiuse possono essere di metà mese
    expect(chiudi(righe(0, 0, 2), "mai")).toMatchObject({ finita: false, risposta: { tono: "attesa" }, nota: "Sono le righe già salvate. Per essere sicuro che non ci sia altro, fai la verifica." });
    expect(chiudi([], "mai").finita).toBe(false);
  });
  it("dice fino a che giorno, e un mese finito controllato a metà non è finito", () => {
    const fino = (finoA: string, fineMese: string | null, n = 0) => chiusuraVerifica({ risposta: rispostaVerifica(righe(0, 0, n), "novembre 2026", false), righe: n, esito: "salvata", buchi: [], nomeMese: "novembre 2026", ops: false, finoA, fineMese });
    expect(fino("2026-11-20", null)).toMatchObject({ finita: true, risposta: { testo: "Verifica fatta fino al 20/11: per novembre 2026 nessuna richiesta da fare." } });
    for (const n of [0, 3]) expect(fino("2026-11-15", "2026-11-30", n)).toMatchObject({ finita: false, risposta: { tono: "attesa", testo: "Fino al 15/11 non resta niente da chiedere, ma novembre 2026 è finito: rifai la verifica fino al 30/11." } });
    expect(fino("2026-11-30", "2026-11-30", 3).finita).toBe(true);
  });
  it("il passo della verifica porta il mese, quando si sa", () => {
    expect(PASSO.verifica("2026-12").href).toBe("/presenze/verifica?mese=2026-12");
    for (const f of ["ArchivioClient", "ArchivioOps"]) expect(leggi(`src/app/(app)/presenze/archivio/${f}.tsx`)).not.toMatch(/PASSO\.verifica\(\)|href="\/presenze\/verifica"/);
  });
  it("salvata ma a metà: dice cosa manca e non è finita", () => {
    const manca = ["manca il tracking dei somministrati di DLO5"];
    for (const rs of [[], righe(0, 0, 2)]) expect(chiudi(rs, "salvata", manca, true)).toMatchObject({ finita: false, risposta: { tono: "attesa", testo: "Dove ho potuto controllare non resta niente da correggere, ma il controllo non è completo: manca il tracking dei somministrati di DLO5." } });
    expect(chiudi(righe(2, 0), "salvata", manca)).toMatchObject({ finita: false, risposta: { tono: "no" }, nota: "Il controllo non è completo: manca il tracking dei somministrati di DLO5." });
  });
  it("cosa manca: anche la station di cui non c'è nessun file, e i pacchi di Amazon", () => {
    const l = (station: string, x: Partial<Letto> = {}): Letto => ({ station, sic: true, std: true, amazon: true, pacchiFinoAl: "2026-12-20", ...x });
    expect(buchiVerifica(["DLO5", "DVN1"], [l("DLO5"), l("DVN1")], "2026-12-20")).toEqual([]);
    expect(buchiVerifica(["DLO5", "DVN1"], [l("DVN1")], "2026-12-20")).toEqual(["mancano tutti e due i tracking di DLO5"]);
    expect(buchiVerifica(["DLO5", "DVN1", "DER1"], [l("DLO5", { std: false, amazon: false, pacchiFinoAl: null }), l("DVN1", { sic: false, amazon: false, pacchiFinoAl: null }), l("DER1", { amazon: false, pacchiFinoAl: null })], "2026-12-20"))
      .toEqual(["manca il tracking dei dipendenti di DVN1", "manca il tracking dei somministrati di DLO5", "il confronto con i pacchi di Amazon non si è potuto fare per DER1"]);
    // la domenica chiusa in fondo non conta, due giorni senza pacchi sì
    expect(buchiVerifica(["DER1"], [l("DER1", { pacchiFinoAl: "2026-12-19" })], "2026-12-20")).toEqual([]);
    expect(buchiVerifica(["DER1"], [l("DER1", { pacchiFinoAl: "2026-12-15" })], "2026-12-20")).toEqual(["i pacchi di Amazon arrivano solo fino al 15/12 per DER1"]);
  });
  it("il passo dopo promette solo il mese che la pagina apre", () => {
    expect(passoDopoVerifica("2026-12", "2026-12-23", false)).toEqual({ quando: "Quando il mese è finito", passo: { titolo: "Fai il controllo di fine mese con Zucchetti", href: "/presenze/fine-mese" } });
    expect(passoDopoVerifica("2026-11", "2026-12-23", false)).toEqual({ quando: "Il passo dopo", passo: PASSO.fineMese("2026-11") });
    expect(passoDopoVerifica("2026-12", "2027-01-02", false)?.passo).toEqual(PASSO.fineMese("2026-12"));
    expect(passoDopoVerifica("2026-10", "2026-12-23", false)).toBeNull();
    expect(passoDopoVerifica("2026-12", "2026-12-23", true)?.quando).toBe("Quando il mese è finito");
    expect(passoDopoVerifica("2026-11", "2026-12-23", true)).toMatchObject({ quando: "Il passo dopo", passo: { titolo: "Controllo Zucchetti" } });
    expect(passoDopoVerifica("2026-10", "2026-12-23", true)).toBeNull();
  });
  it("la pagina: «salvata» si scrive solo dopo la risposta del sito", () => {
    const p = leggi("src/app/(app)/presenze/verifica/VerificaClient.tsx");
    expect(p).toMatch(/await sincronizzaRichieste\([^\n]*\n\s*arrivata = "salvata";/);
    expect(p.match(/arrivata = "salvata"/g)).toHaveLength(1);
    expect(p).toContain("finally { setPunto(arrivata);");
  });
});

describe("Fine mese dell'ufficio: prima di premere", () => {
  const ST = ["DER1", "DER2"];
  const tutte = ST.flatMap((station) => ["SIC", "STD"].map((gruppo) => ({ station, gruppo })));
  it("quante combinazioni di ore sono salvate e quali mancano; righe di altre station non contano", () => {
    expect(statoOreSalvate(tutte, ST)).toEqual({ fatte: 4, su: 4, mancano: [] });
    expect(statoOreSalvate([...tutte.slice(0, 3), { station: "GLS", gruppo: "SIC" }], ST)).toEqual({ fatte: 3, su: 4, mancano: ["DER2 STD"] });
  });
  it("controllo salvato e ore salvate sono due cose, e si dicono tutte e due", () => {
    const f = (ultimo: string | null | undefined, salvate: typeof tutte | null) => fraseStatoMese({ nomeMese: "novembre 2026", ultimo, ore: salvate && statoOreSalvate(salvate, ST) });
    expect(f(null, [])).toBe("Novembre 2026 non è ancora stato controllato.");
    expect(f("2/12/2026", tutte)).toBe("Novembre 2026: l'ultimo controllo salvato è del 2/12/2026. Le ore per Buste paga sono salvate per tutte le station.");
    // com'era andato quel controllo: solo le righe trovate e quante restano, mai «tornava tutto»
    const con = (nAlert: number, aperti: number) => fraseStatoMese({ nomeMese: "novembre 2026", ultimo: "2/12/2026", trovate: { nAlert, aperti }, ore: null });
    expect(con(60, 3)).toBe("Novembre 2026: l'ultimo controllo salvato è del 2/12/2026 e aveva trovato 60 righe da guardare, 3 ancora aperte.");
    expect(con(60, 0)).toContain("60 righe da guardare, tutte chiuse."); expect(con(0, 0)).toContain("non aveva trovato righe da guardare.");
    expect(f(null, tutte.slice(1))).toBe("Per novembre 2026 non c'è ancora un controllo salvato. Le ore per Buste paga non sono salvate per tutti: manca DER1 dipendenti.");
    expect(f("2/12/2026", [])).toContain("non sono salvate per nessuna station");
    // quello che non si sa non si dice
    expect(f(null, null)).toBe("Per novembre 2026 non c'è ancora un controllo salvato.");
    expect(f(undefined, null)).toBeNull();
  });
  it("il controllo salvato si cerca tra gli ultimi letti: un mese più vecchio di quelli non è «mai controllato»", () => {
    const runs = [{ a: "2026-11-30", eseguitoIl: "2026-12-02T09:00:00Z" }, { a: "2026-11-30", eseguitoIl: "2026-12-03T09:00:00Z" }, { a: "2026-10-31", eseguitoIl: "2026-11-02T09:00:00Z" }];
    expect(ultimoSalvato(runs, "2026-11")).toBe("2026-12-03T09:00:00Z");
    expect(ultimoSalvato(runs, "2026-09")).toBeNull();
    expect(ultimoSalvato(runs, "2026-09", 3)).toBeUndefined();
  });
  it("la risposta è quella degli operations, con «tutte le station» e non «le tue»", () => {
    const r = (station: string, torna: boolean | null) => ({ station, torna }) as EsitoStation;
    expect(fraseTutte([r("DER1", true), r("DER2", true)], "novembre 2026", "in tutte le station").testo).toBe("Sì: per novembre 2026 torna tutto, in tutte le station.");
    expect(fraseTutte([r("DER1", true), r("DER2", true)], "novembre 2026").testo).toBe("Sì: per novembre 2026 torna tutto, in tutte le tue station.");
  });
  it("la pagina: il monte ore da chiudere prima dell'invio non sta in una sezione chiusa, e il conto si salva comunque", () => {
    const client = leggi("src/app/(app)/presenze/fine-mese/FineMeseClient.tsx"), mog = leggi("src/app/(app)/presenze/BloccoMog.tsx");
    expect(client).toContain('"in tutte le station"');
    expect(client).toContain("Questo controllo non è ancora salvato");
    expect(client).not.toMatch(/<Esplodi[^>]*>\s*(<[^E][^>]*>\s*)*<BloccoMog/);
    // #mog-prima è fuori dalla sezione che si apre, che contiene solo le tabelle complete
    expect(mog.indexOf('id="mog-prima"')).toBeLessThan(mog.indexOf('<Esplodi dentro id="mog-tabella"'));
    expect(mog).toMatch(/id="mog-tabella"[^\n]*>\{tutti\}<\/Esplodi>/);
    expect(mog.slice(mog.indexOf("const tutti = ("), mog.indexOf("  return (\n    <section"))).not.toContain("mog-prima");
  });
});

describe("operations: l'ultimo controllo con Zucchetti dal registro", () => {
  const riga = (il: string, stations: unknown, mese = "2026-11") => ({ il, meta: { mese, stations } });
  const REG = [
    riga("2026-12-05T08:00:00Z", [{ station: "DLO2", torna: false, giorniDiversi: 9 }]), // di un altro: non si vede
    { il: "2026-12-04T08:00:00Z", meta: null }, riga("2026-12-04T07:00:00Z", "scritta male"),
    riga("2026-12-02T08:00:00Z", [{ station: "DER1", torna: false }, { station: "DER2", torna: null }, { station: "DLO2", torna: true }]),
    riga("2026-12-01T08:00:00Z", [{ station: "DER1", torna: true }]),
  ];
  it("solo le sue station, la riga più recente che le riguarda", () => {
    const u = ultimoControllo(REG, ["DER1", "DER2"])!;
    expect(u).toEqual({ il: "2026-12-02T08:00:00Z", mese: "2026-11", righe: [{ station: "DER1", torna: false }, { station: "DER2", torna: null }], fuori: [] });
    expect(JSON.stringify(u)).not.toContain("DLO2");
    expect(ultimoControllo(REG, ["DVN1"])).toBeNull();
    expect(fraseUltimo(u, "2/12", "novembre 2026")).toBe("Ultimo controllo: il 2/12, per novembre 2026. Non tornava in DER1; per DER2 mancava un file.");
  });
  it("tornava tutto, e le station che quel controllo non guardava si dicono", () => {
    const u = ultimoControllo(REG.slice(4), ["DER1", "DER2"])!;
    expect(fraseUltimo(u, "1/12", "novembre 2026")).toBe("Ultimo controllo: il 1/12, per novembre 2026. Tornava tutto in DER1. DER2 non era compresa.");
    expect(fraseUltimo({ ...u, fuori: [] }, "1/12", "novembre 2026")).toBe("Ultimo controllo: il 1/12, per novembre 2026. Tornava tutto.");
  });
  it("la lettura è sul server, filtrata con le sue station, e non chiede chi l'ha fatto", () => {
    const lib = leggi("src/lib/presenze/ultimoZucchetti.ts");
    expect(lib).toMatch(/^import "server-only";/);
    expect(lib).toContain("select: { createdAt: true, meta: true }");
    expect(leggi("src/app/(app)/presenze/fine-mese/page.tsx")).toMatch(/const mie = stationsOperations\(user\.stazioni\), u = await ultimoControlloZucchetti\(mie\)/);
  });
});

describe("letture che non riescono e frasi che invecchiano", () => {
  it("fine mese: esecuzioni non lette non sono «nessun controllo salvato»", () => {
    expect(leggi("src/app/(app)/presenze/dati.ts").split("export async function esecuzioni")[1]).toMatch(/catch \{\s*return null;/);
    expect(leggi("src/app/(app)/presenze/fine-mese/FineMeseClient.tsx")).toContain("runs ? ultimoSalvato(runs, mese) : undefined");
  });
  it("operations: dopo un controllo la frase è quella del controllo appena fatto", () => {
    const p = leggi("src/app/(app)/presenze/fine-mese/FineMeseOps.tsx");
    expect(p).toContain("setFatto(fraseUltimo(");
    expect(p).toContain("{fatto ?? ultimo}");
  });
});

describe("operations: cosa manca per la scadenza più vicina", () => {
  const FINE = { tipo: "FINE" as const, giorno: "2027-01-01", mese: "2026-12" }, ST = ["DER1"];
  const f = (cosa: "SIC" | "STD" | "ZUCCHETTI") => ({ station: "DER1", cosa });
  it("non ripete quello che la pagina dice già per lo stesso mese, e lo Zucchetti manca solo a mese finito", () => {
    expect(mancaPerScadenza(FINE, ST, [f("SIC")], { mese: "2026-12", file: [f("STD")] }, "2026-12-29")).toEqual([]);
    expect(mancaPerScadenza(FINE, ST, [f("SIC")], { mese: "2026-12", file: [f("STD")] }, "2027-01-01")).toEqual([f("ZUCCHETTI")]);
  });
  it("se la pagina guarda un altro mese lo dice tutto", () => {
    expect(mancaPerScadenza(FINE, ST, [f("SIC")], { mese: "2026-11", file: [f("STD")] }, "2026-12-29")).toEqual([f("STD")]);
    expect(mancaPerScadenza(FINE, ST, [f("SIC"), f("STD"), f("ZUCCHETTI")], { mese: "2026-11", file: [] }, "2027-01-01")).toEqual([]);
  });
});

describe("operations: la testa dell'Archivio", () => {
  const f = (station: string, cosa: "SIC" | "STD" | "ZUCCHETTI") => ({ station, cosa }), DUE = [f("DER1", "SIC"), f("DER1", "STD")];
  it("a mese finito dice anche a chi manca l'export Zucchetti; a mese aperto no", () => {
    expect(rispostaOps(["DER1"], DUE, true)).toEqual({ mancano: [], senzaZucchetti: ["DER1"], zucchetti: "Per il controllo con Zucchetti manca ancora l'export di DER1." });
    expect(rispostaOps(["DER1"], DUE, false)).toEqual({ mancano: [], senzaZucchetti: [], zucchetti: null });
    expect(rispostaOps(["DER1", "DER2"], [...DUE, f("DER1", "ZUCCHETTI")], true)).toMatchObject({ mancano: [f("DER2", "SIC"), f("DER2", "STD")], senzaZucchetti: ["DER2"] });
  });
  it("quello che la testa ha già detto non si ripete nella scadenza", () => {
    expect(mancaPerScadenza({ tipo: "FINE", giorno: "2027-01-01", mese: "2026-12" }, ["DER1"], DUE, { mese: "2026-12", file: [f("DER1", "ZUCCHETTI")] }, "2027-01-01")).toEqual([]);
  });
});

describe("il passo dopo, sotto l'esito", () => {
  it("ha le stesse parole e lo stesso indirizzo del percorso in testa", () => {
    const presenze = percorsoPresenze({ mese: "2026-11", stations: ["DER1"], file: [], verifiche: { stations: [], ultima: null, finoA: "2026-11-30" }, richiesteAperte: [], meseFine: "2026-11", oreSalvate: { fatte: 0, su: 2, mancano: ["DER1 SIC", "DER1 STD"] }, zucchettiSalvato: false });
    const costi = percorsoCostiFineMese({ mese: "2026-11", oggi: "2026-12-05", anagraficaEtaMesi: 1, aditMesePrec: true, mogVersione: null, stimaStd: false, stimaSic: false });
    expect(presenze.passi.find((x) => x.id === "fine-mese")).toMatchObject(PASSO.fineMese("2026-11"));
    expect(costi.passi.find((x) => x.id === "stima-std")).toMatchObject(PASSO.stimaCosti("2026-11"));
  });
  it("i costi si propongono solo a chi può calcolarli e può aprire la pagina", () => {
    expect(leggi("src/app/(app)/presenze/fine-mese/page.tsx")).toContain('costi={can(user, "costi.run") && puoAprire(user, "/costi/fine-mese")}');
    expect(leggi("src/app/(app)/personale-assenze/certificati/CaricaRegistro.tsx")).toContain("passo={PASSO.verifica()}");
  });
});

describe("tracking caricati dai Costi", () => {
  it("le due pagine mandano le impronte dei file appena trascinati, dicono i rifiutati e dove vanno davvero", () => {
    for (const p of ["src/app/(app)/costi/fine-mese/FineMeseClient.tsx", "src/app/(app)/costi/meta-mese/MetaMeseClient.tsx"]) {
      const t = leggi(p);
      expect(t, p).toContain("aggiorna(true, letti.map((x) => x.hash))");
      expect(t, p).toContain("FILE_RIFIUTATO");
      expect(t, p).toContain("anche sul sito, come in Presenze");
      expect(t, p).toMatch(/suSito \?/);
    }
  });
  it("in Metà mese all'archivio dei file va solo il file presenze GLS, e la zona tiene il suo titolo", () => {
    const t = leggi("src/app/(app)/costi/meta-mese/MetaMeseClient.tsx");
    expect(t).toContain('const ZONA = "Tracking del mese e presenze GLS"');
    expect(t).toContain('condividi="a-parte" titolo={ZONA}');
    expect(t).toMatch(/condividi\(fileGls, \{ sezione: ZONA/);
    expect(leggi("src/components/Dropzone.tsx")).toContain('sulSito && condividi !== "a-parte" && files.length');
  });
});
