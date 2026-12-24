// Carica su Neon i file giornalieri di GLS E3 (consegne, ritiri con l'orario, pannello dei ritiri, log, report, forecast)
// quando li manda il titolare alla sessione; di norma li carica chi segue GLS dalla pagina «File GLS» (/gls/file).
// Stesse regole della pagina (src/lib/gls/file.ts): il tipo si riconosce dal contenuto, lo stesso file (sha256) non si
// ricarica, un file che non passa i suoi controlli resta «da verificare» e non entra nei numeri, un file nuovo per lo
// stesso tipo e giorno prende il posto del vecchio (che resta in archivio, «sostituito»). Lettura e righe da scrivere
// sono quelle del sito (`leggiFileGls`): qui cambia solo il modo di scrivere, perché da una sessione la connessione a
// Neon è HTTP e non fa transazioni interattive.
// I mandati hanno il loro script: scripts/carica-mandati-neon.mts. Lo «Stato parco» non si conserva (ha i PIN delle carte).
// Uso: NEON_URL=… npx tsx scripts/carica-file-gls-neon.mts <file o cartella> [...] [applica]   (senza «applica»: solo prova)
// I file hanno nomi di autisti e destinatari: restano fuori dal repo.
import crypto from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { leggiFileGls } from "../src/lib/gls/leggiFile.ts";
import { personeGls } from "../src/domain/gls/autisti.ts";
import { eCumulativo, eDiUnGiorno } from "../src/domain/gls/fileGls.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!);
const arg = process.argv.slice(2), applica = arg.includes("applica"), posti = arg.filter((a) => a !== "applica");
if (!posti.length) { console.error("uso: carica-file-gls-neon.mts <file o cartella> [...] [applica]"); process.exit(1); }
const id = () => "c" + crypto.randomBytes(12).toString("hex");
const file: string[] = [];
const vai = (p: string) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) vai(path.join(p, f)); else file.push(p); };
posti.forEach(vai);

// le tabelle che `scrivi` può toccare: una in più va aggiunta qui, apposta
const TAB: Record<string, string> = { glsLogGiro: "GlsLogGiro", glsMezzoGiorno: "GlsMezzoGiorno", glsReportGiorno: "GlsReportGiorno", glsForecastGiorno: "GlsForecastGiorno", glsConsegneGiorno: "GlsConsegneGiorno", glsRitiriZona: "GlsRitiriZona", glsPannelloGiorno: "GlsPannelloGiorno" };
/** Al posto della transazione di Prisma: mette in fila le stesse cancellazioni e gli stessi inserimenti, da mandare insieme. */
function fila(q: any[]) {
  return new Proxy({}, { get: (_t, modello: string) => {
    const t = TAB[modello]; if (!t) throw new Error(`tabella non prevista: ${modello}`);
    return {
      deleteMany: async ({ where }: any) => {
        const voci = Object.entries(where); if (voci.length !== 1) throw new Error("cancellazione non prevista");
        const [col, v] = voci[0] as [string, any];
        q.push(v && typeof v === "object" ? sql.query(`delete from "${t}" where "${col}" = any($1)`, [v.in]) : sql.query(`delete from "${t}" where "${col}" = $1`, [v]));
      },
      createMany: async ({ data, skipDuplicates }: any) => {
        if (!data.length) return;
        const col = [...new Set(data.flatMap((r: any) => Object.keys(r)))].map((c) => `"${c}"`).join(",");
        q.push(sql.query(`insert into "${t}" (${col}) select ${col} from jsonb_populate_recordset(null::"${t}", $1::jsonb)${skipDuplicates ? " on conflict do nothing" : ""}`, [JSON.stringify(data)]));
      },
    };
  } }) as any;
}

