import { describe, expect, it } from "vitest";
import { controlloGiornaliero, type SogliePerformance, type TotaleMandato } from "@/domain/gls/controllo";
import { widgetGls } from "@/domain/gls/widgetGls";

// numeri inventati
const t = (data: string, rotte: number, affidate: number, consegnate: number): TotaleMandato => ({ data, rotte, affidate, consegnate, nonConsegnate: affidate - consegnate, ritiriFatti: 0, ritiriNonFatti: 0, stopConsegne: 0, stopRitiri: 0 });
const soglie: SogliePerformance = { giallo: 0.885, rosso: 0.851, mediana: 0.9, campione: 200, dal: null, al: null };
const fa = (tot: TotaleMandato[], oggi: string, fc: { data: string; fcast: number }[] = []) => widgetGls(controlloGiornaliero(tot, [], fc, []), soglie, oggi, new Set(["2026-12-25", "2026-12-26"]));
// lunedì 14 e martedì 15, poi lunedì 21 e martedì 22 dicembre 2026
const base = [t("2026-12-14", 80, 4000, 3600), t("2026-12-15", 80, 4800, 4400), t("2026-12-21", 80, 4400, 4000), t("2026-12-22", 70, 4100, 3700)];

describe("GLS nel connettore", () => {
  it("la settimana somma solo i giorni con il mandato e si confronta con gli stessi giorni di prima", () => {
    const w = fa(base, "2026-12-23");
    expect(w.settimana).toEqual({ dal: "2026-12-21", al: "2026-12-27", finoAl: "2026-12-22", giorni: 2, senzaMandato: [],
      numeri: { rotte: 150, affidate: 8500, consegnate: 7700, affidatePerRotta: 56.7, consegnatePct: 90.6 },
      stessiGiorniPrima: { rotte: 160, affidate: 8800, consegnate: 8000, affidatePerRotta: 55, consegnatePct: 90.9 } });
    expect(w.ultimoGiorno?.data).toBe("2026-12-22");
    expect(w.storico.giorni.map((g) => g.data)).toEqual(base.map((x) => x.data));
    // della settimana prima mancano da mercoledì a sabato: c'è, ma non è completa
    expect(w.storico.settimane).toEqual([{ dal: "2026-12-14", giorni: 2, completa: false, rotte: 160, affidate: 8800, consegnate: 8000, affidatePerRotta: 55, consegnatePct: 90.9 }]);
    expect(w.soglie).toEqual({ giallo: 88.5, rosso: 85.1, campione: 200 });
  });
  it("senza mandato la settimana manca, non è zero; un giorno chiuso non è un giorno che manca", () => {
    const w = fa(base, "2026-12-30", [{ data: "2026-12-28", fcast: 0 }, { data: "2026-12-30", fcast: 4049 }]);
    expect(w.settimana.numeri).toBe(null);
    expect(w.settimana.stessiGiorniPrima).toBe(null);
    expect(w.settimana.senzaMandato).toEqual(["2026-12-29"]);
    expect(w.oggi).toEqual({ data: "2026-12-30", previste: 4049, live: null });
    // Natale e Santo Stefano non mancano: la settimana del 21 è incompleta solo per il 23 e il 24
    expect(fa([...base, t("2026-12-23", 80, 4000, 3600), t("2026-12-24", 0, 0, 0)], "2026-12-30").storico.settimane.at(-1)).toMatchObject({ dal: "2026-12-21", giorni: 3, completa: true });
    expect(fa([], "2026-12-30").ultimoGiorno).toBe(null);
  });
  it("il giorno in corso non entra mai nei numeri, e il confronto cade se un giorno di prima manca", () => {
    const w = fa([...base, t("2026-12-23", 5, 100, 10)], "2026-12-23");
    expect(w.settimana.giorni).toBe(2);
    expect(w.storico.giorni.some((g) => g.data === "2026-12-23")).toBe(false);
    expect(fa(base.slice(1), "2026-12-23").settimana.stessiGiorniPrima).toBe(null);
  });
  it("escono solo conteggi: un campo nuovo lo decide il titolare", () => {
    const chiavi = new Set<string>();
    JSON.stringify(fa(base, "2026-12-23"), (k, v) => { if (k && Number.isNaN(Number(k))) chiavi.add(k); return v; });
    expect([...chiavi].sort()).toEqual(["affidate", "affidatePerRotta", "al", "campione", "completa", "consegnate", "consegnatePct", "dal", "data", "finoAl", "giallo", "giorni", "live", "numeri", "oggi", "previste", "rosso", "rotte", "senzaMandato", "settimana", "settimane", "soglie", "stessiGiorniPrima", "storico", "ultimoGiorno"]);
  });
});
