import { describe, expect, it } from "vitest";
import { affidabilitaDi, andamento, backtest, fascia, fattori, forecastPerGiorno, guardaAvanti, guardaAvantiTipi, prevedi, prevediTipi, provaStorico, provaStoricoTipi, scegliMetodo, serieGiorni, serieSettimane, storicoDiTipo, storicoMassime, TIPI_ROTTA, unAnnoFa, versoErrore, type GiornoStorico } from "@/domain/forecast/previsioneRotte";
import { addGiorni } from "@/domain/forecast/settimane";
import { furgoniDelGiorno } from "@/domain/fatture/tagli";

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

describe("tipo per tipo: next day, MFN pickup, same day (mele con mele)", () => {
  /**
   * Due station, quasi due anni. Forecast al giorno: next 100, MFN 10, same 20. Rotte vere: next 100%, MFN 150%, same 80% del
   * forecast. Amazon dà l'MFN solo fino alla settimana prossima; next e same fino a due settimane dopo.
   */
  function conTipi(): GiornoStorico[] {
    const out: GiornoStorico[] = [], fineMfn = addGiorni(QUESTA, 13), fine = addGiorni(QUESTA, 27);
    for (const ds of ["DER1", "DLO2"]) for (let d = addGiorni(QUESTA, -7 * 90); d <= addGiorni(QUESTA, 7 * 8 + 6); d = addGiorni(d, 1)) {
      const chiuso = d < OGGI, conFc = d <= fine, fc = { next: 100, mfn: d <= fineMfn ? 10 : 0, same: 20 };
      const tot = fc.next + fc.mfn + fc.same;
      out.push({ data: d, ds, rotte: chiuso ? 100 + 15 + 16 : null, fonte: chiuso ? "fattura" : null, rotteTipi: chiuso ? { next: 100, mfn: 15, same: 16 } : null,
        uso: conFc ? tot : null, settimana: conFc ? tot : null, prima: conFc ? tot : null, tipi: conFc ? { uso: fc, settimana: fc, prima: fc } : undefined });
    }
    return out;
  }
  const DS = ["DER1", "DLO2"];

  it("il forecast per tipo: next = next day meno MFN, MFN a parte, same = mattino + il maggiore del pomeriggio; sommati danno il totale", () => {
    const files = [{ id: "nd", linea: "ND", versione: "2025-01-05", caricatoIl: "a" }, { id: "sd", linea: "SD", versione: "2025-01-05", caricatoIl: "a" }];
    const f = forecastPerGiorno(files, [{ fileId: "nd", ds: "DER1", data: "2025-01-15", nd: 60, swa: 8, sdA: 0, sdB: 0, sdC: 0 }, { fileId: "sd", ds: "DER1", data: "2025-01-15", nd: 0, sdA: 5, sdB: 3, sdC: 4 }]).get("DER1|2025-01-15")!;
    expect(f.tipi!.uso).toEqual({ next: 52, mfn: 8, same: 9 });
    expect(f.uso).toBe(52 + 8 + 9);
  });

  it("SWA/Micro: nel forecast il cargo bike esce dalle next e sta con i ritiri; il totale non cambia (titolare 22/12/2026)", () => {
    const files = [{ id: "nd", linea: "ND", versione: "2025-01-05", caricatoIl: "a" }];
    const f = forecastPerGiorno(files, [{ fileId: "nd", ds: "DLO4", data: "2025-01-15", nd: 60, swa: 0, cargo: 7, sdA: 0, sdB: 0, sdC: 0 }]).get("DLO4|2025-01-15")!;
    expect(f.tipi!.uso).toEqual({ next: 53, mfn: 7, same: 0 });
    expect(f.uso).toBe(60);
  });

  it("SWA/Micro ha l'orizzonte di ogni station: i ritiri di DER1 finiscono prima del cargo bike di DLO4, e dopo mancano (non sono zero)", () => {
    // DER1: ritiri previsti solo fino alla settimana prossima; DLO4: cargo bike previsto fin dove arriva il file
    const base = conTipi().filter((g) => g.ds === "DER1");
    const dlo4 = base.map((g): GiornoStorico => ({ ...g, ds: "DLO4", tipi: g.tipi ? { uso: { next: 100, mfn: 5, same: 20 }, settimana: { next: 100, mfn: 5, same: 20 }, prima: { next: 100, mfn: 5, same: 20 } } : undefined }));
    const mfn = storicoDiTipo([...base, ...dlo4], "mfn");
    const di = (ds: string, d: string) => mfn.find((g) => g.ds === ds && g.data === d)!.uso;
    expect(di("DER1", addGiorni(QUESTA, 13))).toBe(10);
    expect(di("DER1", addGiorni(QUESTA, 14))).toBeNull(); // dopo le sue due settimane manca, anche se DLO4 ha ancora il cargo bike
    expect(di("DLO4", addGiorni(QUESTA, 14))).toBe(5);
    expect(di("DLO4", addGiorni(QUESTA, 27))).toBe(5);
  });

  it("lo storico di un tipo ha le sue rotte e il suo forecast; oltre l'ultima settimana in cui Amazon lo dà, il forecast manca", () => {
    const mfn = storicoDiTipo(conTipi(), "mfn");
    expect(mfn.find((g) => g.data === addGiorni(QUESTA, -7))).toMatchObject({ rotte: 15, uso: 10, prima: 10 });
    expect(mfn.find((g) => g.data === addGiorni(QUESTA, 13))!.uso).toBe(10); // ultimo giorno con l'MFN
    expect(mfn.find((g) => g.data === addGiorni(QUESTA, 14))!.uso).toBeNull(); // dopo: manca, non è zero
    expect(storicoDiTipo(conTipi(), "next").find((g) => g.data === addGiorni(QUESTA, 14))!.uso).toBe(100);
  });

  it("ogni tipo è corretto con il suo rapporto e il totale è la somma dei tre", () => {
    const p = prevediTipi(conTipi(), OGGI, "dopo", DS, DS);
    // next: forecast giusto → 1400; MFN: fa il 150% ma il rapporto è tenuto a 1,4 → 196; same: 80% → 224
    expect(p.perTipo.next.settimana.totale).toBe(1400);
    expect(p.perTipo.mfn.settimana.totale).toBe(196);
    expect(p.perTipo.same.settimana.totale).toBe(224);
    expect(p.settimana.totale).toBe(1400 + 196 + 224);
    expect(p.settimana.forecast).toBe(2 * 7 * 130);
    expect(p.tipiSenza).toEqual([]);
    // con un tipo solo la previsione è la sua
    expect(prevediTipi(conTipi(), OGGI, "dopo", DS, DS, ["same"]).settimana.totale).toBe(224);
    // e una station sola è la metà
    expect(prevediTipi(conTipi(), OGGI, "dopo", ["DER1"], DS).settimana.totale).toBe(700 + 98 + 112);
    // chiusura: fatte nei giorni chiusi + previste negli altri, tipo per tipo
    const c = prevediTipi(conTipi(), OGGI, "chiusura", DS, DS);
    expect(c.settimana.fatte).toBe(2 * 3 * 131);
    expect(c.settimana.totale).toBe(TIPI_ROTTA.reduce((t, k) => t + c.perTipo[k].settimana.totale!, 0));
  });

  it("le prove sommate: l'errore del totale viene dalle stesse settimane dei tre tipi", () => {
    const p = prevediTipi(conTipi(), OGGI, "dopo", DS, DS);
    expect(p.settimaneProvate).toBe(p.perTipo.next.settimaneProvate);
    expect(p.prove[0].reale).toBe(2 * 7 * 131);
    expect(p.erroriDs.map((x) => x.ds)).toEqual(DS);
  });

  it("guardare avanti per tipi: dove Amazon non dà l'MFN lo stima lo storico, e la riga lo dice", () => {
    const s = conTipi(), c = prevediTipi(s, OGGI, "chiusura", DS, DS), d = prevediTipi(s, OGGI, "dopo", DS, DS);
    const { settimane, andamenti } = guardaAvantiTipi(s, OGGI, DS, c, d, 6);
    expect(andamenti.mfn.fattore).toBeCloseTo(1);
    const terza = settimane[2]; // due settimane dopo: next e same dal forecast, MFN dallo storico
    expect(terza.da).toBe("forecast");
    expect(terza.diversi).toEqual(["mfn"]);
    expect(terza.perTipo.mfn).toMatchObject({ forecast: null, da: "storico", attese: 2 * 7 * 15 });
    expect(terza.forecast).toBe(2 * 7 * 120); // il forecast che c'è: next + same
    expect(terza.attese).toBe(terza.perTipo.next.attese! + terza.perTipo.mfn.attese! + terza.perTipo.same.attese!);
    expect(terza.annoFaRotte).toBe(2 * 7 * 131);
    const quinta = settimane[5]; // oltre il forecast: tutto dallo storico
    expect(quinta).toMatchObject({ forecast: null, da: "storico", attese: 2 * 7 * 131, diversi: [] });
    // un tipo solo
    expect(guardaAvantiTipi(s, OGGI, DS, c, d, 6, 0, ["same"]).settimane[5].attese).toBe(2 * 7 * 16);
    const prova = provaStoricoTipi(s, OGGI, DS);
    expect(prova.errore).toBeCloseTo(0);
    expect(prova.perTipo.mfn.settimane).toBeGreaterThan(10);
  });
});

