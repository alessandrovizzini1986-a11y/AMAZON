import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { arrivoBuste, dopoLeBuste, mesiPerGrafico, pagatoETolto, riferimento, totaleAndamentoFerie, totaliVoci, vociInTesta } from "../src/app/(app)/personale-buste/sintesi";
import { diChi } from "../src/app/(app)/personale-assenze/sintesi";
import { caselleSenzaRotte, fraseScoperte, rispostaPersone, stationPersone } from "../src/app/(app)/personale-fabbisogno/sintesi";
import { mancanoDs, type RigaFabbisogno } from "@/domain/personale/fabbisogno";
import { inForzaScheda } from "@/domain/personale/schedaHr";
import type { Cella, RigaRegistro, StatoCella } from "@/domain/completezza";
import { DESTINAZIONI } from "@/domain/riconosciFile";

// dati inventati
const pagina = (f: string) => readFileSync(`src/app/(app)/${f}`, "utf8");
const riga = (settimana: string, x: Partial<RigaFabbisogno & { allarme: boolean }>) => ({ settimana, rotte: 100, necessari: 50, disponibili: 50, mancano: 0, mancanoConRinnovi: 0, escono: 0, daRinnovare: 0, rinnoviNecessari: 0, stdInScadenza: 0, allarme: false, ...x });

