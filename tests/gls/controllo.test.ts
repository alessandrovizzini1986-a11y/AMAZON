import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { confrontoGiorno, confrontoPeriodo, giornoAnnoPrima, meseAnnoPrima, settimanaAnnoPrima, chiaveWeek, colorePerformance, controlloGiornaliero, errorePrevisione, frecciaDi, giorniCheNonTornano, gruppiConVolumiInPiu, gruppiSommati, gruppoDellaRiga, gruppoDiTipo, mesiConRotte, perMezzo, riepilogo, settimanaIso, sogliePerformance, type GruppoMezzo, type ReportDelGiorno, type TotaleGruppo, type TotaleMandato } from "@/domain/gls/controllo";
import { conVolumiInPiu } from "@/domain/gls/rotte";

const csv = (f: string) => { const r = readFileSync(f, "utf8").trim().split(/\r?\n/).map((x) => x.split(";")); return r.slice(1).map((x) => Object.fromEntries(r[0].map((h, i) => [h, x[i] ?? ""])) as Record<string, string>); };
const num = (s: string) => (s === "" ? null : Number(s));
const tot = (data: string, rotte: number, affidate: number, consegnate: number, rit = 0): TotaleMandato => ({ data, rotte, affidate, consegnate, nonConsegnate: affidate - consegnate, ritiriFatti: rit, ritiriNonFatti: 0, stopConsegne: 0, stopRitiri: 0 });

describe("controllo giornaliero GLS: settimana ISO", () => {
  it("il 2026 ha 53 settimane e l'1–3 gennaio 2027 sono ancora la W53", () => {
    expect(settimanaIso("2026-01-01")).toEqual({ anno: 2026, week: 1 });
    expect(settimanaIso("2026-12-22")).toEqual({ anno: 2026, week: 52 });
    expect(settimanaIso("2026-12-31")).toEqual({ anno: 2026, week: 53 });
    expect(settimanaIso("2027-01-03")).toEqual({ anno: 2026, week: 53 });
    expect(settimanaIso("2027-01-04")).toEqual({ anno: 2027, week: 1 });
    expect(settimanaIso("2025-12-29")).toEqual({ anno: 2026, week: 1 });
    expect(chiaveWeek("2026-03-02")).toBe("2026-W10");
  });
});

