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
  const genere = tipo === "CONSEGNE" ? "CONSEGNA" : "RITIRO", primaDi = new Date(Date.parse(dal) - 30 * 864e5).toISOString().slice(0, 10);
  // le righe dei 30 giorni prima, già nel database: queste stampe le chiudono, come fa il sito quando ne arriva una
  const vecchie = (await sql.query(`select data, genere, riga, chiave, rivista, "rivistaFatto", "riuscitaIl", "giacenzaIl" from "GlsRigaAperta" where genere = $1 and data >= $2 and data < $3`, [genere, primaDi, dal])).map((r: any) => ({ ...r, ...(r.rivista >= dal ? { rivista: null, rivistaFatto: null } : {}), riuscitaIl: r.riuscitaIl >= dal ? null : r.riuscitaIl, giacenzaIl: r.giacenzaIl >= dal ? null : r.giacenzaIl })) as RigaAperta[];
  const tutte: (RigaAperta & { fileId: string })[] = [], aperte = new Map<string, RigaAperta[]>(), giorni = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  for (const r of vecchie) aperte.set(r.chiave, [...(aperte.get(r.chiave) ?? []), r]);
  for (const f of file) { // in fila per giorno: ogni stampa chiude le righe dei giorni prima
    const a = lette.get(f.id); if (!a) { console.log(`${f.dal}: non letto`); continue; }
    // come `segnaViste` del sito: la prima volta che ricompare, la prima che riesce, la prima con la giacenza; solo entro 30 giorni
    for (const [k, fatto] of a.viste) for (const r of aperte.get(k) ?? []) { if (r.data >= a.data || giorni(r.data, a.data) > 30) continue; if (!r.rivista) { r.rivista = a.data; r.rivistaFatto = fatto; } if (fatto) r.riuscitaIl ??= a.data; if (a.inGiacenza.has(k)) r.giacenzaIl ??= a.data; }
    for (const x of a.righe) { const r = { ...x, rivista: null, rivistaFatto: null, riuscitaIl: null, giacenzaIl: null, fileId: f.id as string }; tutte.push(r); aperte.set(x.chiave, [...(aperte.get(x.chiave) ?? []), r]); }
  }
  const chiuse = tutte.filter((r) => r.rivista).length;
  console.log(`${tipo}: ${file.length} stampe, ${tutte.length} righe, ${chiuse} riviste dopo, ${tutte.filter((r) => r.riuscitaIl).length} riuscite, ${tutte.filter((r) => r.riuscitaIl && r.rivistaFatto === false).length} non al primo ritorno, ${tutte.filter((r) => r.giacenza).length} giacenze da aprire, ${tutte.filter((r) => r.giacenza && r.giacenzaIl).length} aperte dopo${op === "applica" ? "" : " (prova)"}`);
  if (op !== "applica") continue;
  // lo stesso lucchetto del sito, e solo le righe delle stampe lette e ancora valide: una arrivata intanto non si tocca
  const ids = [...lette.keys()], giorniLetti = [...lette.values()].map((a) => a.data), q = [sql.query(`select pg_advisory_xact_lock(918274)`), 
    // anche quelle di una stampa sostituita: resterebbero lì e il giorno risulterebbe «non letto»
    sql.query(`delete from "GlsRigaAperta" r where genere = $1 and ("fileId" = any($2) or (data = any($3) and not exists (select 1 from "GlsFile" f where f.id = r."fileId" and f.stato = 'VALIDO')))`, [genere, ids, giorniLetti])];
  for (let i = 0; i < vecchie.length; i += 3000) q.push(sql.query(`update "GlsRigaAperta" r set rivista = v.rivista, "rivistaFatto" = v."rivistaFatto", "riuscitaIl" = v."riuscitaIl", "giacenzaIl" = v."giacenzaIl" from jsonb_populate_recordset(null::"GlsRigaAperta", $1::jsonb) v where v.data = r.data and v.genere = r.genere and v.riga = r.riga`, [JSON.stringify(vecchie.slice(i, i + 3000))]));
  for (let i = 0; i < tutte.length; i += 3000) q.push(sql.query(`insert into "GlsRigaAperta" (data, genere, riga, chiave, pda, zona, motivo, giacenza, ora, rivista, "rivistaFatto", "riuscitaIl", "giacenzaIl", "fileId") select data, genere, riga, chiave, pda, zona, motivo, giacenza, ora, rivista, "rivistaFatto", "riuscitaIl", "giacenzaIl", "fileId" from jsonb_populate_recordset(null::"GlsRigaAperta", $1::jsonb) r where exists (select 1 from "GlsFile" f where f.id = r."fileId" and f.stato = 'VALIDO') on conflict do nothing`, [JSON.stringify(tutte.slice(i, i + 3000))]));
  await sql.transaction(q);
}
