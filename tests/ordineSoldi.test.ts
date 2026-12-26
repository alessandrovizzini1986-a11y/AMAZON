import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { riassuntoNonAttribuito, righeNonAttribuite, riassuntoPerche, stimaDaContabilita } from "../src/app/(app)/conto-economico/sintesi";
import { rispostaCarburante, senzaSpesaQ8, vistaCarburante } from "../src/app/(app)/fatture-amazon/carburante/sintesi";
import { testaFatturato } from "../src/app/(app)/fatture-amazon/fatturato/sintesi";
import { completoNelRegistro, costoIncompleto, finora, fonteInParole, fraseRimborsi, rispostaVoce } from "../src/app/(app)/fatture-amazon/rimborsi/sintesi";
import { fraseTagli } from "../src/app/(app)/fatture-amazon/tagli/sintesi";
import { rigaAvvisi, type Cella, type RigaRegistro, type StatoCella } from "@/domain/completezza";
import { carburanteKm, type RigaFattura } from "@/domain/fatture/carburanteKm";
import { meseDs, type RigaFatturato } from "@/domain/fatture/fatturato";
import { recapVoce, type RigaClassificata, type VoceRimborso } from "@/domain/fatture/rimborsi";
import type { GruppoTagli } from "@/domain/fatture/tagli";
import type { PercheDs } from "@/lib/conto/perche";
import { aMese } from "@/lib/mesi";

// dati inventati
const pagina = (f: string) => readFileSync(`src/app/(app)/${f}`, "utf8");

describe("la riga chiusa degli avvisi del mese", () => {
  const f = (testo: string, stato: StatoCella) => ({ testo, stato });
  it("prima quello che manca oltre la scadenza, poi il resto, al massimo tre", () => {
    expect(rigaAvvisi("Novembre 2026", [f("A: atteso", "atteso"), f("B: manca", "mancante"), f("C fino al 10/11", "parziale"), f("D: atteso", "atteso")]))
      .toEqual({ rosso: true, testo: "Novembre 2026 non è completo: B: manca · A: atteso · C fino al 10/11 e un altro dato." });
    expect(rigaAvvisi("Novembre 2026", [f("A: atteso", "atteso")])!.rosso).toBe(false);
  });
  it("mese completo: niente riga, ma i costi fuori dai totali si vedono lo stesso", () => {
    expect(rigaAvvisi("Ottobre 2026", [])).toBeNull();
    expect(rigaAvvisi("Ottobre 2026", [], ["personale senza station: 100 €"])!.testo).toBe("Ottobre 2026: personale senza station: 100 €.");
  });
  it("registro non letto: non vuol dire che il mese è completo", () => {
    expect(rigaAvvisi("Ottobre 2026", null)!.testo).toContain("Non riesco a leggere");
  });
});