describe("controllo giornaliero GLS: regole (dati inventati)", () => {
  it("un giorno senza mandato non ha volumi: manca, non è zero", () => {
    const r = controlloGiornaliero([tot("2026-03-02", 10, 500, 450)], [], [{ data: "2026-03-02", fcast: 400 }, { data: "2026-03-03", fcast: 600 }, { data: "2026-03-04", fcast: 0 }], []);
    expect(r.map((g) => g.data)).toEqual(["2026-03-02", "2026-03-03", "2026-03-04"]);
    expect(r[0].volumi?.performance).toBeCloseTo(0.9); expect(r[0].scostamento).toBe(100); expect(r[0].scostamentoPct).toBeCloseTo(0.25);
    expect(r[1].haMandato).toBe(false); expect(r[1].volumi).toBeNull(); expect(r[1].scostamento).toBeNull(); expect(r[1].operativo).toBe(false);
    expect(r[2].fcast).toBe(0); expect(r[2].scostamentoPct).toBeNull(); // forecast zero = giorno chiuso
    expect(r[0].presentiLog).toBeNull(); expect(r[0].report).toBeNull(); expect(r[0].assenzePct.malattie).toBeNull();
  });
  it("le assenze sono in quota sull'organico del giorno; un report non compilato non crea il giorno", () => {
    const rep = (data: string, x: Partial<ReportDelGiorno>): ReportDelGiorno => ({ data, giri: null, backlog9002: null, malattie: null, ferie: null, permessi: null, altro: null, autIndeterminati: null, autDeterminati: null, totAutisti: null, ...x });
    const r = controlloGiornaliero([], [rep("2026-03-02", { giri: 80, totAutisti: 100, malattie: 5, ferie: 3 }), rep("2026-03-03", {})], [], [{ data: "2026-03-02", presenti: 84 }]);
    expect(r).toHaveLength(1);
    expect(r[0].assenzePct).toEqual({ malattie: 0.05, ferie: 0.03, permessi: null, altro: null }); expect(r[0].presentiLog).toBe(84); expect(r[0].report?.backlog9002).toBeNull();
  });
  it("le medie sono somma diviso somma, mai media di medie; il forecast del riepilogo conta solo i giorni con il mandato", () => {
    const r = controlloGiornaliero([tot("2026-03-02", 10, 1000, 900, 50), tot("2026-03-03", 2, 100, 50, 10)], [], [{ data: "2026-03-02", fcast: 800 }, { data: "2026-03-04", fcast: 5000 }], []);
    const t = riepilogo(r);
    expect(t.rotte).toBe(12); expect(t.giorniOperativi).toBe(2); expect(t.giorniConMandato).toBe(2);
    expect(t.performance).toBeCloseTo(950 / 1100); expect(t.performance).not.toBeCloseTo((0.9 + 0.5) / 2);
    expect(t.affidatePerRotta).toBeCloseTo(1100 / 12); expect(t.totalePerRotta).toBeCloseTo(1160 / 12);
    expect(t.fcast).toBe(800); expect(t.scostamentoPct).toBeCloseTo(0.25);
    expect(riepilogo([]).performance).toBeNull(); expect(riepilogo([]).fcast).toBeNull();
  });
  it("sabati e giorni di sciopero non entrano nelle medie; la previsione è la media dei cinque giorni buoni prima", () => {
    // lun 2 – ven 6 marzo buoni, sab 7 fuori, lun 9 sciopero (meno della metà delle rotte), mar 10 buono
    const giorni = [tot("2026-03-02", 80, 1000, 900), tot("2026-03-03", 80, 1000, 900), tot("2026-03-04", 80, 1000, 900), tot("2026-03-05", 80, 1000, 900), tot("2026-03-06", 80, 1000, 900),
      tot("2026-03-07", 30, 1000, 100), tot("2026-03-09", 20, 1000, 100), tot("2026-03-10", 80, 1000, 950)];
    const r = controlloGiornaliero(giorni, [], [{ data: "2026-03-11", fcast: 900 }], []), per = new Map(r.map((g) => [g.data, g]));
    expect(per.get("2026-03-05")!.perfMedia5).toBeNull(); expect(per.get("2026-03-06")!.perfMedia5).toBeCloseTo(0.9); expect(per.get("2026-03-06")!.perfPrevista).toBeNull();
    expect(per.get("2026-03-07")!.anomalo).toBe(false); expect(per.get("2026-03-07")!.perfMedia5).toBeCloseTo(0.9);
    expect(per.get("2026-03-09")!.anomalo).toBe(true); expect(per.get("2026-03-09")!.perfPrevista).toBeCloseTo(0.9);
    expect(per.get("2026-03-10")!.perfMedia5).toBeCloseTo(4550 / 5000); expect(per.get("2026-03-10")!.perfTendenza).toBeNull();
    expect(per.get("2026-03-11")!.perfPrevista).toBeCloseTo(4550 / 5000); // giorno futuro: solo forecast e previsione
  });
  it("freccia stabile entro mezzo punto; senza soglia nessun colore", () => {
    expect(frecciaDi(null)).toBeNull(); expect(frecciaDi(0.004)).toBe("stabile"); expect(frecciaDi(-0.004)).toBe("stabile"); expect(frecciaDi(0.006)).toBe("su"); expect(frecciaDi(-0.02)).toBe("giu");
    const pochi = controlloGiornaliero([tot("2026-03-02", 80, 1000, 900)], [], [], []), s = sogliePerformance(pochi, "2026-03-10");
    expect(s.giallo).toBeNull(); expect(s.campione).toBe(1); expect(colorePerformance(0.5, s)).toBeNull();
    expect(colorePerformance(0.9, { giallo: 0.88, rosso: 0.85, mediana: 0.9, campione: 200, dal: null, al: null })).toBe("verde");
    expect(colorePerformance(0.87, { giallo: 0.88, rosso: 0.85, mediana: 0.9, campione: 200, dal: null, al: null })).toBe("giallo");
    expect(colorePerformance(0.8, { giallo: 0.88, rosso: 0.85, mediana: 0.9, campione: 200, dal: null, al: null })).toBe("rosso");
    expect(colorePerformance(null, { giallo: 0.88, rosso: 0.85, mediana: 0.9, campione: 200, dal: null, al: null })).toBeNull();
  });
});

