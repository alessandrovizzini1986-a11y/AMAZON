import { describe, expect, it } from "vitest";
import { andamento, driverDa, giudizio, METRICHE, scorecardDa } from "@/domain/qualitaAmazon";

// dati inventati, con i nomi dei campi di Amazon
const Q = { dsp_metric: 74.71, dsp_final_tier: "GREAT", quality_swc_category_score: "70.78", quality_swc_category_tier: "Great", safety_compl_category_score: 89.6, safety_compl_category_tier: "Fantastic",
  dcr_metric: 0.9764, dcr_tier: "Fair", dnr_dpmo_metric: 2309, dnr_dpmo_tier: "Poor", dsc_dpmo: 1418, dsc_dpmo_tier: "Fair", cdf_dpmo: 5127, cdf_dpmo_tier: "Poor", customerescalation_metric: 32,
  customerescalation_tier: "Fair", pod_metric: 0.9975, pod_tier: "Great", cc_metric: 0.9389, cc_tier: "Poor", delivered_count: 97185, last_updated_time: "2026-12-09T13:08:39Z" };
const S = { total_score: 74.71, status: "GREAT", dvic_compliance: 99.27, dvic_tier: "Fantastic", vsa_compliance: 99.22, vsa_tier: "Fantastic", last_updated_time: "2026-12-10T10:00:00Z" };

describe("scorecard di Amazon per station e settimana", () => {
  it("i giudizi si riportano a una forma sola; uno sconosciuto resta vuoto", () => {
    expect(giudizio("GREAT")).toBe("Great");
    expect(giudizio("Fantastic Plus")).toBe("Fantastic+");
    expect(giudizio("fantastic+")).toBe("Fantastic+");
    expect(giudizio("")).toBeNull();
    expect(giudizio("Ottimo")).toBeNull();
  });
  it("legge punteggio, qualità, sicurezza e le metriche; le frazioni diventano percentuali", () => {
    const x = scorecardDa("DER1", "2026-W49", Q, S);
    expect(x).toMatchObject({ punteggio: 74.71, giudizio: "Great", qualita: { valore: 70.78, giudizio: "Great" }, sicurezza: { valore: 89.6, giudizio: "Fantastic" }, consegnati: 97185, aggiornatoIl: "2026-12-10T10:00:00Z" });
    expect(x.metriche.dcr).toEqual({ valore: 97.64, giudizio: "Fair" });
    expect(x.metriche.dnr).toEqual({ valore: 2309, giudizio: "Poor" });
    expect(x.metriche.pod).toEqual({ valore: 99.75, giudizio: "Great" });
    expect(x.metriche.dvic).toEqual({ valore: 99.27, giudizio: "Fantastic" });
    expect(Object.keys(x.metriche)).toEqual(METRICHE.map((m) => m.id));
  });
  it("quello che manca resta vuoto, non zero", () => {
    const x = scorecardDa("DLZ3", "2026-W46", { dsp_metric: 0, dcr_metric: "" }, null);
    expect(x.punteggio).toBe(0);
    expect(x.metriche.dcr).toEqual({ valore: null, giudizio: null });
    expect(x.metriche.vsa).toEqual({ valore: null, giudizio: null });
    expect(x.sicurezza).toEqual({ valore: null, giudizio: null });
    expect(x.aggiornatoIl).toBeNull();
  });
  it("andamento dalla settimana prima: salire è un bene solo per le metriche «più alto è meglio»", () => {
    expect(andamento(97.64, 98.37, "alto")).toEqual({ differenza: -0.73, verso: "peggio" });
    expect(andamento(2309, 1800, "basso")).toEqual({ differenza: 509, verso: "peggio" });
    expect(andamento(1418, 1612, "basso")).toEqual({ differenza: -194, verso: "meglio" });
    expect(andamento(5, 5, "basso")!.verso).toBe("uguale");
    expect(andamento(null, 5, "alto")).toBeNull();
  });
  it("riga del driver: percentuali e conteggi, senza nomi", () => {
    expect(driverDa("DER1", "T1", { delivered: "640", dispatched: 655, dcr_metric: 0.9771, dnr: 2, dnr_dpmo_metric: 3125, dsc_dpmo: 0, cdf_dpmo: "", pod_metric: 0.98, cc_metric: 1, escalations_count: 0, da_name: "Nome Inventato" }))
      .toEqual({ transporterId: "T1", stazione: "DER1", consegnati: 640, spediti: 655, dcr: 97.71, dnr: 2, dnrDpmo: 3125, dscDpmo: 0, cdfDpmo: null, pod: 98, cc: 100, reclami: 0 });
  });
});
