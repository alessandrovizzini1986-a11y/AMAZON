/**
 * Battito di una sessione di lavoro lunga: chi sta lavorando, a che punto è, da quanto non si fa sentire.
 * Serve quando il titolare chiede che un lavoro vada avanti da solo e che una sessione di riserva subentri se quella principale
 * si ferma (23/12/2026: «se finisci Fable passa a Opus 5.6»). Due sessioni non devono mai lavorare insieme sullo stesso lavoro.
 *
 * Uso:  NEON_URL=... node scripts/battito-sessione-neon.mjs <lavoro> leggi
 *       NEON_URL=... node scripts/battito-sessione-neon.mjs <lavoro> scrivi <chi> <stato> ["nota"]
 * stato: IN_CORSO | PRESO_IN_CARICO | FINITO. Le righe stanno nel registro (AuditLog, azione «sessione.battito»): niente si cancella.
 */
import { neon } from "@neondatabase/serverless";
import { ProxyAgent, setGlobalDispatcher } from "undici";
import crypto from "node:crypto";

if (process.env.HTTPS_PROXY) setGlobalDispatcher(new ProxyAgent(process.env.HTTPS_PROXY));
if (!process.env.NEON_URL) throw new Error("NEON_URL mancante");
const [lavoro, modo, chi, stato, nota] = process.argv.slice(2);
if (!lavoro || !["leggi", "scrivi"].includes(modo)) throw new Error("Uso: <lavoro> leggi | <lavoro> scrivi <chi> <stato> [nota]");
const sql = neon(process.env.NEON_URL);
if (modo === "scrivi") {
  if (!chi || !["IN_CORSO", "PRESO_IN_CARICO", "FINITO"].includes(stato)) throw new Error("Serve chi e uno stato tra IN_CORSO, PRESO_IN_CARICO, FINITO");
  await sql`insert into "AuditLog" (id, action, entity, "entityId", meta) values (${"c" + crypto.randomBytes(12).toString("hex")}, 'sessione.battito', 'Sessione', ${lavoro}, ${JSON.stringify({ chi, stato, nota: nota ?? null })}::jsonb)`;
}
const r = await sql`select meta, "createdAt", round(extract(epoch from (now() - "createdAt")) / 60)::int as minuti from "AuditLog" where action = 'sessione.battito' and "entityId" = ${lavoro} order by "createdAt" desc limit 5`;
if (!r.length) console.log("nessun battito per", lavoro);
for (const x of r) console.log(`${x.minuti} minuti fa | ${x.meta.chi} | ${x.meta.stato}${x.meta.nota ? " | " + x.meta.nota : ""}`);