// I numeri attesi di tutto il 2026 preparati dal titolare (docs/gls/dati_2026): dai volumi di ogni giorno il sito deve
// ricavare le stesse settimane, medie, scostamenti, tendenze e previsioni. È la prova di accettazione 3 della specifica,
// per le colonne che non dipendono dal tipo di mezzo.
describe("controllo giornaliero GLS: i numeri attesi del 2026", () => {
  const att = csv("docs/gls/dati_2026/controllo_giornaliero_2026.csv");
  const totali: TotaleMandato[] = att.filter((a) => a.affidate !== "").map((a) => ({ data: a.data, rotte: +a.rotte, affidate: +a.affidate, consegnate: +a.consegnate, nonConsegnate: +a.non_consegnate, ritiriFatti: +a.ritiri_fatti, ritiriNonFatti: +a.ritiri_affidati - +a.ritiri_fatti, stopConsegne: +a.stop_consegne, stopRitiri: +a.stop_ritiri }));
  const report: ReportDelGiorno[] = att.map((a) => ({ data: a.data, giri: num(a.rotte_report), backlog9002: num(a.backlog_9002), malattie: num(a.malattie), ferie: num(a.ferie), permessi: num(a.permessi), altro: num(a.altro), autIndeterminati: num(a.aut_indeterminati), autDeterminati: num(a.aut_determinati), totAutisti: num(a.tot_autisti) }));
  const forecast = att.filter((a) => a.fcast !== "").map((a) => ({ data: a.data, fcast: +a.fcast }));
  const presenti = att.filter((a) => a.presenti_log !== "").map((a) => ({ data: a.data, presenti: +a.presenti_log }));
  const righe = controlloGiornaliero(totali, report, forecast, presenti), per = new Map(righe.map((g) => [g.data, g]));

  it("ogni giorno ha settimana, medie, scostamenti, tendenza e previsione uguali agli attesi", () => {
    expect(att.length).toBe(304);
    const diversi: string[] = [];
    const uguale = (a: number | null, b: number | null | undefined, tol: number) => (a === null || b == null ? a === (b ?? null) : Math.abs(a - b) <= tol);
    for (const a of att) {
      const g = per.get(a.data);
      if (!g) { diversi.push(`${a.data}: manca`); continue; }
      const prove: [string, number | null | undefined, number][] = [
        ["anno_iso", g.annoIso, 0], ["week", g.week, 0], ["performance", g.volumi?.performance, 6e-5], ["perc_ritiri_fatti", g.volumi?.percRitiriFatti, 6e-5],
        ["affidate_per_rotta", g.volumi?.affidatePerRotta, 6e-3], ["ritiri_per_rotta", g.volumi?.ritiriPerRotta, 6e-3], ["totale_per_rotta", g.volumi?.totalePerRotta, 6e-3],
        ["scostamento_fcast", g.scostamento, 0], ["scostamento_fcast_perc", g.scostamentoPct, 6e-5], ["malattie_perc", g.assenzePct.malattie, 6e-5], ["ferie_perc", g.assenzePct.ferie, 6e-5],
        ["permessi_perc", g.assenzePct.permessi, 6e-5], ["altro_perc", g.assenzePct.altro, 6e-5], ["perf_media_5", g.perfMedia5, 6e-5], ["perf_tendenza", g.perfTendenza, 6e-5], ["perf_prevista", g.perfPrevista, 6e-5],
      ];
      for (const [c, v, tol] of prove) if (!uguale(num(a[c]), v, tol)) diversi.push(`${a.data} ${c}: atteso ${a[c] || "—"}, sito ${v ?? "—"}`);
      if (a.giorno !== g.giorno) diversi.push(`${a.data}: giorno`);
      if ((a.giorno_operativo === "1") !== g.operativo) diversi.push(`${a.data}: operativo`);
      if ((a.giorno_anomalo === "1") !== g.anomalo) diversi.push(`${a.data}: anomalo`);
    }
    expect(diversi).toEqual([]);
  });
  it("rotte e giorni operativi per mese sono quelli della tabella del titolare", () => {
    const mesi = new Map(mesiConRotte(righe).map((m) => [m.mese, m]));
    for (const a of csv("docs/gls/dati_2026/rotte_per_mese_2026.csv")) {
      expect([a.mese, mesi.get(a.mese)?.rotte, mesi.get(a.mese)?.giorniOperativi]).toEqual([a.mese, +a.rotte, +a.giorni_operativi]);
      // i pacchi: il riepilogo del titolare somma solo i giorni operativi; il sito somma tutte le righe del mese (il totale è la
      // somma delle righe in pagina). Cambia solo gennaio, di un pacco: il 2/1 non ha rotte ma ha un pacco affidato.
      const fuori = righe.filter((g) => g.data.startsWith(a.mese) && g.volumi && !g.operativo).reduce((t, g) => t + g.volumi!.affidate, 0);
      expect(mesi.get(a.mese)!.affidate - fuori).toBe(+a.affidate); expect(fuori).toBe(a.mese === "2026-01" ? 1 : 0);
      if (a.rotte_tabella_alessandro) expect([mesi.get(a.mese)?.rotte, mesi.get(a.mese)?.giorniOperativi]).toEqual([+a.rotte_tabella_alessandro, +a.giorni_tabella_alessandro]);
    }
  });
  it("il giorno di esempio della specifica: 22/12/2026", () => {
    const g = per.get("2026-12-22")!;
    expect([g.week, g.giorno, g.fcast, g.volumi?.rotte, g.volumi?.affidate, g.volumi?.ritiriAffidati, g.report?.backlog9002]).toEqual([52, "mar", 5435, 79, 4309, 510, 5]);
    expect(g.scostamentoPct! * 100).toBeCloseTo(-20.7, 1); expect(g.volumi!.affidatePerRotta).toBeCloseTo(54.5, 1); expect(g.volumi!.ritiriPerRotta).toBeCloseTo(6.5, 1); expect(g.volumi!.totalePerRotta).toBeCloseTo(61.0, 1);
    expect(g.volumi!.performance! * 100).toBeCloseTo(93.3, 1); expect(g.perfMedia5! * 100).toBeCloseTo(91.9, 1);
    expect([g.report?.malattie, g.report?.ferie, g.report?.permessi, g.report?.altro, g.report?.totAutisti]).toEqual([5, 3, 2, 12, 101]);
  });
  it("semaforo ed errore della previsione sul 2026: gli 11 giorni anomali restano fuori", () => {
    expect(righe.filter((g) => g.anomalo)).toHaveLength(11);
    const s = sogliePerformance(righe, "2026-12-23"), e = errorePrevisione(righe, "2026-12-23");
    expect(s.campione).toBe(220);
    // la specifica scrive 88,5% e 85,1% (mediana 90,1%): con il modo di contare del sito, lo stesso delle rotte Amazon, un decimo in meno
    expect(s.giallo! * 100).toBeCloseTo(88.44, 1); expect(s.rosso! * 100).toBeCloseTo(85.0, 1); expect(s.mediana! * 100).toBeCloseTo(90.11, 1);
    expect(e.giorni).toBe(215); expect(e.medio! * 100).toBeCloseTo(2.2, 1);
  });
});

