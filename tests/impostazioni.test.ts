import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import { CONFIG_DEFAULTS } from "@/lib/config";
import { ALTRE, GRUPPI_IMPOSTAZIONI, perGruppo } from "@/domain/impostazioni";
import { fraseUtenti } from "@/app/(app)/users/sintesi";

describe("Configurazione: le impostazioni per gruppo", () => {
  it("ogni impostazione del programma ha un nome in parole e un gruppo che esiste", () => {
    for (const [k, x] of Object.entries(CONFIG_DEFAULTS)) {
      expect(GRUPPI_IMPOSTAZIONI, k).toContain(x.gruppo);
      expect(x.nome.length, k).toBeGreaterThan(3);
      expect(x.nome, k).not.toBe(k);
    }
    expect(new Set(Object.values(CONFIG_DEFAULTS).map((x) => x.nome)).size).toBe(Object.keys(CONFIG_DEFAULTS).length);
  });
  it("nessuna riga del database si perde: quelle che il programma non conosce finiscono in «Altre»", () => {
    const righe = [...Object.keys(CONFIG_DEFAULTS), "una.chiave.di.prima", "constructor"].map((key) => ({ key }));
    const g = perGruppo(righe, CONFIG_DEFAULTS);
    expect(g.flatMap((x) => x.righe)).toHaveLength(righe.length);
    expect(g.at(-1)).toMatchObject({ gruppo: ALTRE, righe: [{ nome: "una.chiave.di.prima" }, { nome: "constructor" }] });
  });
});

describe("Utenti: la frase in testa", () => {
  const u = (active: boolean, deveCambiarePassword: boolean) => ({ active, deveCambiarePassword });
  it("contano solo gli attivi", () => {
    expect(fraseUtenti([u(true, true), u(true, false), u(false, true)])).toBe("2 persone possono entrare, 1 deve ancora cambiare la password.");
    expect(fraseUtenti([u(true, false)], true)).toBe("1 persona può entrare tra quelle trovate, e nessuno deve ancora cambiare la password.");
    expect(fraseUtenti([], true)).toBe("Nessun utente con questi filtri.");
  });
});
