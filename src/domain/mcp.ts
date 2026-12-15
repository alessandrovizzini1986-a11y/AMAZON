/**
 * Connettore per Claude: il minimo del protocollo MCP («Streamable HTTP», risposte JSON, nessuna sessione) per dare a Claude
 * strumenti in sola lettura. Puro: niente rete, niente database. L'accesso lo controlla la route, prima di arrivare qui.
 */
export const VERSIONI_MCP = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;

export interface Strumento {
  name: string; title: string; description: string;
  /** legge e basta: senza `readOnlyHint` il telefono non lo chiama da solo */
  annotations: { readOnlyHint: true; destructiveHint: false; idempotentHint: true; openWorldHint: false };
  leggi: () => Promise<Record<string, unknown>>;
}
export interface ServerMcp { name: string; title: string; version: string; instructions: string }

type Id = string | number | null;
const esito = (id: Id, result: unknown) => ({ jsonrpc: "2.0" as const, id, result });
export const erroreMcp = (id: Id, code: number, message: string) => ({ jsonrpc: "2.0" as const, id, error: { code, message } });

/** La risposta a un messaggio JSON-RPC, o null se non ne vuole una (notifiche e risposte del client). */
export async function rispondiMcp(m: unknown, server: ServerMcp, strumenti: Strumento[]): Promise<object | null> {
  if (typeof m !== "object" || m === null || Array.isArray(m)) return erroreMcp(null, -32600, "Richiesta non valida");
  const { jsonrpc, id, method, params } = m as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
  const conId = typeof id === "string" || typeof id === "number";
  if (jsonrpc !== "2.0") return erroreMcp(conId ? (id as Id) : null, -32600, "Richiesta non valida");
  if (typeof method !== "string") return "result" in m || "error" in m ? null : erroreMcp(conId ? (id as Id) : null, -32600, "Richiesta non valida");
  if (!conId) return null;
  const x = id as Id, p = (typeof params === "object" && params !== null ? params : {}) as Record<string, unknown>;

  if (method === "initialize") {
    const chiesta = VERSIONI_MCP.find((v) => v === p.protocolVersion);
    const { instructions, ...serverInfo } = server;
    return esito(x, { protocolVersion: chiesta ?? VERSIONI_MCP[0], capabilities: { tools: {} }, serverInfo, instructions });
  }
  if (method === "ping") return esito(x, {});
  if (method === "tools/list") {
    return esito(x, { tools: strumenti.map(({ leggi: _leggi, ...s }) => ({ ...s, inputSchema: { type: "object", properties: {}, additionalProperties: false } })) });
  }
  if (method === "tools/call") {
    const s = strumenti.find((t) => t.name === p.name);
    if (!s) return erroreMcp(x, -32602, "Strumento sconosciuto");
    try {
      const dati = await s.leggi();
      return esito(x, { content: [{ type: "text", text: JSON.stringify(dati) }], structuredContent: dati });
    } catch { return esito(x, { content: [{ type: "text", text: "Dati non disponibili adesso, riprova tra poco." }], isError: true }); } // mai il messaggio interno
  }
  return erroreMcp(x, -32601, "Metodo non disponibile");
}
