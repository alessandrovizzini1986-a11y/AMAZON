import { describe, expect, it } from "vitest";
import { chiaveLuogo, luogoDaIndirizzo, recidiva, viaNormale } from "@/domain/telematicaCase";
import { avvisiMezzo, giornataMezzo, luogo, type Tappa } from "@/domain/telematica";

describe("furgoni a casa: indirizzi", () => {
  it("via normalizzata: abbreviazioni, accenti, civico", () => {
    expect(viaNormale("V.le dei Mille 12/B")).toBe("viale dei mille");
    expect(viaNormale("P.zza Garibaldi snc")).toBe("piazza garibaldi");
    expect(viaNormale("Via Pietà")).toBe("via pieta");
    expect(viaNormale("VIA DELL'ORSO 3")).toBe("via dell orso");
    expect(viaNormale("Strada Statale 9 km 3")).toBe("strada statale 9 km");
  });
  it("busta e telematica danno la stessa chiave", () => {
    const busta = luogoDaIndirizzo("VIA ROMA 12 47921 RIMINI RN");
    expect(busta).toBe("Via Roma, Rimini");
    expect(chiaveLuogo(busta)).toBe(chiaveLuogo("Via Roma, Rimini"));
    expect(luogoDaIndirizzo("V. Roma, 12", "Rimini (RN)")).toBe("Via Roma, Rimini");
    expect(chiaveLuogo("Via Roma, Rimini")).not.toBe(chiaveLuogo("Via Roma, Riccione"));
    expect(chiaveLuogo("Rimini")).toBeNull();
  });
  it("recidiva: 2 notti in 30 giorni o 3 in 90, giustificate escluse", () => {
    const ev = [
      { giorno: "2026-09-10", persona: "A", stato: "DA_VERIFICARE" }, { giorno: "2026-11-20", persona: "A", stato: "CONFERMATO" },
      { giorno: "2026-12-01", persona: "A", stato: "DA_VERIFICARE" }, { giorno: "2026-11-25", persona: "B", stato: "GIUSTIFICATO" }, { giorno: "2026-12-02", persona: "B", stato: "DA_VERIFICARE" },
    ];
    expect(recidiva(ev, "A", "2026-12-01")).toMatchObject({ n30: 2, n90: 3, totale: 3, recidivo: true }); // 10/09 è a 82 giorni dal 01/12;
    expect(recidiva(ev, "B", "2026-12-02")).toMatchObject({ n30: 1, recidivo: false });
    expect(recidiva(ev, "A", "2026-11-20")).toMatchObject({ n30: 1, recidivo: false });
  });
  it("casa dalla busta scritta in un altro modo: avviso; officina con lo stesso nome di via ma altro comune: no", () => {
    const BASE = "Via Del Salice, 5, Santarcangelo Di Romagna, Rn", CASA = "Viale Dei Mille, 27, Cesena, Fc, Emilia-romagna, Italia";
    const t = (tipo: "G" | "S", da: string, a: string, km: number, dove: string): Tappa => ({ t: tipo, da, a, km, dove });
    const giro = [t("S", "00:00", "08:00", 0, BASE), t("G", "08:00", "19:30", 120, CASA), t("S", "19:30", "23:59", 0, CASA)];
    const basi = [luogo(BASE)!], g = giornataMezzo(giro, basi);
    const busta = luogoDaIndirizzo("V.LE DEI MILLE 27/A 47521 CESENA FC")!;
    const codici = (officine: string[], case_: Record<string, string>) => avvisiMezzo({ km: 120, velMax: 90, fermoMotoreAccSec: 0 }, g, basi, 120, officine, case_).map((a) => a.codice);
    expect(codici([], { [chiaveLuogo(busta)!]: "Mario Prova" })).toContain("CASA_DRIVER");
    expect(codici([chiaveLuogo("Viale dei Mille 3", "Cesena")!], {})).toEqual(["OFFICINA"]);
    expect(codici([chiaveLuogo("Viale dei Mille 3", "Forlì")!], {})).toEqual(["FUORI_BASE_SERA"]);
  });
});

import { unisciNomi } from "@/domain/telematicaCase";
describe("unisciNomi", () => {
  it("la stessa persona scritta in due modi resta una; due persone diverse si elencano", () => {
    expect(unisciNomi(undefined, "PROVA UNO")).toBe("PROVA UNO");
    expect(unisciNomi("Uno Prova", "PROVA UNO")).toBe("Uno Prova");
    expect(unisciNomi("Uno Prova", "PROVA DUE")).toBe("Uno Prova, PROVA DUE");
    expect(unisciNomi("Uno Prova", "")).toBe("Uno Prova");
  });
});