describe("controllo giornaliero GLS: divisione per tipo di mezzo", () => {
  it("il gruppo di una riga: targa con il tipo, poi la descrizione del palmare, poi «Non abbinato»; mai indovinato", () => {
    expect([gruppoDiTipo("FURGONE"), gruppoDiTipo("ELETTRICO"), gruppoDiTipo("CASSONATO"), gruppoDiTipo("SPONDA"), gruppoDiTipo("MOTRICE"), gruppoDiTipo(null), gruppoDiTipo("BOH")]).toEqual(["VAN", "VAN", "CASSONATO", "SPONDA", "MOTRICE", null, null]);
    expect(gruppoDellaRiga({ nostra: true, tipo: "ELETTRICO", descrizione: "200,Sponda P" })).toBe("VAN"); // la targa vince sulla descrizione
    expect(gruppoDellaRiga({ nostra: true, tipo: null, descrizione: "200,Sponda P" })).toBe("SPONDA");
    expect(gruppoDellaRiga({ nostra: true, tipo: null, descrizione: "330,Motrice" })).toBe("MOTRICE");
    expect(gruppoDellaRiga({ nostra: true, tipo: null, descrizione: "TKS 13" })).toBe("NON ABBINATO");
    expect(gruppoDellaRiga({ nostra: true, tipo: null, descrizione: null })).toBe("NON ABBINATO");
    expect(gruppoDellaRiga({ nostra: false, tipo: "FURGONE", descrizione: "Motrice" })).toBe("TERZI");
  });
  const g = (data: string, gruppo: GruppoMezzo, rotte: number, affidate: number, consegnate: number, rit = 0): TotaleGruppo => ({ ...tot(data, rotte, affidate, consegnate, rit), gruppo });
  it("i gruppi di un giorno nell'ordine della pagina, le medie del gruppo, il riepilogo del periodo e il controllo della somma", () => {
    const m = perMezzo([g("2026-03-02", "NON ABBINATO", 1, 50, 40), g("2026-03-02", "CASSONATO", 2, 200, 150, 20), g("2026-03-02", "VAN", 8, 800, 760), g("2026-03-03", "VAN", 10, 900, 810), g("2026-03-03", "TERZI", 0, 10, 10)]);
    expect(m.get("2026-03-02")!.map((x) => x.gruppo)).toEqual(["VAN", "CASSONATO", "NON ABBINATO"]);
    expect(m.get("2026-03-02")![1]).toMatchObject({ rotte: 2, affidate: 200, ritiriAffidati: 20, affidatePerRotta: 100, totalePerRotta: 110, performance: 0.75 });
    expect(m.get("2026-03-03")![1]).toMatchObject({ gruppo: "TERZI", rotte: 0, affidatePerRotta: null }); // zero rotte: la media manca, non è zero
    const s = gruppiSommati(m.values());
    expect(s.map((x) => [x.gruppo, x.rotte, x.affidate])).toEqual([["VAN", 18, 1700], ["CASSONATO", 2, 200], ["NON ABBINATO", 1, 50], ["TERZI", 0, 10]]);
    expect(s[0].performance).toBeCloseTo(1570 / 1700); // somma diviso somma
    const giorni = controlloGiornaliero([tot("2026-03-02", 11, 1050, 950, 20), tot("2026-03-03", 10, 910, 820)], [], [], []);
    expect(giorniCheNonTornano(giorni, m)).toEqual([]);
    expect(giorniCheNonTornano(giorni, perMezzo([g("2026-03-02", "VAN", 10, 1050, 950, 20), g("2026-03-03", "VAN", 10, 910, 820)]))).toEqual(["2026-03-02"]); // manca una rotta
  });
  it("nei numeri attesi del 2026 la somma dei gruppi è il totale di ogni giorno, e il 22/12 è quello della specifica", () => {
    const giorno = csv("docs/gls/dati_2026/controllo_giornaliero_2026.csv"), mezzo = csv("docs/gls/dati_2026/controllo_giornaliero_per_mezzo_2026.csv");
    const righe = controlloGiornaliero(giorno.filter((a) => a.affidate !== "").map((a) => ({ data: a.data, rotte: +a.rotte, affidate: +a.affidate, consegnate: +a.consegnate, nonConsegnate: +a.non_consegnate, ritiriFatti: +a.ritiri_fatti, ritiriNonFatti: +a.ritiri_affidati - +a.ritiri_fatti, stopConsegne: +a.stop_consegne, stopRitiri: +a.stop_ritiri })), [], [], []);
    const gruppi = perMezzo(mezzo.map((a) => ({ data: a.data, gruppo: a.gruppo as GruppoMezzo, rotte: +a.rotte, affidate: +a.affidate, consegnate: +a.consegnate, nonConsegnate: +a.affidate - +a.consegnate, ritiriFatti: +a.ritiri_fatti, ritiriNonFatti: +a.ritiri_affidati - +a.ritiri_fatti, stopConsegne: +a.stop_consegne, stopRitiri: +a.stop_ritiri })));
    expect(mezzo.length).toBeGreaterThan(1000);
    expect(giorniCheNonTornano(righe, gruppi)).toEqual([]);
    expect(gruppi.get("2026-12-22")!.map((x) => [x.gruppo, x.rotte, x.affidate, Math.round(x.affidatePerRotta! * 10) / 10, x.ritiriAffidati])).toEqual([["VAN", 52, 3097, 59.6, 234], ["CASSONATO", 19, 1093, 57.5, 226], ["SPONDA", 6, 94, 15.7, 32], ["MOTRICE", 2, 25, 12.5, 18]]);
  });
});