describe("Quanto ci resta: le sezioni chiuse", () => {
  const p = (ds: string, delta: number | null): PercheDs => ({ ds, stima: false, motivo: delta === null ? "questo mese non è completo" : null, spiegazione: delta === null ? null : { prima: 0, dopo: delta, delta, pezzi: [], frase: `frase ${ds}` } });
  it("dice dove sale, dove scende, dove non si può dire e la differenza più grande", () => {
    expect(riassuntoPerche([p("AA1", 1000), p("BB2", -2500), p("CC3", null)])).toBe("Il margine sale in 1 station, scende in 1 station, in 1 station non si può ancora dire. La differenza più grande è a BB2: −2.500 €.");
    expect(riassuntoPerche([p("AA1", null)])).toBe("Non si può ancora dire: questo mese non è completo.");
    const m = (ds: string, motivo: string): PercheDs => ({ ...p(ds, null), motivo });
    expect(riassuntoPerche([m("AA1", "senza rotte fatturate in uno dei due mesi")])).toBe("Non si può ancora dire: senza rotte fatturate in uno dei due mesi.");
    expect(riassuntoPerche([m("AA1", "manca il mese prima"), m("BB2", "manca il mese prima")])).toBe("Non si può ancora dire: manca il mese prima.");
    expect(riassuntoPerche([m("AA1", "manca il mese prima"), p("BB2", null)])).toBe("Non si può ancora dire: apri per sapere perché.");
    expect(riassuntoPerche([p("AA1", 5)])).toBe("frase AA1");
  });
  it("non attribuito: un mese senza righe non è zero euro", () => {
    const r = [{ mese: "2026-08", importo: 1500, righe: 2, tipologie: [] }];
    expect(riassuntoNonAttribuito(r, "2026-08")).toContain("1.500 € ad agosto 2026, 1.500 € in tutto il 2026");
    expect(riassuntoNonAttribuito(r, "2026-11")).toContain("Nessuna riga a novembre 2026");
  });
  it("non attribuito: le cifre della riga del Cruscotto si ritrovano tutte, contabilità e persone non in anagrafica", () => {
    // marzo dalla contabilità (dentro ci sono anche altri costi), ottobre dal consuntivo del personale: station e numeri inventati
    const conti = [
      { mese: "2026-03", personaleFuori: [{ ds: "", pop: "SIC" as const, fonte: "contabilità", importo: -700 }], mezziFuori: -90 },
      { mese: "2026-04", personaleFuori: [], mezziFuori: 0 },
      { mese: "2026-10", personaleFuori: [{ ds: "(non in anagrafica)", pop: "SIC" as const, fonte: "consuntivo", importo: 450 }, { ds: "(non in anagrafica)", pop: "STD" as const, fonte: "consuntivo", importo: 50.5 }], mezziFuori: 0 },
    ];
    const righe = righeNonAttribuite([{ mese: "2026-03", importo: -500, righe: 4, tipologie: ["TELEFONICHE"] }], conti);
    expect(righe.map((x) => [x.mese, x.fonte, x.pop, x.importo, x.personale, x.furgoni, x.righe])).toEqual([
      ["2026-03", "contabilità", null, -500, -700, -90, 4], ["2026-10", "consuntivo", "SIC", 450, 450, null, null], ["2026-10", "consuntivo", "STD", 50.5, 50.5, null, null]]);
    // mese per mese, le due colonne sono i numeri che scrive il Cruscotto
    for (const c of conti) {
      const qui = righe.filter((x) => x.mese === c.mese);
      expect(qui.reduce((t, x) => t + x.personale, 0)).toBe(c.personaleFuori.reduce((t, x) => t + x.importo, 0));
      expect(qui.reduce((t, x) => t + (x.furgoni ?? 0), 0)).toBe(c.mezziFuori);
    }
    expect(riassuntoNonAttribuito(righe, "2026-10")).toContain("501 € a ottobre 2026, 1 € in tutto il 2026"); // −500 + 450 + 50,50
    // righe della contabilità che si annullano: il mese resta, con le due cifre del Cruscotto; un mese tutto a zero no
    expect(righeNonAttribuite([{ mese: "2026-03", importo: 0, righe: 3, tipologie: [] }], conti.slice(0, 1))).toMatchObject([{ importo: 0, personale: -700, furgoni: -90, righe: 3 }]);
    expect(righeNonAttribuite([{ mese: "2026-04", importo: 0, righe: 2, tipologie: [] }], conti.slice(1, 2))).toEqual([]);
    // senza le righe della contabilità le due cifre restano in vista lo stesso
    expect(righeNonAttribuite([], conti.slice(0, 1))).toMatchObject([{ importo: -790, personale: -700, furgoni: -90, righe: null }]);
    expect(righeNonAttribuite([], conti.slice(1, 2))).toEqual([]);
  });
  it("non attribuito: se la contabilità non si legge il suo importo manca, non è la somma di personale e furgoni", () => {
    const conti = [{ mese: "2026-03", personaleFuori: [{ ds: "", pop: "SIC" as const, fonte: "contabilità", importo: -700 }], mezziFuori: -90 }];
    const righe = righeNonAttribuite(null, conti);
    expect(righe).toMatchObject([{ importo: null, personale: -700, furgoni: -90, righe: null }]);
    const frase = riassuntoNonAttribuito(righe, "2026-03", false);
    expect(frase).toContain("non riesco a leggere la contabilità"); expect(frase).not.toMatch(/\d/);
    const s = pagina("conto-economico/page.tsx");
    expect(s).toContain("riassuntoNonAttribuito(fuoriConto, mese, senzaDs !== null)"); expect(s).toContain("fuoriConto.length > 0 || senzaDs === null");
  });
  it("la sezione di Quanto ci resta usa quelle righe, e il Cruscotto ci arriva con il mese giusto", () => {
    expect(pagina("conto-economico/page.tsx")).toContain("righeNonAttribuite(senzaDs, conti)");
    expect(pagina("cruscotto/page.tsx")).toMatch(/\/conto-economico\?mese=\$\{[^}]+\}#non-attribuito/);
  });
  it("il collegamento al consuntivo solo dove la stima sparisce con quel file", () => {
    expect(stimaDaContabilita(["parcheggi (Parametri)"])).toBe(false);
    expect(stimaDaContabilita(["parcheggi (Parametri)", "mezzi (canoni, senza danni e multe)"])).toBe(true);
    expect(stimaDaContabilita(["ricavi (fattura GLS stimata)"])).toBe(true);
  });
  it("i margini vengono prima di mese, pulsanti e avvisi; le ancore ci sono ancora", () => {
    const s = pagina("conto-economico/page.tsx");
    expect(s.indexOf("<Kpi ")).toBeLessThan(s.indexOf("<SelettoreMese "));
    expect(s.indexOf("<SelettoreMese ")).toBeLessThan(s.indexOf("<AvvisiMese "));
    for (const id of ['id="per-ds"', '<div data-scheda="mese">\n        <Esplodi id="perche"', '<div data-scheda="mese">\n        <Esplodi id="non-attribuito"']) expect(s).toContain(id);
    expect(s).not.toContain("non ancora gestita dal sito");
  });
});

