import { describe, expect, it } from "vitest";
import { affidabilitaDi, andamento, backtest, fascia, fattori, forecastPerGiorno, guardaAvanti, prevedi, provaStorico, scegliMetodo, serieGiorni, serieSettimane, unAnnoFa, type GiornoStorico } from "@/domain/forecast/previsioneRotte";
import { addGiorni } from "@/domain/forecast/settimane";

// dati inventati. Domenica 5 gennaio 2025 è l'inizio della prima settimana; «oggi» è un mercoledì dopo 40 settimane.
const DOM0 = "2025-01-05", OGGI = addGiorni(DOM0, 7 * 40 + 3), QUESTA = addGiorni(DOM0, 7 * 40);
/** DER1 fa sempre il 90% del forecast, DLO2 il 100%: forecast 100 al giorno, uguale nelle tre versioni. */
function storico(): GiornoStorico[] {
  const out: GiornoStorico[] = [];
  for (const [ds, quota] of [["DER1", 0.9], ["DLO2", 1]] as const) for (let d = DOM0; d <= addGiorni(QUESTA, 13); d = addGiorni(d, 1)) {
    const chiuso = d < OGGI;
    out.push({ data: d, ds, rotte: chiuso ? 100 * quota : null, fonte: chiuso ? "fattura" : null, uso: 100, settimana: 100, prima: 100 });
  }
  return out;
}