describe("controllo giornaliero GLS: confronto con l'anno prima", () => {
  it("stessa settimana ISO e stesso giorno della settimana, non la stessa data; la W53 non ha confronto dove non esiste", () => {
    expect(giornoAnnoPrima("2027-03-09")).toBe("2026-03-03"); // martedì della W10 2027 con il martedì della W10 2026
    expect(giornoAnnoPrima("2027-01-04")).toBe("2025-12-29"); // lunedì della W1 2027 con il lunedì della W1 2026, che è a dicembre 2025
    expect(giornoAnnoPrima("2027-12-31")).toBe("2026-12-25"); // venerdì della W52
    expect(giornoAnnoPrima("2026-12-29")).toBeNull();          // martedì della W53 2026: il 2025 ha 52 settimane
    expect(giornoAnnoPrima("2027-01-02")).toBeNull();          // sabato 2 gennaio 2027 è ancora W53 del 2026
    for (const d of ["2027-03-09", "2027-06-18", "2027-11-27", "2028-02-29"]) { const p = giornoAnnoPrima(d)!; expect(settimanaIso(p).week).toBe(settimanaIso(d).week); expect(new Date(p + "T12:00:00Z").getUTCDay()).toBe(new Date(d + "T12:00:00Z").getUTCDay()); }
    expect([settimanaAnnoPrima("2027-W10"), meseAnnoPrima("2027-03")]).toEqual(["2026-W10", "2026-03"]);
  });
  it("differenze di un giorno: numero e %, performance in punti; «n.d.» se un anno prima il deposito non ha lavorato; niente se manca il mandato", () => {
    const righe = controlloGiornaliero([tot("2026-03-03", 80, 4000, 3600, 400), tot("2026-03-04", 0, 3, 0), tot("2027-03-09", 88, 4400, 4136, 380), tot("2027-03-10", 85, 4200, 3900), tot("2027-03-11", 84, 4100, 3800)], [], [{ data: "2027-03-12", fcast: 4000 }], []);
    const per = new Map(righe.map((g) => [g.data, g]));
    const c = confrontoGiorno(per.get("2027-03-09")!, per);
    expect(c).not.toBeNull(); expect(c).not.toBe("nd");
    if (c && c !== "nd") {
      expect(c.rotte).toEqual({ diff: 8, pct: 0.1 }); expect(c.affidate.diff).toBe(400); expect(c.affidate.pct).toBeCloseTo(0.1); expect(c.ritiri.diff).toBe(-20);
      expect(c.perRotta!.diff).toBeCloseTo(0); expect(c.performance).toBeCloseTo(0.94 - 0.9);
    }
    expect(confrontoGiorno(per.get("2027-03-10")!, per)).toBe("nd");    // il 4 marzo 2026 il mandato c'è ma senza rotte
    expect(confrontoGiorno(per.get("2027-03-11")!, per)).toBeNull();     // del 5 marzo 2026 non c'è niente
    expect(confrontoGiorno(per.get("2027-03-12")!, per)).toBeNull();     // giorno futuro, senza mandato
    expect(confrontoGiorno(per.get("2026-03-03")!, per)).toBeNull();     // del 2025 non c'è niente
  });
  it("settimana con settimana e mese con mese, come rapporto di somme", () => {
    const righe = controlloGiornaliero([tot("2026-03-02", 80, 4000, 3600), tot("2026-03-03", 80, 4000, 3600), tot("2027-03-08", 90, 4500, 4275), tot("2027-03-09", 90, 4500, 4275)], [], [], []);
    const c = confrontoPeriodo(riepilogo(righe.filter((g) => g.data.startsWith("2027"))), righe.filter((g) => g.data.startsWith("2026")));
    expect(c!.rotte).toEqual({ diff: 20, pct: 0.125 }); expect(c!.performance).toBeCloseTo(0.05); expect(c!.perRotta!.diff).toBeCloseTo(0);
    expect(confrontoPeriodo(riepilogo(righe), [])).toBeNull();
  });
});