describe("Fatturato: la testa", () => {
  const r = (anno: number, mese: number, avere: number): RigaFatturato => ({ ds: "DER1", anno, mese, week: 1, classe: "", avere, quantita: 0 });
  const g = meseDs([r(2026, 9, 1000), r(2026, 10, 1200), r(2026, 11, 300)], 2026, ["DER1"]), prec = meseDs([r(2025, 10, 1000)], 2025, ["DER1"]);
  const base = { anno: 2026, g, prec, parziale: (m: number) => m > 10, annoChiuso: false, ultimoGiorno: "2026-11-14", station: null };
  it("l'ultimo mese chiuso si confronta con lo stesso mese un anno prima, mai quello parziale", () => {
    const t = testaFatturato(base);
    expect(t.frase).toBe("Nel 2026 abbiamo fatturato ad Amazon 2.500 € senza IVA, fino al 14/11/2026.");
    expect(t.mese).toEqual({ numero: 10, valore: 1200 });
    expect(t.annoPrima!.valore).toBe(1000);
    expect(t.annoPrima!.delta).toBeCloseTo(20);
  });
  it("senza mesi chiusi o senza l'anno prima il dato manca", () => {
    expect(testaFatturato({ ...base, parziale: () => true })).toMatchObject({ mese: null, annoPrima: null });
    expect(testaFatturato({ ...base, prec: null }).annoPrima).toBeNull();
    expect(testaFatturato({ ...base, annoChiuso: true, station: "DER1" }).frase).toBe("Nel 2026 DER1 ha fatturato ad Amazon 2.500 € senza IVA.");
  });
  it("la tabella si apre da sola per chi arriva con un filtro; Excel e fatture restano fuori", () => {
    const s = pagina("fatture-amazon/fatturato/page.tsx");
    expect(s).toContain("p.vista || p.mese || p.sett || p.ds || p.classe");
    expect(s.indexOf("<Export ")).toBeLessThan(s.indexOf('<Esplodi id="tabella"'));
    expect(s.lastIndexOf("</Esplodi>")).toBeLessThan(s.indexOf('<section id="fatture"'));
  });
});

