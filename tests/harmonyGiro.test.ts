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
  it("attivo: solo le settimane che le fatture non hanno ancora chiuso, e non quelle già chiuse in Harmony", () => {
    const nelSito: SettimanaNelSito[] = [
      { stazione: "DER2", domenica: "2026-12-06", lettaIl: "2026-12-15T13:00:00.000Z", aperti: 0 }, // letta martedì dopo: chiusa
      { stazione: "DLO2", domenica: "2026-12-06", lettaIl: "2026-12-15T13:00:00.000Z", aperti: 1 }, // SWA ancora provvisorie: aperta
    ];
    // DER1, DER2 e DLO2 fatturate fino a sabato 5/12; DVN1 in ritardo (fino al 28/11); DVN5 senza fatture note
    const fatturato = { DER1: "2026-12-05", DER2: "2026-12-05", DLO2: "2026-12-05", DVN1: "2026-11-28", DVN5: null };
    const l = settimaneDaLeggere("2026-12-16", ["DER1", "DER2", "DLO2", "DVN1", "DVN5"], nelSito, "attivo", fatturato).letture;
    expect(l.map((x) => `${x.stazione} ${x.domenica} ${x.motivo}`)).toEqual([
      "DER1 2026-12-13 in corso", "DER2 2026-12-13 in corso", "DLO2 2026-12-13 in corso", "DVN1 2026-12-13 in corso", "DVN5 2026-12-13 in corso",
      "DER1 2026-12-06 mai letta", "DLO2 2026-12-06 da chiudere", "DVN1 2026-12-06 mai letta", "DVN5 2026-12-06 mai letta",
      "DVN1 2026-11-29 mai letta",
    ]);
    expect(settimanaChiusa(nelSito[0])).toBe(true);
    expect(settimanaChiusa(undefined)).toBe(false);
  });
  it("con le fatture in pari non si torna mai indietro oltre la settimana non fatturata", () => {
    const st = ["DER1", "DER2", "DLO2", "DLO4", "DLO5", "DLZ2", "DVN1"];
    const r = settimaneDaLeggere("2026-12-17", st, [], "attivo", Object.fromEntries(st.map((s) => [s, "2026-12-05"])));
    expect(r.letture).toHaveLength(14);
    expect(new Set(r.letture.map((x) => x.domenica))).toEqual(new Set(["2026-12-13", "2026-12-06"]));
    expect(r.rimandate).toBe(0);
  });
  it("oltre il massimo il resto va al giro dopo, prima la settimana in corso", () => {
    const r = settimaneDaLeggere("2026-12-16", ["A", "B", "C"], [], "attivo", { A: "2026-11-01", B: "2026-11-01", C: "2026-11-01" }, 4);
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

describe("Harmony nel giro: una lettura al giorno (titolare 20/12/2026)", () => {
  const letta = (stazione: string, domenica: string, lettaOggi: boolean): SettimanaNelSito => ({ stazione, domenica, lettaIl: "2026-12-16T09:00:00.000Z", aperti: 1, lettaOggi });
  it("la settimana in corso già letta oggi non si rilegge; le altre station sì", () => {
    const r = settimaneDaLeggere("2026-12-16", ST, [letta("DER1", "2026-12-13", true)], "attivo", { DER1: "2026-12-12", DER2: "2026-12-12" });
    expect(r.letture.map((l) => `${l.stazione} ${l.domenica}`)).toEqual(["DER2 2026-12-13"]);
  });
  it("di domenica, la settimana prima letta oggi non si rilegge anche se è ancora aperta", () => {
    // domenica 20: la settimana dal 13 non è fatturata e non è chiusa, ma oggi è già stata letta
    const prima = settimaneDaLeggere("2026-12-20", ST, [letta("DER1", "2026-12-13", false), letta("DER2", "2026-12-13", false)], "attivo", { DER1: "2026-12-12", DER2: "2026-12-12" });
    expect(prima.letture.length).toBe(2);
    const dopo = settimaneDaLeggere("2026-12-20", ST, [letta("DER1", "2026-12-13", true), letta("DER2", "2026-12-13", true)], "attivo", { DER1: "2026-12-12", DER2: "2026-12-12" });
    expect(dopo).toEqual({ letture: [], rimandate: 0 });
  });
});
