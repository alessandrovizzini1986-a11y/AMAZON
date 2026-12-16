import { describe, expect, it } from "vitest";
import { codiceAzienda, controllaZip, modoHarmony, settimanaChiusa, settimaneDaLeggere, type SettimanaNelSito } from "@/domain/harmonyGiro";

const ST = ["DER1", "DER2"];
// 2026-12-13 è domenica; mercoledì 16 = giorno 3 della settimana
describe("Harmony nel giro: quali settimane leggere", () => {
  it("spento non legge niente; un valore sconosciuto vale prova", () => {
    expect(settimaneDaLeggere("2026-12-16", ST, [], "spento").letture).toEqual([]);
    expect(modoHarmony(undefined)).toBe("prova");
    expect(modoHarmony("attivo")).toBe("attivo");
  });
  it("in prova: settimana in corso; quella prima solo fino a martedì", () => {
    const mer = settimaneDaLeggere("2026-12-16", ST, [], "prova").letture;
    expect(mer).toEqual([
      { stazione: "DER1", domenica: "2026-12-13", localDate: "2026-12-16", motivo: "in corso" },
      { stazione: "DER2", domenica: "2026-12-13", localDate: "2026-12-16", motivo: "in corso" },
    ]);
    const mar = settimaneDaLeggere("2026-12-15", ST, [], "prova").letture;
    expect(mar.map((l) => `${l.stazione} ${l.domenica} ${l.localDate}`)).toEqual(["DER1 2026-12-13 2026-12-15", "DER2 2026-12-13 2026-12-15", "DER1 2026-12-06 2026-12-12", "DER2 2026-12-06 2026-12-12"]);
  });
  it("di domenica la settimana in corso non si chiede (nessun giorno chiuso), quella prima sì", () => {
    const dom = settimaneDaLeggere("2026-12-13", ["DER1"], [], "prova").letture;
    expect(dom).toEqual([{ stazione: "DER1", domenica: "2026-12-06", localDate: "2026-12-12", motivo: "mai letta" }]);
  });
  it("attivo: recupera le 4 settimane prima, tranne quelle chiuse", () => {
    const nelSito: SettimanaNelSito[] = [
      { stazione: "DER1", domenica: "2026-12-06", lettaIl: "2026-12-15T13:00:00.000Z", aperti: 0 }, // letta martedì dopo: chiusa
      { stazione: "DER1", domenica: "2026-11-29", lettaIl: "2026-12-08T13:00:00.000Z", aperti: 1 }, // SWA ancora provvisorie: aperta
      { stazione: "DER1", domenica: "2026-11-22", lettaIl: "2026-11-27T13:00:00.000Z", aperti: 0 }, // letta venerdì della stessa settimana: non basta
    ];
    const l = settimaneDaLeggere("2026-12-16", ["DER1"], nelSito, "attivo").letture;
    expect(l.map((x) => `${x.domenica} ${x.motivo}`)).toEqual(["2026-12-13 in corso", "2026-11-29 da chiudere", "2026-11-22 da chiudere", "2026-11-15 mai letta"]);
    expect(settimanaChiusa(nelSito[0])).toBe(true);
    expect(settimanaChiusa(undefined)).toBe(false);
  });
  it("il primo giro dopo l'accensione prende in una volta 10 station per 5 settimane", () => {
    const st = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1", "DLZ3", "DVN5", "DVN6"];
    const r = settimaneDaLeggere("2026-12-17", st, [], "attivo");
    expect(r.letture).toHaveLength(50);
    expect(r.rimandate).toBe(0);
    expect(r.letture.at(-1)).toEqual({ stazione: "DVN6", domenica: "2026-11-15", localDate: "2026-11-21", motivo: "mai letta" });
  });
  it("oltre il massimo il resto va al giro dopo, prima la settimana in corso", () => {
    const r = settimaneDaLeggere("2026-12-16", ["A", "B", "C"], [], "attivo", 4);
    expect(r.letture.map((x) => `${x.stazione} ${x.domenica}`)).toEqual(["A 2026-12-13", "B 2026-12-13", "C 2026-12-13", "A 2026-12-06"]);
    expect(r.rimandate).toBe(11);
  });
});

describe("Harmony nel giro: controlli sullo ZIP", () => {
  const giorni = [{ data: "2026-12-14" }, { data: "2026-12-15" }] as never;
  it("station e settimana giuste passano", () => {
    expect(controllaZip({ stazione: "DER1", domenica: "2026-12-13" }, { stazione: "DER1", settimana: "2026-12-13", giorni })).toBeNull();
    expect(controllaZip({ stazione: "DVN1", domenica: "2026-12-13" }, { stazione: "DVN1,DVN5", settimana: "2026-12-13", giorni })).toBeNull();
  });
  it("un'altra station o un'altra settimana non si salvano", () => {
    expect(controllaZip({ stazione: "DER2", domenica: "2026-12-13" }, { stazione: "DER1", settimana: "2026-12-13", giorni })).toMatch(/invece di DER2/);
    expect(controllaZip({ stazione: "DER1", domenica: "2026-12-06" }, { stazione: "DER1", settimana: "2026-12-13", giorni })).toMatch(/settimana del 13\/12\/2026 invece di quella del 06\/12\/2026/);
  });
  it("il codice dell'azienda si riconosce solo se ha la forma giusta", () => {
    expect(codiceAzienda({ "2026-12-15": { "amzn1.flex.provider.v1.00000000-aaaa-bbbb-cccc-000000000000": { completed: 3 } } })).toBe("amzn1.flex.provider.v1.00000000-aaaa-bbbb-cccc-000000000000");
    expect(codiceAzienda({ "2026-12-15": { "<script>": {} } })).toBeNull();
    expect(codiceAzienda(null)).toBeNull();
    expect(codiceAzienda({})).toBeNull();
  });
});