describe("previsione delle rotte", () => {
  it("il forecast com'era: vince la versione più alta non oltre il limite, per linea", () => {
    const files = [{ id: "nd1", linea: "ND", versione: "2025-01-05", caricatoIl: "a" }, { id: "nd2", linea: "ND", versione: "2025-01-12", caricatoIl: "b" }, { id: "sd1", linea: "SD", versione: "2025-01-05", caricatoIl: "a" }];
    const g = (fileId: string, nd: number, sdA = 0, sdB = 0, sdC = 0) => ({ fileId, ds: "DER1", data: "2025-01-15", nd, sdA, sdB, sdC });
    const f = forecastPerGiorno(files, [g("nd1", 50), g("nd2", 60), g("sd1", 0, 5, 3, 4)]).get("DER1|2025-01-15")!;
    expect(f.uso).toBe(60 + 5 + 4); // ultimo next day + same day del mattino + il maggiore dei due cicli del pomeriggio
    expect(f.settimana).toBe(69); // mercoledì 15: la sua domenica è il 12, la versione del 12 vale
    expect(f.prima).toBe(50 + 9); // la settimana prima c'era solo la versione del 5
    expect(forecastPerGiorno(files, []).size).toBe(0);
  });

  it("il fattore è rotte vere ÷ forecast nelle settimane già note, e senza storico vale 1", () => {
    const s = storico();
    expect(fattori(s, QUESTA, "chiusura", "ds8")("DER1", QUESTA)).toBeCloseTo(0.9);
    expect(fattori(s, QUESTA, "chiusura", "ds8")("DLO2", QUESTA)).toBeCloseTo(1);
    expect(fattori(s, QUESTA, "chiusura", "misto4")("DER1", QUESTA)).toBeCloseTo((0.9 + 0.95) / 2);
    expect(fattori(s, QUESTA, "chiusura", "puro")("DER1", QUESTA)).toBe(1);
    expect(fattori([], QUESTA, "dopo", "ds8")("DER1", QUESTA)).toBe(1);
    // un rapporto assurdo non comanda: resta dentro i limiti
    const matto = s.map((g) => (g.ds === "DER1" && g.rotte !== null ? { ...g, rotte: 10 } : g));
    expect(fattori(matto, QUESTA, "chiusura", "ds8")("DER1", QUESTA)).toBe(0.6);
  });

  it("la prova sulle settimane passate sceglie il metodo che sbaglia meno; a parità il più semplice", () => {
    const esiti = backtest(storico(), "dopo", OGGI);
    const puro = esiti.find((e) => e.metodo === "puro")!, ds26 = esiti.find((e) => e.metodo === "ds26")!;
    expect(puro.settimane).toBe(40 - 26 - 1);
    expect(puro.errore).toBeCloseTo((1400 - 1330) / 1330 * 100); // forecast 1400, vere 630 + 700
    expect(ds26.errore).toBeCloseTo(0);
    expect(scegliMetodo(esiti)!.errore).toBeCloseTo(0);
    expect(scegliMetodo(esiti.filter((e) => e.metodo === "puro" || e.metodo === "ds4"), 6)!.metodo).toBe("ds4");
    expect(scegliMetodo([{ ...puro, errore: 4.1 }, { ...ds26, errore: 4.05 }])!.metodo).toBe("puro"); // entro un decimo vince il più semplice
    expect(scegliMetodo(esiti, 99)).toBeNull(); // troppe poche prove: nessun metodo
    expect([affidabilitaDi(2), affidabilitaDi(5), affidabilitaDi(9), affidabilitaDi(null)]).toEqual(["alta", "media", "bassa", null]);
  });

  it("una settimana con un giorno senza rotte non entra nelle prove (mancante non è zero)", () => {
    const s = storico(), buco = addGiorni(DOM0, 7 * 30 + 2);
    const esiti = backtest(s.map((g) => (g.data === buco && g.ds === "DLO2" ? { ...g, rotte: null, fonte: null } : g)), "dopo", OGGI);
    expect(esiti[0].settimane).toBe(40 - 26 - 1 - 1);
  });

  it("chiusura della settimana in corso: fatte + previste; la settimana dopo: tutta prevista", () => {
    const s = storico(), tutte = ["DER1", "DLO2"];
    const c = prevedi(s, OGGI, "chiusura", tutte, tutte);
    expect(c.settimana.fatte).toBe(3 * 90 + 3 * 100); // domenica, lunedì, martedì
    expect(c.settimana.previste).toBe(4 * 90 + 4 * 100);
    expect(c.settimana.totale).toBe(7 * 190);
    expect(c.settimana.forecast).toBe(1400);
    const d = prevedi(s, OGGI, "dopo", ["DER1"], tutte);
    expect([d.settimana.fatte, d.settimana.totale, d.settimana.forecast]).toEqual([0, 630, 700]);
    expect(d.settimana.senzaForecast).toEqual([]);
  });

  it("per una station sola errore e fascia sono i suoi, non quelli del totale", () => {
    // DER1 un po' sopra e un po' sotto il forecast a settimane alterne, DLO2 al contrario: sul totale gli scarti si annullano
    const alterno = storico().map((g) => { if (g.rotte === null) return g; const pari = Math.floor((Date.parse(g.data) - Date.parse(DOM0)) / (7 * 86400000)) % 2 === 0; return { ...g, rotte: g.ds === "DER1" ? (pari ? 110 : 90) : pari ? 90 : 110 }; });
    const tutte = ["DER1", "DLO2"];
    const insieme = prevedi(alterno, OGGI, "dopo", tutte, tutte), sola = prevedi(alterno, OGGI, "dopo", ["DER1"], tutte);
    expect(insieme.errore).toBeCloseTo(0);
    expect(sola.errore!).toBeGreaterThan(8);
    expect(sola.affidabilita).toBe("bassa");
    expect(insieme.erroriDs.map((x) => x.ds)).toEqual(tutte);
    expect(insieme.erroriDs[0].errore).toBeCloseTo(sola.errore!);
    expect(insieme.erroreTotale).toBeCloseTo(0);
    expect(sola.settimana.a! - sola.settimana.da!).toBeGreaterThan(insieme.settimana.a! - insieme.settimana.da!); // fascia più larga
  });

  it("un giorno dentro l'orizzonte del forecast senza righe è un festivo; oltre l'orizzonte il dato manca", () => {
    const tutte = ["DER1", "DLO2"], festivo = addGiorni(QUESTA, 9);
    const senzaFestivo = storico().map((g) => (g.data === festivo ? { ...g, uso: null, settimana: null, prima: null } : g));
    const p = prevedi(senzaFestivo, OGGI, "dopo", tutte, tutte);
    expect(p.settimana.senzaForecast).toEqual([]);
    expect(p.settimana.totale).toBe(6 * 190);
    const corto = storico().map((g) => (g.ds === "DLO2" && g.data > addGiorni(QUESTA, 8) ? { ...g, uso: null, settimana: null, prima: null } : g));
    expect(prevedi(corto, OGGI, "dopo", tutte, tutte).settimana.senzaForecast).toEqual(["DLO2"]);
  });

  it("la fascia viene dagli scarti delle prove e serve almeno qualche prova", () => {
    expect(fascia([])).toBeNull();
    const f = fascia(Array.from({ length: 11 }, (_, i) => ({ settimana: String(i), previsto: 100, reale: 95 + i })))!;
    expect(f.basso).toBeCloseTo(-0.04); expect(f.alto).toBeCloseTo(0.04);
  });

  it("le serie da disegnare: il giorno senza dato resta vuoto, oggi è provvisorio, la previsione sta a parte", () => {
    const s = storico().map((g) => (g.data === OGGI && g.ds === "DER1" ? { ...g, rotte: 40, fonte: "oggi" as const } : g)), tutte = ["DER1", "DLO2"];
    const c = prevedi(s, OGGI, "chiusura", tutte, tutte), d = prevedi(s, OGGI, "dopo", tutte, tutte);
    const giorni = serieGiorni(s, OGGI, tutte, c.giorni);
    expect(giorni).toHaveLength(21);
    expect(giorni[0]).toMatchObject({ forecast: 200, rotte: 190, previsione: null, provvisorio: false });
    const oggi = giorni.find((g) => g.data === OGGI)!;
    expect(oggi).toMatchObject({ forecast: 200, rotte: 40, provvisorio: true, previsione: 190 });
    expect(giorni.at(-1)).toMatchObject({ rotte: null, previsione: 190 });
    const sett = serieSettimane(s, OGGI, tutte, c.settimana, d.settimana);
    expect(sett.at(-1)).toMatchObject({ domenica: addGiorni(QUESTA, 7), rotte: null, previsione: 1330 });
    expect(sett.at(-2)).toMatchObject({ domenica: QUESTA, completa: false, previsione: 1330 });
    expect(sett.at(-3)).toMatchObject({ forecast: 1400, rotte: 1330, completa: true, previsione: null });
  });
});

