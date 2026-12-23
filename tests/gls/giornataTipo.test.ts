import { describe, expect, it } from "vitest";
import { alMinuto, durataScritta, giornataTipo, giornateAutista, hhmm, mediana, trattiDella, type ConsegnePalmare, type RigaLogGiro } from "@/domain/gls/giornataTipo";
import type { GruppoMezzo } from "@/domain/gls/controllo";

const h = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const log = (data: string, pda: number, e1: string | null, u1: string | null, e2: string | null, u2: string | null): RigaLogGiro => ({ data, pda, e1: e1 ? h(e1) : null, u1: u1 ? h(u1) : null, e2: e2 ? h(e2) : null, u2: u2 ? h(u2) : null });
const cons = (data: string, pda: number, prima: string, meta: string, fine: string, n = 10, fasce: Record<string, number> = {}): ConsegnePalmare => ({ data, pda, conOra: n, prima: h(prima), meta: h(meta), fine95: h(fine), fasce });
const gruppi = (x: [string, number, GruppoMezzo][]) => new Map(x.map(([d, p, g]) => [`${d}|${p}`, g]));

describe("giornata tipo dell'autista GLS", () => {
  it("mediana, minuti e durate scritte come si dicono", () => {
    expect([mediana([]), mediana([5]), mediana([1, 9, 3]), mediana([1, 2, 3, 10])]).toEqual([null, 5, 3, 2.5]);
    expect([alMinuto(570.5), alMinuto(571.5), alMinuto(570.4), alMinuto(570.6)]).toEqual([570, 572, 570, 571]); // le mezze vanno al pari, come nel riferimento
    expect([hhmm(h("09:10")), hhmm(570.5), hhmm(null)]).toEqual(["09:10", "09:30", "—"]);
    expect([durataScritta(44), durataScritta(428), durataScritta(60), durataScritta(61), durataScritta(null)]).toEqual(["44 minuti", "7 ore e 8 minuti", "1 ora", "1 ora e 1 minuto", "—"]);
  });
  it("due giri nel giorno: il primo arrivo e la prima partenza, l'ultimo rientro e l'ultima fine", () => {
    const g = giornateAutista([log("2026-11-02", 201, "08:50", "09:40", "13:00", "13:10"), log("2026-11-02", 201, "13:30", "14:00", "17:05", "17:20")], [], [], [], gruppi([["2026-11-02", 201, "VAN"]]));
    expect(g).toHaveLength(1);
    expect([g[0].e1, g[0].u1, g[0].e2, g[0].u2].map(hhmm)).toEqual(["08:50", "09:40", "17:05", "17:20"]); expect(g[0].orariValidi).toBe(true);
  });
  it("gli orari del log valgono solo se ci sono tutti e quattro e sono in ordine", () => {
    const g = giornateAutista([log("2026-11-02", 1, "09:00", "09:40", "17:00", null), log("2026-11-02", 2, "09:00", "18:00", "17:00", "17:10"), log("2026-11-02", 3, "09:00", "09:00", "17:00", "17:00")], [], [], [], new Map());
    expect(g.map((x) => x.orariValidi)).toEqual([false, false, true]);
  });
  it("i ritiri si legano al palmare con il pannello dello stesso giorno, solo se la zona è di un palmare solo", () => {
    const g = giornateAutista([], [], [{ data: "2026-11-02", zona: "Z1", ore: [h("14:10"), h("13:40"), h("16:05")] }, { data: "2026-11-02", zona: "Z2", ore: [h("15:00")] }, { data: "2026-11-02", zona: "Z3", ore: [h("15:30")] }, { data: "2026-11-03", zona: "Z1", ore: [h("12:00")] }],
      [{ data: "2026-11-02", pda: 201, zona: "Z1" }, { data: "2026-11-02", pda: 201, zona: "Z2" }, { data: "2026-11-02", pda: 305, zona: "Z2" }, { data: "2026-11-02", pda: null, zona: "Z3" }], new Map());
    // Z2 è di due palmari e Z3 di nessuno: restano fuori; il pannello del 2 non vale per il 3
    expect(g).toHaveLength(1);
    expect([g[0].pda, g[0].nRitiri, hhmm(g[0].primoRitiro), hhmm(g[0].ultimoRitiro)]).toEqual([201, 3, "13:40", "16:05"]);
    expect(g[0].fasceRitiri).toEqual({ [h("13:30")]: 1, [h("14:00")]: 1, [h("16:00")]: 1 });
  });
  it("la giornata tipo è la mediana, per gruppo e nel totale: solo rotte abbinate, solo da lunedì a venerdì, niente Terzi", () => {
    const giornate = giornateAutista(
      [log("2026-11-02", 1, "09:00", "09:40", "17:00", "17:20"), log("2026-11-03", 1, "09:10", "10:00", "17:10", "17:30"), log("2026-11-04", 1, "09:20", "09:50", "22:00", "22:30"),
        log("2026-11-02", 2, "08:00", "08:30", "15:00", "15:10"), log("2026-11-07", 1, "06:00", "06:10", "12:00", "12:10"), log("2026-11-02", 770, "05:00", "05:10", "11:00", "11:10"), log("2026-11-02", 9, "07:00", "07:10", "13:00", "13:10")],
      [cons("2026-11-02", 1, "10:30", "12:30", "15:40", 10, { [h("10:30")]: 6, [h("12:30")]: 4 }), cons("2026-11-03", 1, "10:20", "12:20", "15:50", 10, { [h("10:00")]: 10 }), cons("2026-11-02", 2, "09:00", "11:00", "14:00", 5, { [h("09:00")]: 5 })],
      [], [], gruppi([["2026-11-02", 1, "VAN"], ["2026-11-03", 1, "VAN"], ["2026-11-04", 1, "VAN"], ["2026-11-02", 2, "MOTRICE"], ["2026-11-07", 1, "VAN"], ["2026-11-02", 770, "TERZI"]]));
    const t = giornataTipo(giornate), per = new Map(t.map((x) => [x.gruppo, x]));
    expect(t.map((x) => x.gruppo)).toEqual(["TOTALE", "VAN", "MOTRICE"]);
    const van = per.get("VAN")!;
    expect([van.giornate, van.conLog, van.conConsegne, van.conRitiri]).toEqual([3, 3, 2, 0]); // il sabato 7 e il palmare 9 (senza mandato) non entrano
    expect([hhmm(van.orari.e1), hhmm(van.orari.u1), hhmm(van.orari.e2), hhmm(van.orari.u2)]).toEqual(["09:10", "09:50", "17:10", "17:30"]); // il rientro alle 22 non sposta la mediana
    expect([hhmm(van.orari.primaConsegna), hhmm(van.orari.fineConsegne), van.orari.primoRitiro]).toEqual(["10:25", "15:45", null]);
    expect([van.caricoMin, van.inGiroMin, van.giornataMin]).toEqual([40, 440, 500]);
    expect(van.fasceConsegne).toEqual([{ minuti: h("10:00"), quota: 0.5 }, { minuti: h("10:30"), quota: 0.3 }, { minuti: h("12:30"), quota: 0.2 }]);
    expect(per.get("TOTALE")!.giornate).toBe(4);
    expect(giornataTipo(giornate, false).find((x) => x.gruppo === "VAN")!.giornate).toBe(4); // con i sabati
    expect(giornataTipo([])).toEqual([]);
  });
  it("i tratti della fascia oraria: il rientro parte dall'ultima cosa fatta, consegna o ritiro", () => {
    const g = giornateAutista([log("2026-11-02", 1, "09:00", "09:40", "17:00", "17:20")], [cons("2026-11-02", 1, "10:30", "12:30", "15:40")], [{ data: "2026-11-02", zona: "Z", ore: [h("13:30"), h("16:30")] }], [{ data: "2026-11-02", pda: 1, zona: "Z" }], gruppi([["2026-11-02", 1, "CASSONATO"]]));
    const tr = trattiDella(giornataTipo(g)[0]);
    expect(tr.map((p) => [p.tratto, hhmm(p.da), hhmm(p.a)])).toEqual([["carico", "09:00", "09:40"], ["viaggio", "09:40", "10:30"], ["consegne", "10:30", "15:40"], ["ritiri", "13:30", "16:30"], ["rientro", "16:30", "17:00"], ["chiusura", "17:00", "17:20"]]);
    // senza consegne né ritiri restano solo i tratti del log
    expect(trattiDella(giornataTipo(giornateAutista([log("2026-11-02", 1, "09:00", "09:40", "17:00", "17:20")], [], [], [], gruppi([["2026-11-02", 1, "VAN"]])))[0]).map((p) => p.tratto)).toEqual(["carico", "chiusura"]);
  });
});