describe("Rimborsi: «No» solo a dati completi", () => {
  const DS = ["DER1", "DLO2"], M = "2026-11";
  const riga = (voce: VoceRimborso, ds: string, avere: number): RigaClassificata => ({ numero: "INV-X", ds, data: `${M}-05`, descrizione: "", quantita: 1, avere, voce, mese: M, storno: false });
  const recap = (voce: VoceRimborso, rimborsi: number[], costi: (number | null)[]) => recapVoce(voce, M, rimborsi.map((x, i) => riga(voce, DS[i], x)), (ds) => costi[DS.indexOf(ds)], "", DS);
  const tutto = { fattureMese: true, fattureMeseDopo: true };
  it("un rimborso non ancora arrivato non è un «No»", () => {
    const r = recap("PEDAGGI", [0, 0], [500, 300]);
    expect(rispostaVoce(r, { ...tutto, fattureMese: false }).stato).toBe("non-si-sa");
    expect(rispostaVoce(r, { ...tutto, costoIncompleto: "il nostro costo del mese non è completo" }).testo).toBe("Non si può ancora dire: il nostro costo del mese non è completo.");
    expect(rispostaVoce(r, tutto)).toMatchObject({ stato: "no", testo: "No, mancano 800 € (DER1 500 € e DLO2 300 €)." });
  });
  it("i parcheggi aspettano le fatture del mese dopo, a meno che siano già rimborsati a tutti", () => {
    const manca = recap("PARCHEGGI", [100, 0], [100, 50]);
    expect(rispostaVoce(manca, { ...tutto, fattureMeseDopo: false }).stato).toBe("non-si-sa");
    expect(rispostaVoce(manca, tutto).stato).toBe("no");
    expect(rispostaVoce(recap("PARCHEGGI", [100, 60], [100, 50]), { ...tutto, fattureMeseDopo: false }).stato).toBe("si");
    expect(rispostaVoce(recap("PARCHEGGI", [0, 0], [0, 0]), { ...tutto, fattureMeseDopo: false }).stato).toBe("non-si-sa");
  });
  it("costo che manca, anche in una station sola, e costo della contabilità dei pedaggi: non si può dire", () => {
    expect(rispostaVoce(recap("CARBURANTE", [100, 50], [90, null]), tutto).testo).toBe("Non si può ancora dire: manca il nostro costo di DLO2.");
    expect(rispostaVoce(recap("TRAINING", [100, 50], [null, null]), tutto).stato).toBe("non-si-sa");
    expect(rispostaVoce(recap("PEDAGGI", [0, 0], [10, 10]), { ...tutto, contabilita: true }).stato).toBe("non-si-sa");
  });
  it("i pedaggi che mancano aspettano le fatture del mese dopo; se tornano dappertutto è già «Sì»", () => {
    const prima = { ...tutto, fattureMeseDopo: false };
    expect(rispostaVoce(recap("PEDAGGI", [0, 0], [500, 300]), prima).testo).toContain("in una fattura del mese dopo");
    expect(rispostaVoce(recap("PEDAGGI", [500, 0], [100, 50]), prima).stato).toBe("non-si-sa");
    expect(rispostaVoce(recap("PEDAGGI", [500, 60], [100, 50]), prima).stato).toBe("si");
    expect(rispostaVoce(recap("CARBURANTE", [0, 0], [500, 300]), prima).stato).toBe("no");
  });
  it("il nostro costo basta? file dei contratti fino a fine mese, Telepass elaborato dopo la fine del mese, registro letto", () => {
    const c: Cella = { stato: "ok", finoAl: null, scadenza: "", nota: "" };
    const registro = { senzaTelepass: [], righe: DS.flatMap((station) => (["pedaggi", "carburante"] as const).map((dominio): RigaRegistro => ({ dominio, station, celle: { [M]: c }, mancaDal: null, mai: false }))) };
    const x = { mese: M, dsList: DS, contabilita: false, versioneContratti: "2026-10-31" as string | null, telepass: { il: "2026-12-02T09:00:00Z" }, registro };
    expect(costoIncompleto("TRAINING", x)).toContain("arriva solo al 31/10/2026");
    expect(costoIncompleto("TRAINING", { ...x, versioneContratti: "2026-11-30" })).toBeNull();
    // senza nuovi nel file vecchio non si dice «niente da rimborsare»
    expect(rispostaVoce(recap("TRAINING", [0, 0], [0, 0]), { ...tutto, costoIncompleto: costoIncompleto("TRAINING", x) }).stato).toBe("non-si-sa");
    expect(costoIncompleto("PEDAGGI", x)).toBeNull();
    expect(costoIncompleto("PEDAGGI", { ...x, telepass: { il: "2026-11-25T09:00:00Z" } })).toContain("prima della fine del mese");
    expect(costoIncompleto("PEDAGGI", { ...x, contabilita: true, registro: null })).toBeNull();
    expect(costoIncompleto("CARBURANTE", { ...x, registro: null })).toContain("non riesco a leggere");
    expect(costoIncompleto("CARBURANTE", { ...x, registro: { ...registro, righe: [] } })).toBe("il nostro costo del mese non è completo");
    expect(costoIncompleto("PARCHEGGI", { ...x, registro: null })).toBeNull();
  });
  it("una lettura non riuscita non è né «Sì» né «No» né «niente da rimborsare»", () => {
    const rr = [recap("PARCHEGGI", [100, 60], [0, 0]), recap("PEDAGGI", [0, 0], [500, 300])];
    const risp = rr.map((r) => rispostaVoce(r, { ...tutto, nonLetto: "le fatture Amazon" }));
    expect(risp.map((x) => x.stato)).toEqual(["non-si-sa", "non-si-sa"]);
    expect(fraseRimborsi(risp, rr, M, null)).toBe("Non si può ancora dire: non riesco a leggere le fatture Amazon. Ricarica la pagina.");
    const d = pagina("fatture-amazon/rimborsi/dati.ts");
    expect(d).not.toMatch(/catch\(\(\) => \[\]\)/);
  });
  it("finché non si può dire, il conto fatto finora si scrive in piccolo e senza segno", () => {
    const r = recap("PEDAGGI", [0, 0], [500, 300]);
    expect(finora(r, rispostaVoce(r, { ...tutto, fattureMese: false }))).toBe("Non si può ancora dire: le fatture Amazon del mese non sono ancora arrivate tutte. Finora Amazon ci ha ridato 800 € in meno di quanto abbiamo speso.");
    expect(finora(r, rispostaVoce(r, { ...tutto, nonLetto: "le fatture Amazon" }))).not.toContain("Finora");
    expect(pagina("fatture-amazon/rimborsi/page.tsx")).toContain('nonLette[r.voce] || incerto ? "—"');
  });
  it("la fonte del costo in parole, senza cambiare quella che la pagina riconosce", () => {
    expect(fonteInParole("atteso = nuovi STD del mese (inizio contratto nel file MOG 30/11/2026) × 55 €; i nuovi SIC non sono contati")).toBe("Atteso = nuovi somministrati del mese × 55 €. I nuovi dipendenti non sono contati.");
    expect(fonteInParole("Telepass: file.csv")).toBe("Costo dal file Telepass del mese (file.csv).");
    expect(fonteInParole("spesa Q8 fino all'ultimo giorno")).toBe("Spesa Q8 fino all'ultimo giorno.");
  });
  it("sì in totale ma non dappertutto si dice; zero spesa e zero rimborso non è né sì né no", () => {
    expect(rispostaVoce(recap("PEDAGGI", [500, 0], [100, 50]), tutto)).toMatchObject({ stato: "si", sotto: [{ ds: "DLO2", manca: 50 }] });
    expect(rispostaVoce(recap("PEDAGGI", [0, 0], [0, 0]), tutto).stato).toBe("niente");
  });
  it("la frase in testa", () => {
    const rr = [recap("PARCHEGGI", [0, 0], [100, 50]), recap("PEDAGGI", [0, 0], [500, 300]), recap("CARBURANTE", [100, 0], [50, 20]), recap("TRAINING", [0, 0], [null, null])];
    const risp = rr.map((r) => rispostaVoce(r, tutto));
    expect(fraseRimborsi(risp, rr, M, null)).toBe("No: a novembre 2026 mancano 150 € di parcheggi e 800 € di pedaggi. Carburante: torna in totale, ma non a DLO2. Di training non si può ancora dire.");
    expect(fraseRimborsi(rr.map((r) => rispostaVoce(r, { ...tutto, fattureMese: false, fattureMeseDopo: false })), rr, M, null)).toMatch(/^Non si può ancora dire: a novembre 2026/);
    const ok = [recap("PEDAGGI", [100, 100], [50, 50])];
    expect(fraseRimborsi([rispostaVoce(ok[0], tutto)], ok, M, "DER1")).toBe("Sì: a DER1, a novembre 2026 Amazon ha rimborsato almeno quanto abbiamo speso.");
  });
  it("completo nel registro: tutte le station, senza chi non ha il Telepass; registro non letto = no", () => {
    const c = (stato: StatoCella): Cella => ({ stato, finoAl: null, scadenza: "", nota: "" });
    const reg = (a: StatoCella, b: StatoCella | null) => ({ senzaTelepass: b ? [] : ["DLO2"], righe: [{ station: "DER1", s: a }, ...(b ? [{ station: "DLO2", s: b }] : [])].map((x): RigaRegistro => ({ dominio: "pedaggi", station: x.station, celle: { [M]: c(x.s) }, mancaDal: null, mai: false })) });
    expect(completoNelRegistro(reg("ok", "ok"), "pedaggi", M, DS)).toBe(true);
    expect(completoNelRegistro(reg("ok", "atteso"), "pedaggi", M, DS)).toBe(false);
    expect(completoNelRegistro(reg("ok", null), "pedaggi", M, DS)).toBe(true);
    expect(completoNelRegistro(reg("ok", "ok"), "pedaggi", "2025-01", DS)).toBe(false);
    expect(completoNelRegistro(null, "pedaggi", M, DS)).toBe(false);
  });
});

