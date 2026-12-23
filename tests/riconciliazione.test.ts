import { beforeEach, describe, expect, it, vi } from "vitest";

/** Un confronto che non si è potuto fare resta in elenco come «manca un dato»: sparendo, la pagina direbbe «Sì, tornano tutti». Dati inventati. */
const stato = vi.hoisted(() => ({ tracking: true, buste: true, rol: "fuori" as "fuori" | "errore" }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/config", () => ({ getConfigStringArray: async () => ["GLS"] }));
vi.mock("@/lib/personale/std", () => ({ ultimaQueryStd: async () => ({ versione: "2026-11-20", contratti: [] }) }));
vi.mock("@/lib/personale/rolExf", () => ({ rolExfInScadenza: async () => { if (stato.rol === "errore") throw new Error("lettura fallita"); return null; } }));
vi.mock("@/lib/db", () => {
  const p = { cf: "AAAAAA00A00A000A", station: "DER1" };
  return { db: {
    organicoPersona: { findFirst: async () => ({ versione: "2026-11" }), findMany: async () => [{ ...p, cognome: "PROVA", nome: "UNO", dataAssunzione: new Date("2020-01-01"), dataCessazione: null }] },
    trackingPersonaMese: { findFirst: async () => (stato.tracking ? { mese: "2026-11" } : null), findMany: async () => [{ ...p, chiave: "x", nome: "PROVA UNO" }] },
    bustaCedolino: { findFirst: async () => (stato.buste ? { meseBusta: "2026-11" } : null), findMany: async () => [{ ...p, nome: "PROVA UNO" }] },
    vehicle: { groupBy: async () => [] }, station: { findMany: async () => [] },
  } };
});
import { totaliAConfronto } from "@/lib/riconciliazione";
import { confrontiMancanti, eccezioni } from "@/domain/raccordo";
import { fraseTotali } from "@/app/(app)/controlli/totali/sintesi";

describe("Totali a confronto: un confronto non fatto non sparisce", () => {
  beforeEach(() => { stato.tracking = true; stato.buste = true; stato.rol = "fuori"; });
  it("tutto letto: tornano, e i ROL fuori dai loro mesi non sono un dato che manca", async () => {
    const b = await totaliAConfronto();
    expect(confrontiMancanti(b)).toBe(0);
    expect(fraseTotali(b).testo).toBe("Sì, i totali tornano tutti.");
  });
  it("senza tracking, senza buste o con i ROL non letti: «non so dirlo per tutti», senza eccezioni inventate", async () => {
    for (const rompi of [() => { stato.tracking = false; }, () => { stato.buste = false; }, () => { stato.rol = "errore"; }]) {
      stato.tracking = true; stato.buste = true; stato.rol = "fuori"; rompi();
      const b = await totaliAConfronto();
      expect(fraseTotali(b)).toEqual({ testo: "Non so dirlo per tutti: a 1 totale manca un dato. Gli altri tornano.", tono: "warn" });
      expect(eccezioni(b)).toEqual([]);
    }
  });
});