describe("1° agosto 2026: 14 rotte come Engineer, il mandato ne ha 10", () => {
  const v = { affidate: 356, consegnate: 276, nonConsegnate: 80, ritiriFatti: 0, ritiriNonFatti: 0, stopConsegne: 326, stopRitiri: 0 };
  it("cambiano rotte, affidate e consegnate, solo quel giorno; stop e ritiri no", () => {
    expect(conVolumiInPiu([{ data: "2026-08-01", rotte: 10, ...v }, { data: "2026-08-03", rotte: 53, ...v }])).toEqual([{ data: "2026-08-01", ...v, rotte: 14, affidate: 713, consegnate: 552, nonConsegnate: 161 }, { data: "2026-08-03", rotte: 53, ...v }]);
  });
  it("divise per mezzo, i gruppi fanno ancora il totale del giorno", () => {
    const g = gruppiConVolumiInPiu([{ data: "2026-08-01", gruppo: "VAN", rotte: 10, ...v }]);
    expect(g.map((x) => [x.gruppo, x.rotte, x.affidate])).toEqual([["VAN", 10, 356], ["NON ABBINATO", 4, 357]]);
    const giorni = controlloGiornaliero(conVolumiInPiu([{ data: "2026-08-01", rotte: 10, ...v }]), [], [], []);
    expect(giorniCheNonTornano(giorni, perMezzo(g))).toEqual([]);
    expect(gruppiConVolumiInPiu([{ data: "2026-08-03", gruppo: "VAN", rotte: 10, ...v }])).toHaveLength(1); // senza quel giorno non aggiunge niente
  });
});