describe("tipo per tipo: i festivi", () => {
  it("un festivo senza righe alla fine dell'ultima settimana del tipo vale zero, non è un forecast che manca", () => {
    // forecast fino a due settimane dopo; l'MFN c'è fino a giovedì della settimana prossima; venerdì e sabato non hanno righe
    const out: GiornoStorico[] = [], gio = addGiorni(QUESTA, 11);
    for (let d = addGiorni(QUESTA, -7 * 40); d <= addGiorni(QUESTA, 20); d = addGiorni(d, 1)) {
      if (d === addGiorni(QUESTA, 12) || d === addGiorni(QUESTA, 13)) continue; // festivi
      const chiuso = d < OGGI, fc = { next: 100, mfn: d <= gio ? 10 : 0, same: 0 };
      out.push({ data: d, ds: "DER1", rotte: chiuso ? 110 : null, fonte: chiuso ? "fattura" : null, rotteTipi: chiuso ? { next: 100, mfn: 10, same: 0 } : null, uso: 110, settimana: 110, prima: 110, tipi: { uso: fc, settimana: fc, prima: fc } });
    }
    const p = prevediTipi(out, OGGI, "dopo", ["DER1"], ["DER1"]);
    expect(p.settimana.senzaForecast).toEqual([]);
    expect(p.perTipo.mfn.settimana.totale).toBe(50); // 5 giorni da 10: i due festivi valgono zero
    expect(p.tipiSenza).toEqual([]);
  });
});

