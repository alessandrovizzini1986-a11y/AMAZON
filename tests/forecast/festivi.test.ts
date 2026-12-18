import { describe, expect, it } from "vitest";
import { intervalliFile, statoAlla, storico, type RigaStorico } from "@/domain/forecast/storico";
import { forecastPerGiorno } from "@/domain/forecast/previsioneRotte";
import type { Calibrazione } from "@/domain/forecast/tariffe";

// Titolare 18/12/2026: un giorno che il forecast nuovo copre ma non riporta (25 e 26 dicembre, 6 gennaio) vale zero:
// non restano in uso le righe di un file vecchio.
const files = [
  { id: "vecchio", linea: "ND", versione: "2026-10-04", caricatoIl: "2026-10-02T10:00:00.000Z" },
  { id: "nuovo", linea: "ND", versione: "2026-12-20", caricatoIl: "2026-12-18T10:00:00.000Z" },
];
const r = (fileId: string, data: string, routes: number, station = "DER1"): RigaStorico => ({ fileId, data, station, cycle: "CYCLE_1", classe: "ND_STANDARD", routes });
const righe = [
  r("vecchio", "2026-12-24", 40), r("vecchio", "2026-12-25", 8), r("vecchio", "2026-12-26", 8), r("vecchio", "2026-12-27", 30), r("vecchio", "2027-03-25", 33),
  r("nuovo", "2026-12-24", 45), r("nuovo", "2026-12-27", 35), r("nuovo", "2027-03-20", 36),
];

describe("festivi nel forecast in uso", () => {
  it("un giorno dentro il forecast nuovo senza righe vale zero, anche se un file vecchio lo riportava", () => {
    const uso = statoAlla(files, righe, "9999-12-31");
    expect(uso.map((x) => `${x.data} ${x.fileId} ${x.routes}`)).toEqual(["2027-03-25 vecchio 33", "2026-12-24 nuovo 45", "2026-12-27 nuovo 35", "2027-03-20 nuovo 36"]);
  });
  it("oltre l'ultima data del file nuovo resta il file vecchio; prima che il nuovo esistesse valeva il vecchio", () => {
    expect(statoAlla(files, righe, "9999-12-31").some((x) => x.data === "2027-03-25" && x.fileId === "vecchio")).toBe(true);
    expect(statoAlla(files, righe, "2026-12-13").filter((x) => x.data === "2026-12-25").map((x) => x.routes)).toEqual([8]);
  });
  it("una station che il file nuovo non ha per niente resta sul file vecchio", () => {
    const altre = [...righe, r("vecchio", "2026-12-24", 12, "DLO2")];
    expect(statoAlla(files, altre, "9999-12-31").filter((x) => x.station === "DLO2").map((x) => x.fileId)).toEqual(["vecchio"]);
  });
  it("chi passa solo una parte delle righe usa gli intervalli scritti sul file", () => {
    // solo il 25 e il 26: senza intervalli il file nuovo non avrebbe righe e vincerebbe il vecchio
    const finestra = righe.filter((x) => x.data === "2026-12-25" || x.data === "2026-12-26");
    expect(statoAlla(files, finestra, "9999-12-31")).toHaveLength(2);
    const conIntervalli = files.map((f) => ({ ...f, intervalli: Object.fromEntries([...intervalliFile([f], righe.filter((x) => x.fileId === f.id))].map(([k, i]) => [k.split("|")[1], i])) }));
    expect(statoAlla(conIntervalli, finestra, "9999-12-31")).toEqual([]);
  });
  it("lo storico delle versioni usa la stessa regola", () => {
    const cal = () => ({ settimane: {}, tariffe: [], extra: [], extraPerRotta: {}, nonPreviste: [], sdMedia: {} }) as unknown as Calibrazione;
    const punti = storico(files, righe, cal);
    const natale = punti.filter((p) => p.versione === "2026-12-20" && p.settimana === "2026-12-20" && p.station === "DER1");
    expect(natale).toHaveLength(1);
    expect(natale[0].rotte).toBe(45); // 24/12 dal file nuovo; 25 e 26 a zero
  });
  it("la previsione delle rotte: il giorno c'è e vale zero, non manca", () => {
    const fc = forecastPerGiorno(files, righe.map((x) => ({ fileId: x.fileId, ds: x.station, data: x.data, nd: x.routes, sdA: 0, sdB: 0, sdC: 0 })));
    expect(fc.get("DER1|2026-12-25")?.uso).toBe(0);
    expect(fc.get("DER1|2026-12-24")?.uso).toBe(45);
    // com'era la settimana prima (il file nuovo non c'era ancora): 8
    expect(fc.get("DER1|2026-12-25")?.prima).toBe(8);
  });
});
