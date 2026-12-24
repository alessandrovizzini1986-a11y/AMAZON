import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { riassuntoCapacita, riassuntoCosti, riassuntoFatturato, riassuntoPacco, riassuntoRottaMassima, riassuntoRotte, sottoForecast } from "@/app/(app)/cruscotto/sintesi";
import { riassuntoSezioni } from "@/app/(app)/home/sintesi";
import { riassuntoCarico } from "@/domain/carico";

/** Cruscotto e Da fare: aperto quello di ogni giorno, il resto chiuso con i numeri nella riga. Station e numeri inventati. */
const flotta = (totale: number | null) => ({ attivi: totale, sostitutivi: 0, officina: 0, totale }) as never;
const sett = (week: number, perDs: Record<string, number | null>, parziale = false) => ({ week, parziale, perDs: Object.fromEntries(Object.entries(perDs).map(([k, v]) => [k, v === null ? null : { valore: v, parziale: false }])) });

describe("Cruscotto: le righe chiuse", () => {
  it("rotte contro forecast: il giallo da −5% in giù resta nella riga", () => {
    expect(riassuntoRotte({ rotte: 930, forecast: 1000, differenzaPct: -7 })).toEqual({ avviso: "Sotto il forecast del 7,0%.", tono: "warn", testo: "930 rotte contro 1.000 previste negli stessi giorni, tutti i tipi insieme." });
    expect(riassuntoRotte({ rotte: 951, forecast: 1000, differenzaPct: -4.9 })).toEqual({ testo: "951 rotte contro 1.000 previste negli stessi giorni, tutti i tipi insieme: −4,9%." });
    expect([sottoForecast(-5), sottoForecast(-4.9), sottoForecast(null)]).toEqual([true, false, false]);
  });
  it("capacità: quello che manca è «—», non zero", () => {
    expect(riassuntoCapacita({ flotta: flotta(120), rottaMax: { valore: 100, week: 52, settimana: "2026-12-20", parziale: false }, sic: 80, std: 40 }).testo).toBe("120 furgoni, rotta massima 100 nella settimana 52, 80 dipendenti e 40 somministrati.");
    expect(riassuntoCapacita({ flotta: flotta(null), rottaMax: null, sic: null, std: 0 }).testo).toBe("— furgoni, rotta massima —, — dipendenti e 0 somministrati.");
  });
  it("rotta massima: dice dove i furgoni non bastano, e «bastano» solo se c'è tutto", () => {
    const righe = [{ ds: "AA1", flotta: flotta(50) }, { ds: "BB2", flotta: flotta(20) }];
    expect(riassuntoRottaMassima(righe, [sett(52, { AA1: 50, BB2: 20 }), sett(1, { AA1: 40, BB2: 10 })])).toEqual({ testo: "In ogni station i furgoni bastano, dalla settimana 52 alla 1." });
    expect(riassuntoRottaMassima(righe, [sett(52, { AA1: 51, BB2: 20 }), sett(1, { AA1: 60, BB2: 21 })])).toEqual({ avviso: "I furgoni non bastano a AA1 (settimane 52 e 1) e BB2 (settimana 1).", tono: "danger", testo: "" });
    expect(riassuntoRottaMassima(righe, [sett(52, { AA1: 40, BB2: null }, true)])).toEqual({ testo: "Nelle altre station i furgoni bastano. Di BB2 non so dirlo: manca un dato. Il forecast della settimana 52 è parziale." });
    expect(riassuntoRottaMassima([{ ds: "AA1", flotta: flotta(null) }], [sett(52, { AA1: 40 })]).testo).toBe("Non so dire se i furgoni bastano: manca un dato.");
    expect(riassuntoRottaMassima(righe, []).testo).toBe("Nessun forecast caricato per queste settimane.");
    expect(riassuntoRottaMassima(righe, [], true).testo).toBe("Il forecast in questo momento non si legge.");
  });
  it("fatturato: mese in corso, ultimo mese completo e rotte contro il forecast", () => {
    const x = { mesePrec: "2026-11", meseCorr: "2026-12", fattPrec: 200000, fattCorr: 90000, variazione: 2.5, controForecast: -3 };
    expect(riassuntoFatturato(x).testo).toBe("Dicembre 2026 90.000 € finora (+2,5% su novembre 2026, stessi giorni), novembre 2026 200.000 €. Rotte di dicembre 2026 contro il forecast: −3,0%.");
    expect(riassuntoFatturato({ ...x, meseCorr: null, fattCorr: null, controForecast: null }).testo).toBe("Novembre 2026 200.000 €.");
    expect(riassuntoFatturato({ ...x, mesePrec: null, meseCorr: null }).testo).toBe("Nessuna fattura caricata.");
    expect(riassuntoFatturato({ ...x, nonLette: true }).testo).toBe("Le fatture in questo momento non si leggono.");
  });
  it("costi per rotta: cosa resta a carico e i mesi senza personale", () => {
    const t = { mezziRotta: 30, carbLordo: 9.5, carbNetto: 0.4, persTotRotta: 150 };
    expect(riassuntoCosti(t)).toEqual({ testo: "Per rotta: personale 150,00 €; furgoni 30,00 €; carburante 9,50 €, di cui 0,40 € a tuo carico." });
    expect(riassuntoCosti({ ...t, carbNetto: -0.1 }, 2)).toEqual({ avviso: "Manca il costo del personale di 2 mesi.", tono: "warn", testo: "Per rotta: personale 150,00 €; furgoni 30,00 €; carburante 9,50 €, coperto dal rimborso di Amazon." });
    expect(riassuntoCosti({ mezziRotta: null, carbLordo: null, carbNetto: null, persTotRotta: null }).testo).toBe("Per rotta: personale —; furgoni —; carburante —.");
  });
  it("costo per pacco: quanto resta, o quanto ci rimettiamo", () => {
    const x = { mese: "2026-11", costo: 1.2, ricavo: 1.3, margine: 0.1 };
    expect(riassuntoPacco(x)).toEqual({ testo: "A novembre 2026 un pacco spedito costa 1,200 € e rende 1,300 €: restano 0,100 €." });
    expect(riassuntoPacco({ ...x, ricavo: 1.1, margine: -0.1, fermiAl: "2026-12-01" })).toEqual({ avviso: "Ci rimettiamo 0,100 € a pacco. Dati del portale fermi al 01/12/2026.", tono: "danger", testo: "A novembre 2026 un pacco spedito costa 1,200 € e rende 1,100 €." });
    expect(riassuntoPacco({ ...x, ricavo: null, margine: null, fermiAl: "2026-12-01" })).toMatchObject({ tono: "warn", testo: "A novembre 2026 un pacco spedito costa 1,200 € e rende —: restano —." });
  });
});