describe("la rotta massima: quanti furgoni servono", () => {
  it("le rotte che occupano un furgone: next senza cargo bike, MFN, e il giro same day più grande", () => {
    expect(furgoniDelGiorno([{ classe: "ND_STANDARD", quantita: 50 }, { classe: "ND_CARGOBIKE", quantita: 4 }, { classe: "ND_SWA", quantita: 3 }, { classe: "SD_A", quantita: 5 }, { classe: "SD_B", quantita: 8 }, { classe: "SD_C", quantita: 6 }, { classe: "EXTRA_ABORT", quantita: 2 }]))
      .toEqual({ next: 50, mfn: 3, same: 8 });
    // il Micro Oversize usa un furgone e sta con i ritiri (SWA/Micro); il cargo bike non usa un furgone
    expect(furgoniDelGiorno([{ classe: "ND_STANDARD", quantita: 50 }, { classe: "ND_CARGOBIKE", quantita: 10 }, { classe: "ND_MICRO", quantita: 1 }])).toEqual({ next: 50, mfn: 1, same: 0 });
    const files = [{ id: "nd", linea: "ND", versione: "2025-01-05", caricatoIl: "a" }, { id: "sd", linea: "SD", versione: "2025-01-05", caricatoIl: "a" }];
    const f = forecastPerGiorno(files, [{ fileId: "nd", ds: "DER1", data: "2025-01-15", nd: 60, swa: 8, cargo: 4, sdA: 0, sdB: 0, sdC: 0 }, { fileId: "sd", ds: "DER1", data: "2025-01-15", nd: 0, sdA: 5, sdB: 3, sdC: 4 }]).get("DER1|2025-01-15")!;
    expect(f.furgoni!.uso).toEqual({ next: 48, mfn: 8, same: 5 }); // come la rotta massima del Cruscotto: 60 − 4 di cargo + il giro same più grande
    expect(f.uso).toBe(60 + 5 + 4); // le rotte della settimana restano quelle di prima
  });

  /** Due station, 60 settimane. Ogni giorno 50 furgoni, il mercoledì 80 (DER1) o 60 (DLO2); il forecast dice 10 in più. Fatture fino a sabato scorso. */
  function conFurgoni(): { giorni: GiornoStorico[]; fino: Record<string, string> } {
    const giorni: GiornoStorico[] = [], ieri = addGiorni(QUESTA, -1);
    for (const [ds, picco] of [["DER1", 80], ["DLO2", 60]] as const) for (let d = addGiorni(QUESTA, -7 * 60); d <= addGiorni(QUESTA, 17); d = addGiorni(d, 1)) {
      const mer = new Date(`${d}T12:00:00Z`).getUTCDay() === 3, v = mer ? picco : 50, fatturato = d <= ieri;
      const fc = { next: v + 10 - 5, mfn: 5, same: 0 }, tot = v + 10;
      giorni.push({ data: d, ds, rotte: fatturato ? v : d < OGGI ? v : null, fonte: fatturato ? "fattura" : d < OGGI ? "giro" : null, rotteTipi: null, furgoniTipi: fatturato ? { next: v - 5, mfn: 5, same: 0 } : null,
        uso: tot, settimana: tot, prima: tot, tipi: { uso: fc, settimana: fc, prima: fc }, furgoni: { uso: fc, settimana: fc, prima: fc } });
    }
    return { giorni, fino: { DER1: ieri, DLO2: ieri } };
  }

  it("una riga per station e settimana, datata il sabato: la massima vera solo se tutta la settimana è in fattura", () => {
    const { giorni, fino } = conFurgoni(), m = storicoMassime(giorni, OGGI, fino);
    const scorsa = m.find((x) => x.ds === "DER1" && x.data === addGiorni(QUESTA, -1))!;
    expect(scorsa).toMatchObject({ rotte: 80, fonte: "fattura", uso: 90, settimana: 90, prima: 90 });
    const questa = m.find((x) => x.ds === "DER1" && x.data === addGiorni(QUESTA, 6))!;
    expect(questa.rotte).toBeNull(); // settimana in corso: i giorni del giro non danno la massima
    expect(questa.uso).toBe(90);
    // il forecast finisce a metà della terza settimana: una settimana coperta a metà non ha una massima
    expect(m.find((x) => x.ds === "DER1" && x.data === addGiorni(QUESTA, 20))!.uso).toBeNull();
    // un tipo solo
    expect(storicoMassime(giorni, OGGI, fino, "mfn").find((x) => x.ds === "DLO2" && x.data === addGiorni(QUESTA, -1))).toMatchObject({ rotte: 5, uso: 5 });
  });

  it("previsione e guarda avanti sono le stesse funzioni; per più station si sommano le massime di ognuna", () => {
    const { giorni, fino } = conFurgoni(), m = storicoMassime(giorni, OGGI, fino), DS = ["DER1", "DLO2"];
    const c = prevedi(m, OGGI, "chiusura", DS, DS), d = prevedi(m, OGGI, "dopo", DS, DS);
    expect(c.settimana.forecast).toBe(90 + 70);
    expect(c.settimana.fatte).toBe(0);
    // la massima vera è sempre 10 sotto il forecast: la correzione la trova (80 + 60), e il forecast puro sbaglia di più
    expect(c.metodo).not.toBe("puro");
    expect(c.settimana.totale).toBe(140);
    expect(prevedi(m, OGGI, "dopo", ["DER1"], DS).settimana.totale).toBe(80);
    const a = guardaAvanti(m, OGGI, DS, c.settimana, d.settimana, 4);
    expect(a.settimane[0]).toMatchObject({ forecast: 160, annoFaRotte: 140, attese: 140, da: "in corso" });
    expect(a.settimane[1]).toMatchObject({ forecast: 160, attese: 140, da: "forecast" });
    expect(a.settimane[2]).toMatchObject({ forecast: null, annoFaRotte: 140, attese: 140, da: "storico" }); // coperta a metà: dallo storico
    expect(a.andamento.fattore).toBeCloseTo(1);
  });
});

describe("in più o in meno", () => {
  it("lo scarto con il segno: positivo = previsto più del vero; la media dice da che parte si sbaglia", () => {
    const v = versoErrore([{ settimana: "a", previsto: 110, reale: 100 }, { settimana: "b", previsto: 95, reale: 100 }, { settimana: "c", previsto: 98, reale: 100 }, { settimana: "d", previsto: 50, reale: 0 }]);
    expect(v.alte).toBe(1);
    expect(v.basse).toBe(2);
    expect(v.medio).toBeCloseTo((10 - 5 - 2) / 3);
    expect(v.medioAlte).toBeCloseTo(10);
    expect(v.medioBasse).toBeCloseTo(-3.5);
    expect(versoErrore([]).medio).toBeNull();
  });
});
