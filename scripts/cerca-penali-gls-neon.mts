// Cerca nelle stampe di consegne e ritiri in archivio i numeri scritti accanto alle penali dei mandati GLS, e scrive giorno,
// palmare, ora ed esito in `GlsPenaleTrovata`. Stesse regole del sito (`cercaPenaliGls`), che lo fa da solo a ogni mandato nuovo:
// serve la prima volta, o per rifarle tutte. Uso: NEON_URL=… npx tsx scripts/cerca-penali-gls-neon.mts [applica]
import { gunzipSync } from "node:zlib";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { finestra, numeriDaNota, provaDa, tracciaDi, type RigaStampa } from "../src/domain/gls/penali.ts";
import { righeCercate } from "../src/domain/gls/penaliStampe.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!), applica = process.argv.includes("applica");
const san = await sql.query(`select data, note from "MandatoSanzione" where "societaCod" = 91`);
const numeri = new Map(san.flatMap((s: any) => numeriDaNota(s.note).map((n) => [n.chiave, { ...n, mandato: s.data.slice(0, 7) }] as const))), chiavi = new Set(numeri.keys());
const file = await sql.query(`select id, tipo from "GlsFile" where stato = 'VALIDO' and tipo in ('CONSEGNE', 'RITIRI_ORARIO') order by dal`);
const righe = new Map<string, (RigaStampa & { file: string })[]>();
const uno = async (f: any) => {
  const parti = await sql.query(`select encode(dati, 'base64') as b from "GlsFileParte" where "fileId" = $1 order by n`, [f.id]);
  for (const r of righeCercate(new Uint8Array(gunzipSync(Buffer.concat(parti.map((p: any) => Buffer.from(p.b, "base64"))))), f.tipo, chiavi)) righe.set(r.chiave, [...(righe.get(r.chiave) ?? []), { ...r, file: f.id }]);
};
for (let i = 0; i < file.length; i += 10) await Promise.all(file.slice(i, i + 10).map(uno));
const out = [...numeri.values()].map((n) => { const q = finestra(n.mandato), mie = (righe.get(n.chiave) ?? []).filter((r) => r.giorno >= q.dal && r.giorno <= q.al), t = tracciaDi(n.chiave, n.tipo, mie); return { volte: 0, ...n, ...t, righe: provaDa(mie), cercataIl: new Date().toISOString() }; });
console.log(`${out.length} numeri, ${out.filter((x: any) => x.giorno).length} trovati${applica ? "" : " (prova: niente è stato scritto)"}.`);
if (applica) await sql.transaction([sql.query(`delete from "GlsPenaleTrovata"`), sql.query(`insert into "GlsPenaleTrovata" select * from jsonb_populate_recordset(null::"GlsPenaleTrovata", $1::jsonb)`, [JSON.stringify(out)])]);