describe("Cruscotto: cosa è aperto e cosa è chiuso", () => {
  const t = readFileSync("src/app/(app)/cruscotto/page.tsx", "utf8");
  it("i sei punti a cui portano le altre pagine stanno sulla sezione chiusa, una volta sola", () => {
    for (const id of ["rvf", "cap", "rm", "fat", "cos", "cpp"]) {
      expect(t.split(`id="${id}"`).length - 1, id).toBe(1); expect(t, id).toContain(`<Esplodi id="${id}"`); expect(t, id).not.toContain(`aria-labelledby="${id}"`);
    }
  });
  it("furgoni a casa, novità, ROL e station restano aperti, prima di quello che è chiuso", () => {
    const posti = ['id="casa"', 'id="nov"', 'id="rolexf"', 'id="st"'].map((x) => t.indexOf(x));
    expect(posti.every((p, i) => p > 0 && (i === 0 || p > posti[i - 1]))).toBe(true);
    expect(posti[3]).toBeLessThan(t.indexOf("<Esplodi id=")); expect(t).toContain("<AttivaNotifiche />");
  });
  it("un collegamento a un punto della stessa pagina non passa da Next: altrimenti la sezione resta chiusa", () => {
    expect(readFileSync("src/components/panoramica/Pezzi.tsx", "utf8")).toContain('href.startsWith("#") ? <a ');
    expect(t).toContain('if (href.startsWith("#")) return <a ');
    expect(t).not.toMatch(/<Link[^>]*href="#/);
  });
});

describe("Da fare: carico delle settimane e tutte le sezioni", () => {
  const r = (settimana: string, totale: number, collo = false) => ({ settimana, totale, collo });
  it("il carico dice quante scadenze e la settimana più piena; senza scadenze niente riga", () => {
    expect(riassuntoCarico([r("2026-12-20", 0), r("2026-12-27", 0)])).toBeNull();
    expect(riassuntoCarico([r("2026-12-20", 0), r("2026-12-27", 1)])).toEqual({ testo: "Una scadenza, nella settimana dal 27/12." });
    expect(riassuntoCarico([r("2026-12-20", 3), r("2026-12-27", 30, true), r("2027-01-03", 2)])).toEqual({ testo: "35 scadenze; la settimana più piena è quella dal 27/12, con 30.", avviso: "Una settimana è molto più piena delle altre." });
    expect(riassuntoCarico([r("2026-12-20", 20, true), r("2026-12-27", 20, true)])!.avviso).toBe("2 settimane sono molto più piene delle altre.");
  });
  it("tutte le sezioni: quante pagine e quanti gruppi", () => {
    expect(riassuntoSezioni([{ items: [1, 2] }, { items: [3] }])).toBe("Le 3 pagine che puoi aprire, in 2 gruppi, come nel menu.");
    expect(riassuntoSezioni([{ items: [1] }])).toBe("Una pagina che puoi aprire, in un gruppo, come nel menu.");
  });
  it("il carico tiene il suo punto (ci portano le decisioni e la panoramica delle persone), una volta sola", () => {
    const c = readFileSync("src/components/CaricoSettimane.tsx", "utf8"), h = readFileSync("src/app/(app)/home/page.tsx", "utf8");
    expect(c.split('id="carico"').length - 1).toBe(1); expect(c).toContain('<Esplodi id="carico"');
    expect(h).toContain('<Esplodi id="sezioni"'); expect(h).toContain("data-tour={`gruppo-${g.id}`}");
  });
  it("il giro guidato apre la sezione chiusa che contiene la tappa, prima di indicarla", () => {
    const g = readFileSync("src/components/Tour.tsx", "utf8");
    expect(g).toContain("apriSezioni(inSezioneChiusa(passo.bersaglio!)); el = trova(passo.bersaglio!);");
    // una tappa facoltativa dentro una sezione chiusa c'è: non si salta
    expect(g).toContain("trova(p.bersaglio) || inSezioneChiusa(p.bersaglio)");
  });
});