describe("Gasolio, rimborso e km: la risposta", () => {
  const fuel = (ds: string, giorno: number, euro: number): RigaFattura => ({ ds, data: `2030-11-${String(giorno).padStart(2, "0")}`, classe: "EXTRA_CARBURANTE", descrizione: "FuelAllowance", quantita: 1000, avere: euro });
  const q8 = (ds: string, giorno: number, euro: number) => ({ ds, giorno: `2030-11-${String(giorno).padStart(2, "0")}`, litri: 100, euro });
  const fino = (q: { giorno: string }[]) => q.map((x) => x.giorno).sort().at(-1) ?? null;
  const conto = (f: RigaFattura[], q: ReturnType<typeof q8>[], ds = ["DER1", "DLO2"]) => { const c = carburanteKm("2030-11", f, q, [], {}, ds); return rispostaCarburante(c, senzaSpesaQ8(c, fino(q)), ds.length === 1 ? ds[0] : null, "2030-11-30"); };
  it("no, sì e fino a che giorno", () => {
    // 20/11/2030 è un mercoledì: il taglio è sabato 23
    expect(conto([fuel("DER1", 20, 100), fuel("DLO2", 20, 100)], [q8("DER1", 22, 150), q8("DLO2", 22, 150)])).toEqual({ stato: "no", testo: "No: a novembre 2030 il rimborso non copre la spesa Q8, mancano 100 €. Conto fatto fino al 23/11, ultimo giorno in fattura." });
    expect(conto([fuel("DER1", 29, 300)], [q8("DER1", 29, 100)], ["DER1"]).testo).toBe("Sì: a DER1, a novembre 2030 il rimborso copre la spesa Q8, avanzano 200 €.");
  });
  it("senza spesa Q8, o con il file fermo prima, niente «Sì» falso", () => {
    expect(conto([fuel("DER1", 20, 100), fuel("DLO2", 20, 100)], []).testo).toBe("Non lo so ancora: a novembre 2030 manca la spesa Q8.");
    expect(conto([fuel("DER1", 20, 100), fuel("DLO2", 20, 100)], [q8("DER1", 22, 10)]).testo).toContain("manca la spesa Q8 di DLO2");
    expect(conto([fuel("DER1", 20, 100), fuel("DLO2", 20, 100)], [q8("DER1", 20, 10), q8("DLO2", 10, 10)]).testo).toBe("Non lo so ancora: a novembre 2030 manca la spesa Q8, tutta o in parte.");
  });
  it("una station che non fa rifornimenti negli ultimi giorni non è una spesa che manca, se il file arriva in fondo", () => {
    expect(conto([fuel("DER1", 20, 100), fuel("DLO2", 20, 100)], [q8("DER1", 22, 10), q8("DLO2", 10, 10)]).stato).toBe("si");
  });
  it("dove la spesa manca non resta nessun avanzo: né nel perché, né nelle settimane, né nell'Excel", () => {
    // settimane 10–16 e 17–23 novembre; il file Q8 si ferma al 15
    const f = [fuel("DER1", 12, 100), fuel("DER1", 20, 100), fuel("DLO2", 12, 100)], q = [q8("DER1", 15, 60), q8("DLO2", 15, 30)];
    const c = carburanteKm("2030-11", f, q, [], {}, ["DER1", "DLO2"]), senza = senzaSpesaQ8(c, fino(q)), v = vistaCarburante(c, senza, fino(q));
    expect(senza).toEqual(["DER1"]);
    expect(v.righe[0]).toMatchObject({ differenza: null, litri100: null, q8EuroKm: null, q8Euro: 60, motivi: ["La spesa Q8 non è completa: non si può dire se il rimborso la copre."] });
    expect(v.righe[1]).toEqual(c.righe[1]);
    expect(v.totale).toMatchObject({ differenza: null, litri100: null });
    expect(v.settimane.map((w) => [w.diff, w.perDs.DER1.diff, w.perDs.DLO2.diff])).toEqual([[110, 40, 70], [null, null, null]]);
    // spesa completa: identico al conto
    const q2 = [...q, q8("DER1", 22, 50)], c2 = carburanteKm("2030-11", f, q2, [], {}, ["DER1", "DLO2"]), v2 = vistaCarburante(c2, senzaSpesaQ8(c2, fino(q2)), fino(q2));
    expect(v2.righe).toEqual(c2.righe); expect(v2.totale).toEqual(c2.totale); expect(v2.settimane.map((w) => w.diff)).toEqual(c2.settimane.map((w) => w.diff));
    // nessun rifornimento: anche la spesa è un trattino, non zero
    const c3 = carburanteKm("2030-11", f, [], [], {}, ["DER1", "DLO2"]), v3 = vistaCarburante(c3, senzaSpesaQ8(c3, null), null);
    expect(v3.righe[0]).toMatchObject({ q8Euro: null, q8Litri: null, differenza: null }); expect(v3.settimane.every((w) => w.diff === null)).toBe(true);
  });
  it("senza fatture non si risponde; con giorni diversi per station niente «fino al» unico", () => {
    expect(conto([], [q8("DER1", 22, 10)]).stato).toBe("non-so");
    const t = conto([fuel("DER1", 20, 100), fuel("DLO2", 12, 100)], [q8("DER1", 22, 10), q8("DLO2", 15, 10)]).testo;
    expect(t).toContain("Ogni station è contata fino al suo ultimo giorno in fattura"); expect(t).not.toContain("23/11");
    expect(conto([fuel("DER1", 20, 100)], [q8("DER1", 22, 10)]).testo).toContain("Di DLO2 non lo so");
  });
  it("in pagina la risposta e i numeri vengono prima di mese e filtri", () => {
    const s = pagina("fatture-amazon/carburante/page.tsx");
    expect(s.indexOf("{risposta.testo}")).toBeLessThan(s.indexOf("<MeseIncompleto "));
    expect(s.indexOf("<MeseIncompleto ")).toBeLessThan(s.indexOf("<SelettoreMese "));
    expect(s).toContain('id="rimborso-q8"');
    // pagina ed Excel leggono la stessa vista; cambiando mese o unità la station e l'unità restano
    expect(s).toContain("<ExportCarburanteKm dati={v} />"); expect(s).toContain("ds={scelta} />"); expect(s).toContain('kml && "unita=kml"');
  });
});