describe("Autisti e contratti in scadenza: la risposta in testa", () => {
  it("una station: vale la settimana in allarme peggiore, arrotondata in su; senza rotte previste il dato manca", () => {
    expect(mancanoDs([riga("2027-01-03", { mancanoConRinnovi: 4.2, allarme: true }), riga("2027-01-10", { mancanoConRinnovi: 6.1, allarme: true, rinnoviNecessari: 2 }), riga("2027-01-17", { mancanoConRinnovi: 2 })])).toMatchObject({ settimana: "2027-01-10", mancano: 7, allarme: true, rinnovi: 2 });
    expect(mancanoDs([riga("2027-01-03", { mancanoConRinnovi: 2 })]).mancano).toBe(0);
    expect(mancanoDs([riga("2027-01-03", { rotte: 0 })]).mancano).toBeNull();
    expect(mancanoDs([]).mancano).toBeNull();
  });
  const st = (ds: string, mancano: number | null, rinnovi = 0, settimana: string | null = "2027-01-10") => ({ ds, mancano, rinnovi, settimana, settimane: [], dentroErrore: 0 });
  const W = ["2027-01-03", "2027-01-10", "2027-01-17"];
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
  it("senza i contratti dei somministrati non si dice «bastano»", () => {
    expect(rispostaPersone([st("AA1", 0)], false)).toMatchObject({ stato: "non-so", mancano: null, testo: "non riesco a leggere i contratti dei somministrati." });
    const l = readFileSync("src/lib/personale/fabbisogno.ts", "utf8"), p = pagina("personale-fabbisogno/page.tsx");
    expect(l).toContain("stdLetto: std !== null"); expect(l).toContain("rotteSettimana && std ?"); expect(l).toContain("if (!x.stdLetto) throw new SenzaStd(x)");
    expect(p).toContain("rispostaPersone(stazioni, f.stdLetto)"); expect(p).toContain('daRinnovare ?? "—"');
  });
  it("se le rotte previste non coprono tutte le settimane, o tutte le station, la risposta lo dice", () => {
    const corta = stationPersone("AA1", W.map((w, i) => riga(w, { rotte: i < 2 ? 100 : 0, rinnoviNecessari: 0 }))), intera = stationPersone("BB2", W.map((w) => riga(w, {})));
    expect(caselleSenzaRotte([corta, intera])).toBe(1);
    const r = rispostaPersone([corta]);
    expect(r).toMatchObject({ stato: "si", parziale: true, testo: "bastano le persone di oggi: nessun rinnovo è indispensabile. Vale fino alla settimana dal 10/01: dopo mi mancano le rotte previste." });
    expect(rispostaPersone([corta, intera]).testo).toContain("dal 10/01: dopo mi mancano le rotte previste di qualche station.");
    expect(rispostaPersone([intera])).toMatchObject({ parziale: false, testo: "bastano le persone di oggi: nessun rinnovo è indispensabile." });
    expect(rispostaPersone([stationPersone("AA1", W.map((w, i) => riga(w, { rotte: i ? 100 : 0 })))]).testo).toContain("Vale solo per le settimane di cui ho le rotte previste.");
    expect(rispostaPersone([intera, stationPersone("CC3", [])])).toMatchObject({ parziale: true, testo: "nelle station che posso guardare bastano le persone di oggi: nessun rinnovo è indispensabile." });
    expect(rispostaPersone([st("AA1", 0, 2), st("CC3", null)]).testo).toBe("almeno 2 contratti di somministrati tra quelli in scadenza, nelle station che posso guardare.");
    expect(fraseScoperte(r, 0, 1)).toBe("Nessuna settimana scoperta tra quelle che posso guardare. Dove c'è scritto «senza rotte previste» non lo so.");
    expect(fraseScoperte(rispostaPersone([intera]), 0, 0)).toBe("Nessuna settimana scoperta.");
    expect(fraseScoperte(rispostaPersone([]), 0, 0)).toBe("Non posso dire quali settimane sono scoperte.");
  });
  it("qualche persona in meno sotto la soglia si dice, senza cambiare la risposta né il numero", () => {
    const poche = stationPersone("AA1", W.map((w) => riga(w, { necessari: 52, disponibili: 48, mancano: 4, mancanoConRinnovi: 4 })));
    expect(poche).toMatchObject({ mancano: 0, dentroErrore: 4 });
    expect(rispostaPersone([poche])).toMatchObject({ stato: "si", mancano: 0, errore: "A AA1 il conto ne dà 4 in meno, ma è dentro l'errore del conto." });
    const conRinnovi = stationPersone("BB2", [riga(W[0], { mancanoConRinnovi: 1.2, rinnoviNecessari: 3 })]);
    expect(rispostaPersone([poche, conRinnovi]).errore).toBe("In queste station il conto ne dà qualcuna in meno anche con i rinnovi, ma è dentro l'errore del conto: AA1 (4) e BB2 (2).");
    expect(stationPersone("CC3", [riga(W[0], { mancanoConRinnovi: 6, allarme: true })]).dentroErrore).toBe(0);
    expect(rispostaPersone([stationPersone("DD4", [riga(W[0], { mancanoConRinnovi: -2 })])]).errore).toBeNull();
  });
  it("la panoramica e «Come va» usano la stessa regola, e gli id della pagina restano", () => {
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
    const m = mesiPerGrafico([{ mese: "2026-01", station: "A" }, { mese: "2026-02", station: "A" }, { mese: "2026-02", station: "B" }, { mese: "2026-03", station: "B" }], ["2026-01", "2026-02", "2026-03"]);
    expect(m.map((x) => x.pieno)).toEqual([true, true, false]);
    expect(m[2].nota).toBe("Mancano le buste di A.");
  });
  it("una station scelta senza il primo mese (o uno in mezzo): un punto per ogni mese, quello senza buste non è pieno", () => {
    const mesi = ["2026-01", "2026-02", "2026-03"], m = mesiPerGrafico([{ mese: "2026-02", station: "B" }, { mese: "2026-03", station: "B" }], mesi);
    expect(m.map((x) => x.chiave)).toEqual(mesi);
    expect(m.map((x) => x.pieno)).toEqual([false, true, true]);
    expect(m[0].nota).toBe("Non ci sono buste di B.");
    expect(mesiPerGrafico([], mesi).map((x) => x.pieno)).toEqual([false, false, false]);
    expect(pagina("personale-buste/BusteClient.tsx")).toContain("mesiPerGrafico(tot, mesi)");
  });
  it("il riassunto delle voci: pagato e tolto, dalle righe della tabella senza il dettaglio", () => {
    const v = (categoria: string, importo: number, voce = "") => ({ mese: "2026-01", station: "A", gruppo: "SIC" as const, categoria, voce, importo, ore: 0, persone: 1 });
    expect(pagatoETolto([v("RETRIBUZIONE", 900), v("PREMI", 100), v("PREMI", 100, "PDR"), v("T_MULTE", 30), v("ASSENZE_NON_PAGATE", -20), v("ANTICIPI_INPS", 500)])).toEqual({ pagato: 1000, tolto: 50 });
    expect(pagatoETolto([])).toBeNull();
    // somministrati: paga a ore, le assenze non pagate sono righe figurative e non sono soldi tolti
    expect(pagatoETolto([v("RETRIBUZIONE", 900), v("T_MULTE", 30), v("ASSENZE_NON_PAGATE", 200)].map((x) => ({ ...x, gruppo: "STD" as const })))).toEqual({ pagato: 900, tolto: 30 });
  });
  it("i totali in fondo alle tabelle: pagato e tolto mese per mese, ferie di tutte le station; un mese senza righe manca", () => {
    const v = (mese: string, categoria: string, importo: number) => ({ mese, station: "A", gruppo: "SIC" as const, categoria, voce: "", importo, ore: 0, persone: 1 });
    const x = [v("2026-01", "RETRIBUZIONE", 900), v("2026-02", "RETRIBUZIONE", 100), v("2026-02", "T_MULTE", 30)];
    expect(totaliVoci(x, ["2026-01", "2026-02", "2026-03"])).toEqual([{ nome: "Totale pagato in busta", perMese: [900, 100, null], anno: 1000 }, { nome: "Totale tolto dalla busta", perMese: [0, 30, null], anno: 30 }]);
    expect(totaliVoci([], ["2026-01"])).toEqual([]);
    const f = (mese: string, ferie: number, oltre: number, negativi: number) => ({ mese, ferie, oltre, negativi });
    expect(totaleAndamentoFerie([f("2026-01", 10, 9, 9), f("2026-02", 20, 1, 0), f("2026-02", 5, 2, 1)], ["2026-01", "2026-02", "2026-03"], "2026-02")).toEqual({ perMese: [10, 25, null], oltre: 3, negativi: 1 });
    expect(totaleAndamentoFerie([], [], undefined)).toEqual({ perMese: [], oltre: null, negativi: null });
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
  const sem = (id: string, casi: number | null, copertura?: string) => ({ id, titolo: id, casi, dettaglio: "mese di lavoro 10/2026", href: `/x?${id}`, copertura });
  const presenze = (a: StatoCella, b: StatoCella) => [reg("presenze-sic", "A", { "2026-10": a }), reg("presenze-sic", "B", { "2026-10": b })];
  it("SIC e STD con il loro mese, e la spunta solo dove il sito sa che è a posto", () => {
    const d = dopoLeBuste({ gls: false, registro: [...registro, ...presenze("ok", "ok")], semafori: [sem("forfait-2026", 2), sem("assenze", 1), sem("anomalie", 0), sem("carenza", 0), sem("tracking", 0), sem("tariffe", 99)] });
    expect(d.riassunto).toBe("Dipendenti: novembre 2026, 2 station su 2 · Somministrati: ottobre 2026, 1 station su 2 · 3 casi aperti");
    expect(d.passi[0].testo).toBe("Dipendenti: novembre 2026, 2 station su 2. Somministrati: ottobre 2026, 1 station su 2. Manca B. Le buste di novembre 2026 dovevano già esserci.");
    expect(d.passi.map((p) => p.fatto)).toEqual([false, null, false, true, null]);
    expect(d.passi[1].link.map((l) => l.href)).toEqual(["/personale-buste/archivio?mese=2026-11&gruppo=SIC&vista=persone&controllare=1#elenco", "/personale-buste/archivio?mese=2026-10&gruppo=STD&vista=persone&controllare=1#elenco"]);
  });
  it("a gennaio il registro parte da dicembre: senza ancora la prima busta non si dice «nessuna busta»", () => {
    const attesa = [reg("buste-sic", "A", { "2026-12": "atteso", "2027-01": "atteso" }), reg("buste-std", "A", { "2026-12": "atteso", "2027-01": "atteso" })];
    const d = dopoLeBuste({ gls: false, registro: attesa, semafori: null });
    expect(d.passi[0]).toMatchObject({ fatto: null, testo: "Dipendenti: le buste di dicembre 2026 non sono ancora arrivate. Somministrati: le buste di dicembre 2026 non sono ancora arrivate." });
    expect(d.riassunto).toBe("Dipendenti: dicembre 2026 non ancora arrivata · Somministrati: dicembre 2026 non ancora arrivata");
    const tardi = dopoLeBuste({ gls: true, registro: [reg("buste-sic", "GLS", { "2026-12": "mancante", "2027-01": "atteso" })], semafori: null });
    expect(tardi.passi[0]).toMatchObject({ fatto: false, testo: "GLS: le buste di dicembre 2026 dovevano già esserci." });
    expect(dopoLeBuste({ gls: true, registro: [{ ...reg("buste-sic", "GLS", { "2026-12": "atteso" }), mai: true }], semafori: null }).passi[0]).toMatchObject({ fatto: false, testo: "GLS: nessuna busta." });
  });
  it("se la lettura delle buste è andata male non si dice che mancano", () => {
    // il primo caricamento è dentro i mesi guardati («prima»), eppure non risulta nessuna busta
    const d = dopoLeBuste({ gls: true, registro: [reg("buste-sic", "GLS", { "2025-12": "prima", "2026-01": "mancante", "2026-12": "atteso" })], semafori: null });
    expect(d.passi[0]).toMatchObject({ fatto: null, testo: "GLS: non riesco a leggere le buste adesso. Ricarica la pagina." });
  });
  it("una busta che manca in un mese prima toglie la spunta, con station e mese", () => {
    const buco = [reg("buste-sic", "A", { "2026-09": "ok", "2026-10": "ok", "2026-11": "ok" }), reg("buste-sic", "B", { "2026-09": "mancante", "2026-10": "mancante", "2026-11": "ok" })];
    expect(arrivoBuste(buco, "buste-sic", () => true)).toMatchObject({ mese: "2026-11", mancano: [], inRitardo: [{ mesi: ["2026-09", "2026-10"], station: ["B"] }] });
    const d = dopoLeBuste({ gls: false, registro: [...buco, reg("buste-std", "A", { "2026-11": "ok" })], semafori: null });
    expect(d.passi[0]).toMatchObject({ fatto: false, testo: "Dipendenti: novembre 2026, 2 station su 2. Le buste di settembre 2026 e ottobre 2026 di B dovevano già esserci. Somministrati: novembre 2026, 1 station su 1." });
    expect(d.riassunto).toContain("2 station su 2 (ne mancano di prima)");
    const pieno = dopoLeBuste({ gls: false, registro: [reg("buste-sic", "A", { "2026-11": "ok" }), reg("buste-std", "A", { "2026-11": "ok" })], semafori: null });
    expect(pieno.passi[0].fatto).toBe(true);
  });
  it("tracking contro buste: la spunta solo se quel mese il tracking ce l'hanno tutte le station", () => {
    const passo = (r: RigaRegistro[] | null, casi: number | null) => dopoLeBuste({ gls: false, registro: r, semafori: [sem("tracking", casi, "120 persone confrontate; 1 solo nel tracking")] }).passi[3];
    expect(passo(presenze("ok", "ok"), 0)).toMatchObject({ fatto: true, testo: "Tornano tutte, su 120 persone confrontate (mese di lavoro 10/2026)." });
    expect(passo(presenze("ok", "mancante"), 0)).toMatchObject({ fatto: null, testo: "Tornano tutte, su 120 persone confrontate (mese di lavoro 10/2026). Manca il tracking di B: lì non ho confrontato niente." });
    expect(passo(null, 0).fatto).toBeNull();
    expect(passo(presenze("ok", "ok"), 1)).toMatchObject({ fatto: false, testo: "1 persona ha ore diverse, su 120 persone confrontate (mese di lavoro 10/2026)." });
    expect(passo(presenze("ok", "ok"), null)).toMatchObject({ fatto: null, testo: "Non posso confrontarle: mi manca un dato o non riesco a leggerlo." });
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
    expect(DESTINAZIONI.std.pagina).toBe("Persone → Buste paga → Costi, ferie e multe → Organico e somministrati");
    expect(readFileSync("src/lib/caricamenti.ts", "utf8")).toContain('percorsoMenu("/personale-buste", "Organico e somministrati")');
    expect(pagina("personale-buste/page.tsx")).toContain('["organico", "Organico e somministrati"');
    expect(DESTINAZIONI.std.href).toBe("/personale-buste?scheda=organico#std-carica");
  });
});
