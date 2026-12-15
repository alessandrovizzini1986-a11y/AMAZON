import { describe, expect, it } from "vitest";
import { codiceDaIntestazione, codiceGiusto, creaCodice, improntaCodice } from "@/domain/codiceConnettore";
import { rispondiMcp, type Strumento } from "@/domain/mcp";

const server = { name: "fleetdsp", title: "FleetDSP", version: "1.0.0", instructions: "prova" };
const strumento = (leggi: Strumento["leggi"]): Strumento => ({ name: "stato_flotta", title: "Stato", description: "prova", annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, leggi });
const chiedi = (method: string, params?: unknown, leggi: Strumento["leggi"] = async () => ({ ok: 1 })) => rispondiMcp({ jsonrpc: "2.0", id: 7, method, params }, server, [strumento(leggi)]) as Promise<any>; // la forma la controllano i test

describe("codice del connettore", () => {
  it("entra solo il codice giusto, scritto come Bearer", () => {
    const c = creaCodice(), i = improntaCodice(c);
    expect(codiceGiusto(codiceDaIntestazione(`Bearer ${c}`), i)).toBe(true);
    expect(codiceGiusto(codiceDaIntestazione(`bearer ${c}`), i)).toBe(true);
    expect(codiceGiusto(codiceDaIntestazione(`Bearer ${creaCodice()}`), i)).toBe(false);
    expect(codiceGiusto(codiceDaIntestazione(`Bearer ${c}`), null)).toBe(false);
  });
  it("una forma sbagliata non arriva al database", () => {
    const c = creaCodice();
    for (const v of [null, "", "Bearer", c, `Basic ${c}`, `Bearer ${c}x`, `Bearer ${c} x`, `Bearer ${improntaCodice(c)}`]) expect(codiceDaIntestazione(v)).toBe(null);
  });
  it("ogni codice è diverso e l'impronta non lo contiene", () => {
    const a = creaCodice(), b = creaCodice();
    expect(a === b).toBe(false);
    expect(improntaCodice(a)).not.toContain(a.slice(5, 15));
  });
});

describe("protocollo del connettore", () => {
  it("initialize: la versione chiesta se la conosce, altrimenti la più nuova", async () => {
    expect((await chiedi("initialize", { protocolVersion: "2025-06-18" })).result["protocolVersion"]).toBe("2025-06-18");
    expect((await chiedi("initialize", { protocolVersion: "1999-01-01" })).result["protocolVersion"]).toBe("2025-11-25");
  });
  it("tools/list: un solo strumento, dichiarato in sola lettura, senza la funzione", async () => {
    const t = ((await chiedi("tools/list")).result["tools"] as Record<string, unknown>[]);
    expect(t.length).toBe(1);
    expect(t[0].annotations).toEqual({ readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
    expect(Object.keys(t[0]).includes("leggi")).toBe(false);
  });
  it("tools/call: i dati come testo e come oggetto; un guasto non racconta il motivo", async () => {
    expect((await chiedi("tools/call", { name: "stato_flotta" })).result).toEqual({ content: [{ type: "text", text: '{"ok":1}' }], structuredContent: { ok: 1 } });
    const g = await chiedi("tools/call", { name: "stato_flotta" }, async () => { throw new Error("SEGRETO postgres://"); });
    expect(g.result["isError"]).toBe(true);
    expect(JSON.stringify(g)).not.toContain("SEGRETO");
    expect((await chiedi("tools/call", { name: "altro" })).error["code"]).toBe(-32602);
  });
  it("le notifiche non hanno risposta; metodi e messaggi sbagliati sì", async () => {
    expect(await rispondiMcp({ jsonrpc: "2.0", method: "notifications/initialized" }, server, [])).toBe(null);
    expect((await chiedi("resources/list")).error["code"]).toBe(-32601);
    for (const m of [null, 3, "x", {}, { id: 1, method: "ping" }]) expect(((await rispondiMcp(m, server, [])) as { error: { code: number } }).error.code).toBe(-32600);
  });
});
