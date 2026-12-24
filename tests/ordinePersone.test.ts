import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dopoLeBuste, mesiPerGrafico, riferimento, vociInTesta } from "../src/app/(app)/personale-buste/sintesi";
import { diChi } from "../src/app/(app)/personale-assenze/sintesi";
import { rispostaPersone } from "../src/app/(app)/personale-fabbisogno/sintesi";
import { mancanoDs, type RigaFabbisogno } from "@/domain/personale/fabbisogno";
import { inForzaScheda } from "@/domain/personale/schedaHr";
import type { Cella, RigaRegistro, StatoCella } from "@/domain/completezza";
import { DESTINAZIONI } from "@/domain/riconosciFile";

// dati inventati
const pagina = (f: string) => readFileSync(`src/app/(app)/${f}`, "utf8");
const riga = (settimana: string, x: Partial<RigaFabbisogno & { allarme: boolean }>) => ({ settimana, rotte: 100, necessari: 50, disponibili: 50, mancano: 0, mancanoConRinnovi: 0, escono: 0, daRinnovare: 0, rinnoviNecessari: 0, stdInScadenza: 0, allarme: false, ...x });

describe("Persone per le rotte: la risposta in testa", () => {
  it("una station: vale la settimana in allarme peggiore, arrotondata in su; senza rotte previste il dato manca", () => {
    expect(mancanoDs([riga("2027-01-03", { mancanoConRinnovi: 4.2, allarme: true }), riga("2027-01-10", { mancanoConRinnovi: 6.1, allarme: true, rinnoviNecessari: 2 }), riga("2027-01-17", { mancanoConRinnovi: 2 })])).toMatchObject({ settimana: "2027-01-10", mancano: 7, allarme: true, rinnovi: 2 });
    expect(mancanoDs([riga("2027-01-03", { mancanoConRinnovi: 2 })]).mancano).toBe(0);
    expect(mancanoDs([riga("2027-01-03", { rotte: 0 })]).mancano).toBeNull();
    expect(mancanoDs([]).mancano).toBeNull();
  });
  const st = (ds: string, mancano: number | null, rinnovi = 0, settimana: string | null = "2027-01-10") => ({ ds, mancano, rinnovi, settimana });
  it("No, con quante persone e dove", () => {
    const r = rispostaPersone([st("AA1", 3), st("BB2", 7), st("CC3", 0)]);
    expect(r).toMatchObject({ stato: "no", mancano: 10 });
    expect(r.testo).toBe("mancano 10 persone in 2 station, anche rinnovando tutti i contratti in scadenza. Il buco più grande è a BB2: 7 persone nella settimana dal 10/01.");
    expect(rispostaPersone([st("AA1", 1)]).testo).toBe("manca 1 persona a AA1 nella settimana dal 10/01, anche rinnovando tutti i contratti in scadenza.");
  });
  it("«Sì» da solo solo quando non serve nemmeno un rinnovo", () => {
    expect(rispostaPersone([st("AA1", 0, 2), st("BB2", 0, 3)])).toMatchObject({ stato: "rinnovi", parola: "Sì, ma solo se rinnovi", rinnovi: 5 });
    expect(rispostaPersone([st("AA1", 0, 1)]).testo).toContain("almeno 1 contratto di");
    expect(rispostaPersone([st("AA1", 0)]).stato).toBe("si");
  });
  it("una station senza dato si dice; se mancano tutte non si risponde", () => {
    expect(rispostaPersone([st("AA1", 0), st("BB2", null), st("CC3", null)]).nota).toBe("Di BB2 e CC3 non so dirlo: mi mancano le rotte previste o quelle fatte.");
    expect(rispostaPersone([st("AA1", null)])).toMatchObject({ stato: "non-so", mancano: null });
  });
  it("la panoramica e «In breve» usano la stessa regola, e gli id della pagina restano", () => {
    expect(readFileSync("src/lib/panoramica.ts", "utf8")).toContain("...mancanoDs(d.righe)");
    const p = pagina("personale-fabbisogno/page.tsx");
    for (const id of ["tabella", "backtest"]) { expect(p).toContain(`<Esplodi id="${id}"`); expect(p).toContain(`href="#${id}"`); }
    expect(p.replace(/id="backtest"|#backtest|d\.backtest|mesiBacktest/g, "")).not.toMatch(/backtest|falsi allarmi/i);
  });
});

describe("Assenze: di chi e di che periodo parlano le frasi in testa", () => {
  it("dice persone e periodo", () => {
    expect(diChi("TOTALE", ["2026-02", "2026-03", "2026-10"])).toBe("dipendenti e somministrati insieme, da febbraio a ottobre 2026");
    expect(diChi("STD", ["2026-10"])).toBe("solo i somministrati (STD), ottobre 2026");
    expect(diChi("SIC", ["2026-12", "2027-01"], true)).toBe("autisti GLS, da dicembre 2026 a gennaio 2027");
    expect(diChi("SIC", [])).toContain("nessun mese");
  });
  it("niente «network» nei testi e niente «nessun nome» dove i nomi ci sono", () => {
    const p = pagina("personale-assenze/AssenzeClient.tsx");
    expect(p).not.toMatch(/(il|del|sul|tutto il) network/i);
    expect(readFileSync("src/domain/personale/analisi.ts", "utf8")).not.toMatch(/testo: `[^`]*network\b/);
    expect(p).not.toContain("nessun nome");
    for (const id of ["assenteismo", "persone", "priorita"]) expect(p).toContain(`id="scheda-${id}"`);
  });
});

describe("Buste paga: i numeri in testa", () => {
  it("dice di chi, dove e di quali buste", () => {
    expect(riferimento({ gls: false, gruppo: "SIC", station: "TUTTE", mesi: ["2026-01", "2026-11"] })).toBe("Dipendenti (SIC), tutte le station: buste da gennaio a novembre 2026");
    expect(riferimento({ gls: false, gruppo: "STD", station: "AA1", mesi: ["2026-11"] })).toBe("Somministrati (STD), solo AA1: busta di novembre 2026");
    expect(riferimento({ gls: true, gruppo: "SIC", station: "TUTTE", mesi: [] })).toBe("Autisti GLS: nessuna busta caricata");
  });
  it("un mese in cui manca una station che prima c'era non è pieno; una station che arriva dopo non rovina i mesi prima", () => {
    const m = mesiPerGrafico([{ mese: "2026-01", station: "A" }, { mese: "2026-02", station: "A" }, { mese: "2026-02", station: "B" }, { mese: "2026-03", station: "B" }]);
    expect(m.map((x) => x.pieno)).toEqual([true, true, false]);
    expect(m[2].nota).toBe("Mancano le buste di A.");
  });
  it("le voci in testa sono righe della tabella: le più grandi dopo la retribuzione, e una voce che manca non è zero", () => {
    const v = (mese: string, categoria: string, importo: number, voce = "") => ({ mese, station: "A", gruppo: "SIC" as const, categoria, voce, importo, ore: 0, persone: 1 });
    const x = vociInTesta([v("2026-01", "RETRIBUZIONE", 9000), v("2026-01", "TRASFERTE", 300), v("2026-02", "TRASFERTE", 200), v("2026-02", "TRASFERTE", 200, "TRASFERTA ITALIA"), v("2026-01", "PREMI", 900), v("2026-02", "T_MULTE", 5000)], ["2026-01", "2026-02"]);
    expect(x.map((y) => [y.id, y.ultimo, y.anno])).toEqual([["PREMI", null, 900], ["TRASFERTE", 200, 500]]);
  });
  it("le tessere aprono la tabella chiusa e i punti a cui portano ci sono ancora", () => {
    const c = pagina("personale-buste/BusteClient.tsx");
    expect(c).toContain("instanceof HTMLDetailsElement) x.open = true");
    for (const id of ["buste-costo-station", "voci-tabella", "ore-station", "ore-persone", "multe-persone"]) expect(c).toContain(`<Sezione id="${id}"`);
    expect(c).toContain('setMisura(m); vaiA("buste-costo-station")');
  });
});

describe("Dopo le buste: cosa guardare, in fila", () => {
  const cella = (stato: StatoCella): Cella => ({ stato, finoAl: null, scadenza: "", nota: "" });
  const reg = (dominio: RigaRegistro["dominio"], station: string, celle: Record<string, StatoCella>): RigaRegistro => ({ dominio, station, celle: Object.fromEntries(Object.entries(celle).map(([m, s]) => [m, cella(s)])), mancaDal: null, mai: false });
  const registro = [
    reg("buste-sic", "A", { "2026-10": "ok", "2026-11": "ok", "2026-12": "atteso" }), reg("buste-sic", "B", { "2026-10": "ok", "2026-11": "ok", "2026-12": "atteso" }),
    reg("buste-sic", "GLS", { "2026-10": "ok", "2026-11": "mancante", "2026-12": "atteso" }),
    reg("buste-std", "A", { "2026-10": "ok", "2026-11": "mancante", "2026-12": "atteso" }), reg("buste-std", "B", { "2026-10": "atteso", "2026-11": "mancante", "2026-12": "atteso" }),
  ];
  const sem = (id: string, casi: number | null) => ({ id, titolo: id, casi, dettaglio: "mese di lavoro 10/2026", href: `/x?${id}` });
  it("SIC e STD con il loro mese, e la spunta solo dove il sito sa che è a posto", () => {
    const d = dopoLeBuste({ gls: false, registro, semafori: [sem("forfait-2026", 2), sem("assenze", 1), sem("anomalie", 0), sem("carenza", 0), sem("tracking", 0), sem("tariffe", 99)] });
    expect(d.riassunto).toBe("SIC: novembre 2026, 2 station su 2 · STD: ottobre 2026, 1 station su 2 · 3 casi aperti");
    expect(d.passi[0].testo).toBe("SIC: novembre 2026, 2 station su 2. STD: ottobre 2026, 1 station su 2. Manca B. Le buste di novembre 2026 dovevano già esserci.");
    expect(d.passi.map((p) => p.fatto)).toEqual([false, null, false, true, null]);
    expect(d.passi[1].link.map((l) => l.href)).toEqual(["/personale-buste/archivio?mese=2026-11&gruppo=SIC&vista=persone&controllare=1#elenco", "/personale-buste/archivio?mese=2026-10&gruppo=STD&vista=persone&controllare=1#elenco"]);
  });
  it("GLS: solo le sue buste, senza tracking e senza Compliance", () => {
    const d = dopoLeBuste({ gls: true, registro, semafori: [sem("forfait", 0), sem("assenze", null)] });
    expect(d.passi).toHaveLength(3);
    expect(d.passi[0].testo).toBe("GLS: ottobre 2026. Le buste di novembre 2026 dovevano già esserci.");
    expect(d.passi[2]).toMatchObject({ fatto: null, testo: "Nessun caso aperto tra quelli che ho potuto guardare, Amazon e GLS insieme. Di un controllo mi manca il dato." });
    expect(d.riassunto).toBe("GLS: ottobre 2026 · controlli da completare");
  });
  it("una lettura non riuscita non è «a posto», e i collegamenti ci sono lo stesso", () => {
    for (const x of [null, undefined]) {
      const d = dopoLeBuste({ gls: false, registro: x, semafori: x });
      expect(d.passi.map((p) => p.fatto)).toEqual([null, null, null, null, null]);
      expect(d.passi.flatMap((p) => p.link).map((l) => l.href)).toContain("/personale-buste/controlli?vista=forfait");
    }
  });
  it("nella pagina c'è una volta sola, e le pagine della vecchia riga in fondo ci sono tutte, con Tredicesime", () => {
    const p = pagina("personale-buste/page.tsx"), d = pagina("personale-buste/DopoLeBuste.tsx");
    expect(p).not.toContain("Cerchi altro?"); expect(p).toContain("<DopoLeBuste gls={gls} />");
    for (const h of ["archivio?vista=persone", "archivio?vista=recap", "tredicesime", "anagrafica"]) expect(d).toContain(`"/personale-buste/${h}"`);
  });
});

describe("Organico: il numero «in forza» apre le persone che conta", () => {
  it("la scheda HR usa la regola dell'organico", () => {
    const al = new Date("2026-12-08T10:00:00Z");
    expect(["", "2026-12-08", "2026-12-09", "2026-11-30"].map((d) => inForzaScheda(d, al))).toEqual([true, false, true, false]);
  });
  it("i collegamenti hanno il filtro e il mese; la zona dice quale file vuole", () => {
    const i = pagina("personale-buste/Incroci.tsx");
    expect(i).toContain('href={inForza("tutte")}'); expect(i).toContain("&versione=${d.versione}");
    expect(pagina("personale-buste/anagrafica/page.tsx")).toContain('forza: { nome: "In forza"');
    expect(pagina("personale-buste/anagrafica/CaricaHr.tsx")).toContain('titolo="Anagrafica HR completa (LeogruppoCompleto)"');
  });
  it("un nome solo per la scheda: Organico e somministrati", () => {
    expect(DESTINAZIONI.std.pagina).toBe("Persone → Buste paga → Organico e somministrati");
    expect(readFileSync("src/lib/caricamenti.ts", "utf8")).toContain('percorsoMenu("/personale-buste", "Organico e somministrati")');
    expect(pagina("personale-buste/page.tsx")).toContain('["organico", "Organico e somministrati"');
    expect(DESTINAZIONI.std.href).toBe("/personale-buste?scheda=organico#std");
  });
});