let caricati = 0, daVerificare = 0, saltati = 0;
for (const p of file) {
  const nome = path.basename(p), bytes = new Uint8Array(readFileSync(p)), sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  if ((await sql.query(`select 1 from "GlsFile" where sha256 = $1 and stato <> 'IN_ARRIVO' limit 1`, [sha256])).length) { console.log(`${nome}: già caricato`); saltati++; continue; }
  let l: Awaited<ReturnType<typeof leggiFileGls>>;
  try { l = await leggiFileGls(bytes); } catch (e: any) { console.log(`${nome}: NON SI LEGGE · ${e.message} (dalla pagina resterebbe «da verificare»: qui non lo carico)`); saltati++; continue; }
  if (typeof l === "string") { console.log(`${nome}: ${l === "MANDATO" ? "è un mandato: usa scripts/carica-mandati-neon.mts" : l === "STATO_PARCO" ? "Stato parco: non si conserva" : l === "STAMPA_SBAGLIATA" ? "stampa dei ritiri sbagliata (un solo autista o una sola zona): rifiutata" : "non riconosciuto"}`); saltati++; continue; }
  const ok = !l.falliti.length;
  console.log(`${nome}: ${l.tipo} ${l.dal ?? "—"}${l.al && l.al !== l.dal ? "…" + l.al : ""} · ${l.riassunto} · ${ok ? "controlli a posto" : "DA VERIFICARE: " + l.falliti.join(" | ")}${l.note.length ? " · note: " + l.note.join("; ") : ""}`);
  if (!applica) continue;
  const fid = id(), gz = gzipSync(Buffer.from(bytes)), q: any[] = [];
  q.push(sql.query(`insert into "GlsFile" (id, sha256, nome, tipo, dal, al, giorni, stato, dimensione, size, righe, dettaglio, "caricatoDa") values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,'sessione')`,
    [fid, sha256, nome.slice(0, 200), l.tipo, l.dal, l.al, l.giorni, ok ? "VALIDO" : "DA_VERIFICARE", bytes.length, gz.length, l.righe, JSON.stringify({ falliti: l.falliti, note: l.note })]));
  const PEZZO = 2_500_000;
  for (let i = 0, k = 0; i < gz.length; i += PEZZO, k++) q.push(sql.query(`insert into "GlsFileParte" ("fileId", n, dati) values ($1, $2, decode($3, 'base64'))`, [fid, k, gz.subarray(i, i + PEZZO).toString("base64")]));
  if (ok) {
    const vecchi = eCumulativo(l.tipo) ? await sql.query(`select id from "GlsFile" where tipo = $1 and stato = 'VALIDO'`, [l.tipo])
      : eDiUnGiorno(l.tipo) && l.dal ? await sql.query(`select id from "GlsFile" where tipo = $1 and stato = 'VALIDO' and dal = $2`, [l.tipo, l.dal]) : [];
    if (vecchi.length) q.push(sql.query(`update "GlsFile" set stato = 'SOSTITUITO' where id = any($1)`, [vecchi.map((v: any) => v.id)]));
    // per il log: le persone GLS che il sito conosce, per sapere chi guidava (si salva solo la chiave, mai il nome)
    const persone = l.tipo !== "LOG_GIORNALIERO" ? [] : personeGls({
      cedolini: await sql`select "meseBusta", codice, cf, nome, "dataAssunzione", "dataCessazione" from "BustaCedolino" where station = 'GLS' and gruppo = 'SIC'`,
      case_: await sql`select chiave, nome from "CasaLavoratore" where station = 'GLS'`,
      std: await sql`select matricola, cognome, nome, "dataInizio", "primaFine", "fineProroga", "dataRealeFine" from "StdContratto" where cliente = 'GLS'`,
    } as any);
    await l.scrivi(fila(q), fid, persone);
    caricati++;
  } else daVerificare++;
  q.push(sql.query(`insert into "AuditLog" (id, action, entity, "entityId", meta, "createdAt") values ($1, 'gls.file.caricato', 'GlsFile', $2, $3::jsonb, now())`, [id(), fid, JSON.stringify({ sessione: true, nome: nome.slice(0, 200), tipo: l.tipo, esito: ok ? "CARICATO" : "DA_VERIFICARE", righe: l.righe })]));
  await sql.transaction(q);
  console.log(`  scritto (${q.length} istruzioni)`);
}
console.log(applica ? `Fatto: caricati ${caricati}, da verificare ${daVerificare}, saltati ${saltati}.` : `Prova: ${file.length} file guardati, niente scritto. Aggiungi «applica» per caricare.`);
