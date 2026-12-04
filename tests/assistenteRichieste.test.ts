import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@anthropic-ai/sdk/helpers/beta/json-schema", () => ({ betaTool: (x: unknown) => x }));
const creata: unknown[] = [], avvisi: unknown[] = [];
vi.mock("@/lib/db", () => ({
  db: {
    richiestaSviluppo: { create: vi.fn(async (x: { data: unknown }) => { creata.push(x.data); return { numero: 7 }; }) },
    user: { findMany: vi.fn(async () => [{ id: "capo1" }, { id: "capo2" }]) },
    notificaUtente: { createMany: vi.fn(async (x: { data: unknown[] }) => { avvisi.push(...x.data); return { count: x.data.length }; }) },
    auditLog: { create: vi.fn(async () => ({})) },
  },
}));

const utente = (superAdmin: boolean) => ({ id: superAdmin ? "capo1" : "sara1", name: superAdmin ? "Titolare" : "Utente Prova", email: "x@y.z", role: "ADMIN", stationId: null, superAdmin, nascosti: [] }) as never;

describe("richieste di modifica dalla chat", () => {
  it("lo strumento c'è per il super admin e per chi è nell'elenco, non per gli altri", async () => {
    const { strumentiPer } = await import("@/lib/assistente/strumenti");
    const nomi = (u: never, puoRichiedere?: boolean) => strumentiPer(u, { pagina: null, allegati: [], puoRichiedere }).map((t) => t.name);
    expect(nomi(utente(true))).toContain("richiesta_modifica");
    expect(nomi(utente(false))).not.toContain("richiesta_modifica");
    expect(nomi(utente(false), true)).toContain("richiesta_modifica");
  });
  it("quella di un altro utente aspetta l'approvazione e avvisa i super admin", async () => {
    const { strumentiPer } = await import("@/lib/assistente/strumenti");
    const t = strumentiPer(utente(false), { pagina: "/compliance", allegati: [], puoRichiedere: true }).find((x) => x.name === "richiesta_modifica")!;
    const out = await t.run({ titolo: "Nuovo campo", descrizione: "Aggiungere una colonna" });
    expect(creata.at(-1)).toMatchObject({ stato: "DA_APPROVARE", creatoDaId: "sara1", pagina: "/compliance" });
    expect(avvisi).toHaveLength(2);
    expect(avvisi[0]).toMatchObject({ userId: "capo1", href: "/richieste" });
    expect(String(out)).toMatch(/approvazione/);
  });
  it("quella del super admin è subito nuova, senza avvisi", async () => {
    const { strumentiPer } = await import("@/lib/assistente/strumenti");
    const prima = avvisi.length;
    await strumentiPer(utente(true), { pagina: null, allegati: [] }).find((x) => x.name === "richiesta_modifica")!.run({ titolo: "x", descrizione: "y" });
    expect(creata.at(-1)).toMatchObject({ stato: "NUOVA" });
    expect(avvisi.length).toBe(prima);
  });
});