describe("guardare avanti: forecast, un anno fa, quanto mi aspetto", () => {
  // due anni di rotte: l'anno scorso 100 al giorno, quest'anno 110 (+10%); il forecast arriva fino alla fine della terza settimana
  const OGGI2 = "2027-01-13", DOM = "2027-01-10"; // mercoledì
  const righe: GiornoStorico[] = [];
  for (let d = "2025-06-01"; d <= "2027-04-30"; d = addGiorni(d, 1)) for (const ds of ["DER1", "DLO2"]) {
    const nuova = ds === "DLO2" && d < "2026-03-01"; // DLO2 un anno fa non c'era ancora fino a marzo
    const passato = d < OGGI2, fc = d >= "2026-01-11" && d <= addGiorni(DOM, 20) ? 105 : null;
    if (nuova && !fc) continue;
    righe.push({ data: d, ds, rotte: passato && !nuova ? (d >= "2026-06-01" ? 110 : 100) : null, fonte: passato && !nuova ? "fattura" : null, uso: fc, settimana: fc, prima: fc });
  }
  const tutte = ["DER1", "DLO2"];

  it("l'andamento confronta le stesse station nei due anni", () => {
    expect(unAnnoFa("2027-01-10")).toBe("2026-01-11");
    const a = andamento(righe, OGGI2, tutte);
    expect(a.settimane).toBe(8);
    expect(a.fattore).toBeCloseTo(1.1); // DLO2 un anno fa non c'era: resta fuori da tutti e due i lati, non gonfia la crescita
    expect(andamento([], OGGI2, tutte).fattore).toBeNull();
  });

  it("con il forecast comanda il forecast, senza si usa lo storico, senza niente resta vuoto", () => {
    const c = prevedi(righe, OGGI2, "chiusura", ["DER1"], tutte), d = prevedi(righe, OGGI2, "dopo", ["DER1"], tutte);
    const { settimane } = guardaAvanti(righe, OGGI2, ["DER1"], c.settimana, d.settimana, 6, 2);
    expect(settimane.map((x) => x.da)).toEqual([null, null, "in corso", "forecast", "forecast", "storico", "storico", "storico", "storico"]);
    expect(settimane[0]).toMatchObject({ rotte: 770, attese: null, annoFaRotte: 700 });
    expect(settimane[2].rotte).toBeNull(); // la settimana in corso non è una riga di rotte vere
    expect(settimane[3]).toMatchObject({ forecast: 735, forecastCompleto: true, annoFaRotte: 700, annoFaForecast: 735 });
    expect(settimane[5]).toMatchObject({ forecast: null, forecastCompleto: false, annoFaRotte: 700, attese: 770 }); // 700 × 1,1
    const vuoto = guardaAvanti(righe.filter((g) => g.data >= "2026-12-01"), OGGI2, ["DER1"], c.settimana, d.settimana, 6).settimane.at(-1)!;
    expect([vuoto.annoFaRotte, vuoto.attese, vuoto.da]).toEqual([null, null, null]); // senza un anno fa non si inventa
  });

  it("la stima dallo storico si prova sulle settimane passate", () => {
    const p = provaStorico(righe, OGGI2, ["DER1"]);
    expect(p.settimane).toBeGreaterThan(10);
    expect(p.errore!).toBeLessThan(6); // crescita costante: sbaglia solo dove l'andamento sta cambiando
  });
});
