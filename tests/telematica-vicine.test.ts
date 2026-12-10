import { describe, expect, it } from "vitest";
import { parcheggiDelMese, distanzaRiquadri, distanzaVie, pezziDaPhoton, quantoVicina, testoDaCercare, vieVicine, type Riquadro } from "@/domain/telematicaVicine";
import { avvisiMezzo, giornataMezzo, type Tappa } from "@/domain/telematica";

// vie inventate a Paesino di Prova (lat ~44, 1° di lon ≈ 80 km)
const ROMA: Riquadro[] = [[12.5, 44.0, 12.502, 44.0], [12.502, 44.0, 12.504, 44.0]];
const accanto = (metriNord: number): Riquadro[] => [[12.501, 44.0 + metriNord / 111_320, 12.503, 44.0 + metriNord / 111_320]];

describe("via vicina a casa", () => {
  it("testo da cercare: solo via e comune, mai il civico", () => {
    expect(testoDaCercare("Via Prova 12, Paesino Di Prova")).toEqual({ via: "Via Prova", comune: "Paesino Di Prova", q: "Via Prova, Paesino Di Prova" });
    expect(testoDaCercare("Via Prova, 12, Paesino")?.q).toBe("Via Prova, Paesino");
    expect(testoDaCercare("Via Prova")).toBeNull();
  });
  it("Photon: tiene solo i tratti con lo stesso nome nello stesso comune", () => {
    const f = (name: string, city: string, extent?: number[], coordinates = [12.5, 44]) => ({ properties: { name, city, extent }, geometry: { type: "Point", coordinates } });
    const r = { features: [f("Via Prova", "Paesino di Prova", [12.5, 44.001, 12.502, 44.0]), f("Via Prova", "Altro Paese", [1, 1, 2, 2]), f("Via Provetta", "Paesino di Prova", [1, 1, 2, 2]), f("V. Prova", "Paesino Di Prova")] };
    expect(pezziDaPhoton(r, "Via Prova", "Paesino Di Prova")).toEqual([[12.5, 44.0, 12.502, 44.001], [12.5, 44, 12.5, 44]]);
    expect(pezziDaPhoton(null, "Via Prova", "Paesino")).toEqual([]);
  });
  it("distanze: si toccano = 0, 50 m a nord ≈ 50", () => {
    expect(distanzaRiquadri(ROMA[0], ROMA[1])).toBe(0);
    expect(distanzaVie(ROMA, accanto(50))).toBeCloseTo(50, 0);
    expect(distanzaVie([], ROMA)).toBeNull();
  });
  it("vieVicine: entro il raggio sì, oltre no, la casa più vicina vince", () => {
    const case_ = { "Via Roma, Paesino": "PROVA UNO", "via roma|paesino": "PROVA UNO", "Via Lontana, Paesino": "PROVA DUE" };
    const mappa = { "via roma|paesino": ROMA, "via lontana|paesino": accanto(500), "via accanto|paesino": accanto(60), "via fuori|paesino": accanto(150) };
    const v = vieVicine(["Via Accanto, Paesino", "Via Fuori, Paesino", "Via Ignota, Paesino", "Via Roma, Paesino"], case_, mappa, 100);
    expect(v).toEqual({ "Via Accanto, Paesino": { nome: "PROVA UNO", via: "Via Roma, Paesino", metri: 60 } });
    expect(vieVicine(["Via Fuori, Paesino"], case_, mappa, 200)["Via Fuori, Paesino"]?.metri).toBe(150);
    expect(vieVicine(["Via Accanto, Paesino"], case_, mappa, 0)).toEqual({});
  });
  it("avviso CASA_DRIVER anche per la via vicina, con la distanza nel testo", () => {
    const tappe: Tappa[] = [{ t: "S", da: "00:00", a: "08:00", km: 0, dove: "Via Base, Paesino" }, { t: "G", da: "08:00", a: "18:00", km: 80, dove: "Via Accanto, 3, Paesino" }, { t: "S", da: "18:00", a: "23:59", km: 0, dove: "Via Accanto, 3, Paesino" }];
    const g = giornataMezzo(tappe, ["Via Base, Paesino"]);
    const vicine = { "Via Accanto, Paesino": { nome: "PROVA UNO", via: "Via Roma, Paesino", metri: 60 } };
    const a = avvisiMezzo({ km: 80, velMax: 90, fermoMotoreAccSec: 0 }, g, ["Via Base, Paesino"], 80, [], { "Via Roma, Paesino": "PROVA UNO" }, vicine);
    const casa = a.find((x) => x.codice === "CASA_DRIVER");
    expect(casa?.testo).toBe("La sera è a circa 60 m dalla casa di un driver (PROVA UNO, Via Roma, Paesino): Via Accanto, Paesino");
    expect(a.some((x) => x.codice === "FUORI_BASE_SERA")).toBe(false);
    expect(avvisiMezzo({ km: 80, velMax: 90, fermoMotoreAccSec: 0 }, g, ["Via Base, Paesino"], 80, [], {}).some((x) => x.codice === "CASA_DRIVER")).toBe(false);
    expect(quantoVicina(2)).toBe("in una via che tocca la sua");
  });
  it("un posto dove dormono 3 furgoni diversi nel mese è un parcheggio", () => {
    const sera = (dove: string): Tappa[] => [{ t: "G", da: "08:00", a: "18:00", km: 50, dove }, { t: "S", da: "18:00", a: "23:59", km: 0, dove }];
    const r = (targa: string, dove: string) => ({ targa, km: 50, tappe: sera(dove) });
    const p = parcheggiDelMese([r("PRV001", "Via Piazzale, Paesino"), r("PRV002", "Via Piazzale, Paesino"), r("PRV003", "Via Piazzale, 2, Paesino"), r("PRV001", "Via Accanto, Paesino"), r("PRV001", "Via Accanto, Paesino")]);
    expect([...p]).toEqual(["via piazzale|paesino"]);
  });
});
