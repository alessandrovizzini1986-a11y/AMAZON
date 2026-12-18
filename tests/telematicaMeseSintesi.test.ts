import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { giorniDelMese, riepilogoMese, type RigaGiorno } from "@/domain/telematica";
import { SENZA_STATION, TUTTE, kmPerGiorno, serieGiorni, sintesiFurgoni, statoScarico } from "@/app/(app)/telematica/mese/sintesi";

const riga = (targa: string, giorno: string, km: number, litri = 0): RigaGiorno => ({ fonte: "TARGA", targa, giorno, km, inizio: null, fine: null, guidaSec: 0, motoreSec: 0, fermoMotoreAccSec: 0, velMax: null, punteggioSicurezza: null, soste: 0, rifornimenti: litri ? 1 : 0, litri });
const stationDi = (t: string) => ({ AA111AA: "DER2", BB222BB: "DER2", CC333CC: "DLO4" } as Record<string, string>)[t] ?? null;
const GIORNI = [
  riga("AA111AA", "2026-12-01", 100, 20), riga("AA111AA", "2026-12-02", 50.5),
  riga("BB222BB", "2026-12-01", 0.4), riga("BB222BB", "2026-12-02", 0),
  riga("CC333CC", "2026-12-01", 80), riga("ZZ999ZZ", "2026-12-02", 10, 5),
];

describe("Furgoni: il mese, sintesi in testa", () => {
  it("i km per giorno sommati danno i km del riepilogo per targa", () => {
    const pg = kmPerGiorno(GIORNI, stationDi), riepilogo = riepilogoMese(GIORNI, stationDi);
    expect(pg.reduce((a, x) => a + x.km, 0)).toBeCloseTo(riepilogo.reduce((a, r) => a + r.km, 0), 6);
    expect(pg.find((x) => x.giorno === "2026-12-01" && x.station === "DER2")).toEqual({ giorno: "2026-12-01", station: "DER2", km: 100.4, usati: 1 });
    expect(pg.find((x) => x.station === SENZA_STATION)).toEqual({ giorno: "2026-12-02", station: SENZA_STATION, km: 10, usati: 1 });
    // i furgoni usati di ogni giorno, sommati, sono i giorni usati del riepilogo
    expect(pg.reduce((a, x) => a + x.usati, 0)).toBe(riepilogo.reduce((a, r) => a + r.giorniUsati, 0));
  });

  it("i numeri di sintesi: usati, fermi, km per furgone usato, consumo solo su chi ha litri e km", () => {
    const s = sintesiFurgoni(riepilogoMese(GIORNI, stationDi));
    expect(s).toMatchObject({ targhe: 4, usati: 3, fermi: 1, km: 240.9, kmPerUsato: 80.3, litri: 25 });
    // (20 + 5) litri su (150,5 + 10) km: la targa senza litri non entra nel consumo
    expect(s.litri100km).toBe(15.6);
  });

  it("senza righe i numeri mancano, non valgono zero", () => {
    expect(sintesiFurgoni([])).toEqual({ targhe: 0, usati: 0, fermi: 0, km: null, kmPerUsato: null, litri: null, litri100km: null });
  });

  it("lo stato dello scarico dice fino a che giorno ci sono i dati e se il mese è finito", () => {
    const cal = [
      { giorno: "2026-12-01", scaricato: true, definitivo: true, errori: 0 }, { giorno: "2026-12-02", scaricato: true, definitivo: false, errori: 2 },
      { giorno: "2026-12-03", scaricato: false, definitivo: false, errori: 0 },
    ];
    expect(statoScarico(cal, 31)).toEqual({ giorniMese: 31, passati: 3, definitivi: 1, provvisori: 1, daScaricare: 1, finoAl: "2026-12-02", inCorso: true, completo: false });
    const tutto = giorniDelMese("2026-11").map((giorno) => ({ giorno, scaricato: true, definitivo: true, errori: 0 }));
    expect(statoScarico(tutto, 30)).toMatchObject({ definitivi: 30, provvisori: 0, daScaricare: 0, finoAl: "2026-11-30", inCorso: false, completo: true });
    expect(statoScarico([], 31)).toMatchObject({ passati: 0, finoAl: null, inCorso: true, completo: false });
  });

  it("nel grafico un giorno senza dati resta vuoto e un giorno non definitivo è provvisorio", () => {
    const cal = [
      { giorno: "2026-12-01", scaricato: true, definitivo: true, errori: 0 }, { giorno: "2026-12-02", scaricato: true, definitivo: false, errori: 0 },
      { giorno: "2026-12-03", scaricato: false, definitivo: false, errori: 0 },
    ];
    const pg = kmPerGiorno(GIORNI, stationDi), mese = giorniDelMese("2026-12");
    const tutti = serieGiorni(mese, cal, pg, TUTTE);
    expect(tutti).toHaveLength(31);
    expect(tutti.slice(0, 4)).toEqual([
      { giorno: "2026-12-01", km: 180.4, usati: 2, stato: "definitivo" }, { giorno: "2026-12-02", km: 60.5, usati: 2, stato: "provvisorio" },
      { giorno: "2026-12-03", km: null, usati: null, stato: "manca" }, { giorno: "2026-12-04", km: null, usati: null, stato: "futuro" },
    ]);
    // una station sola: il 2 dicembre DLO4 non ha righe, quindi non ha km (non zero)
    expect(serieGiorni(mese, cal, pg, "DLO4").slice(0, 2).map((p) => p.km)).toEqual([80, null]);
  });

  it("la pagina tiene la sintesi in testa e il resto in sezioni da aprire", () => {
    const src = readFileSync("src/app/(app)/telematica/mese/MeseClient.tsx", "utf8");
    expect(src.indexOf('aria-label="Il mese in sintesi"')).toBeGreaterThan(0);
    expect(src.indexOf('aria-label="Il mese in sintesi"')).toBeLessThan(src.indexOf('<Esplodi id="furgoni"'));
    expect(src.indexOf('<Esplodi id="furgoni"')).toBeLessThan(src.indexOf('<Esplodi id="scarico"'));
    // ogni numero di sintesi porta a una delle due sezioni
    for (const m of src.matchAll(/<Numero [^>]*href="#(\w+)"/g)) expect(["furgoni", "scarico"]).toContain(m[1]);
    expect(src).toContain("<tfoot>");
  });
});
