// Rifà dagli originali in archivio le righe aperte del controllo di ogni mattina di GLS (tabella «GlsRigaAperta», regole in
// src/domain/gls/mattina.ts): serve per lo storico, dopo aver caricato file da una sessione o se cambia una regola.
// Uso: NEON_URL=… npx tsx scripts/righe-aperte-gls-neon.mts <dal AAAA-MM-GG> [applica]      Non stampa numeri di spedizioni né nomi.
import { gunzipSync } from "node:zlib";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { aperteDi } from "../src/domain/gls/righeAperte.ts";
import type { RigaAperta } from "../src/domain/gls/mattina.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!), [dal, op] = process.argv.slice(2);
if (!/^\d{4}-\d{2}-\d{2}$/.test(dal ?? "")) { console.error("uso: righe-aperte-gls-neon.mts <dal> [applica]"); process.exit(1); }
for (const tipo of ["CONSEGNE", "RITIRI_ORARIO"] as const) {
  const file = await sql.query(`select id, dal from "GlsFile" where tipo = $1 and stato = 'VALIDO' and dal >= $2 order by dal`, [tipo, dal]);
  const lette = new Map<string, NonNullable<ReturnType<typeof aperteDi>>>();
  for (let i = 0; i < file.length; i += 8) await Promise.all(file.slice(i, i + 8).map(async (f: any) => {
    const p = await sql.query(`select encode(dati, 'base64') as b from "GlsFileParte" where "fileId" = $1 order by n`, [f.id]);
    const a = aperteDi(new Uint8Array(gunzipSync(Buffer.concat(p.map((x: any) => Buffer.from(x.b, "base64"))))), tipo); if (a) lette.set(f.id, a);
  }));
  const tutte: (RigaAperta & { fileId: string })[] = [], aperte = new Map<string, RigaAperta[]>();
  for (const f of file) { // in fila per giorno: ogni stampa chiude le righe dei giorni prima
    const a = lette.get(f.id); if (!a) { console.log(`${f.dal}: non letto`); continue; }
    for (const [k, fatto] of a.viste) { for (const r of aperte.get(k) ?? []) { r.rivista = a.data; r.rivistaFatto = fatto; } aperte.delete(k); }
    for (const x of a.righe) { const r = { ...x, rivista: null, rivistaFatto: null, fileId: f.id as string }; tutte.push(r); aperte.set(x.chiave, [...(aperte.get(x.chiave) ?? []), r]); }
  }
  const genere = tipo === "CONSEGNE" ? "CONSEGNA" : "RITIRO", chiuse = tutte.filter((r) => r.rivista).length;
  console.log(`${tipo}: ${file.length} stampe, ${tutte.length} righe, ${chiuse} riviste dopo, ${tutte.filter((r) => r.giacenza).length} giacenze da aprire${op === "applica" ? "" : " (prova)"}`);
  if (op !== "applica") continue;
  // lo stesso lucchetto del sito, e solo le righe delle stampe lette e ancora valide: una arrivata intanto non si tocca
  const ids = [...lette.keys()], q = [sql.query(`select pg_advisory_xact_lock(918274)`), sql.query(`delete from "GlsRigaAperta" where genere = $1 and "fileId" = any($2)`, [genere, ids])];
  for (let i = 0; i < tutte.length; i += 3000) q.push(sql.query(`insert into "GlsRigaAperta" (data, genere, riga, chiave, pda, zona, motivo, giacenza, ora, rivista, "rivistaFatto", "fileId") select data, genere, riga, chiave, pda, zona, motivo, giacenza, ora, rivista, "rivistaFatto", "fileId" from jsonb_populate_recordset(null::"GlsRigaAperta", $1::jsonb) r where exists (select 1 from "GlsFile" f where f.id = r."fileId" and f.stato = 'VALIDO') on conflict do nothing`, [JSON.stringify(tutte.slice(i, i + 3000))]));
  await sql.transaction(q);
}