describe("Tagli della mattina: la frase e le tabelle chiuse", () => {
  const g = (nome: string, tagliate: number, pct: number | null): GruppoTagli => ({ chiave: nome, nome, tagliate, volte: 1, giorni: 1, giorniTotali: 1, importo: 0, fatturate: 0, pct });
  it("«delle rotte», mai «delle previste», che nel sito è il forecast", () => {
    expect(fraseTagli({ anno: 2026, tot: g("Totale", 1234, 0.032), giorno: g("lunedì", 400, 0.05), station: null })).toBe("Nel 2026 Amazon ha tagliato la mattina 1.234 rotte (3,2% delle rotte). Taglia di più il lunedì.");
    expect(fraseTagli({ anno: null, tot: g("Totale", 1, 0.08), giorno: g("domenica", 1, 0.1), station: "DER1" })).toBe("In tutti gli anni Amazon ha tagliato la mattina 1 rotta a DER1 (8% delle rotte). Taglia di più la domenica.");
    expect(fraseTagli({ anno: 2026, tot: g("Totale", 10, 0.004), giorno: null, station: null })).toContain(" (0,4% delle rotte).");
    expect(pagina("fatture-amazon/tagli/page.tsx")).not.toMatch(/previste/);
  });
  it("i quattro numeri prima dei pulsanti; le ancore sulle sezioni con il grafico in vista", () => {
    const s = pagina("fatture-amazon/tagli/page.tsx");
    expect(s.indexOf("<NumeroDettaglio ")).toBeLessThan(s.indexOf("Scarica in Excel"));
    for (const id of ["giorni", "mesi", "settimane", "station"]) expect(s).toContain(`<section id="${id}"`);
    expect(s.match(/<Esplodi /g)).toHaveLength(4); expect(s).toContain("aperto={tutteLeSettimane}");
  });
});

describe("consuntivo contabile: ci si arriva e se ne esce", () => {
  it("dopo il salvataggio le pagine che usano il file, solo quelle che si possono aprire", () => {
    const s = pagina("fatture-amazon/rimborsi/consuntivo/page.tsx");
    for (const h of ["/conto-economico?mese={mese}", "/conto-economico/rotta", "/costi/consuntivo?fornitori=1#fornitori", "/fatture-amazon/rimborsi?mese={mese}"]) expect(s).toContain(h);
    expect(s).toContain("puoAprire(user, d.href");
  });
  it("in Quanto ci resta e nei fornitori il collegamento c'è solo per chi può caricare", () => {
    for (const f of ["conto-economico/page.tsx", "costi/consuntivo/page.tsx"]) expect(pagina(f)).toContain('can(user, "import.run") && puoAprire(user, "/fatture-amazon/rimborsi/consuntivo")');
  });
});

it("«a novembre», «ad aprile»", () => { expect([aMese("2026-11"), aMese("2026-04")]).toEqual(["a novembre 2026", "ad aprile 2026"]); });
