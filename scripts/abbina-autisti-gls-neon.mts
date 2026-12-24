// Chi guidava, per il log giornaliero di GLS già in archivio (richiesta n. 13 del sito): rilegge l'originale più recente,
// confronta i nomi con le persone GLS che il sito conosce e scrive in GlsLogGiro solo la chiave della persona (SIC:/STD:) o
// «autista non riconosciuto». Il nome del file non si salva e non si stampa. Stesse regole del caricamento
// (src/domain/gls/autisti.ts); i log caricati dopo si abbinano da soli.
// Uso: NEON_URL=… npx tsx scripts/abbina-autisti-gls-neon.mts [applica]   (senza «applica»: solo prova, stampa i conteggi)
import { gunzipSync } from "node:zlib";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { matriceFoglio } from "../src/lib/fatture/xlsxStream.ts";
import { abbinaAutista, autistaDaSalvare, autistiDelLog, personeGls } from "../src/domain/gls/autisti.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!), applica = process.argv[2] === "applica";

const [file] = await sql`select id, "caricatoIl" from "GlsFile" where tipo = 'LOG_GIORNALIERO' and stato = 'VALIDO' order by "caricatoIl" desc limit 1`;
if (!file) { console.log("Nessun log giornaliero in archivio."); process.exit(0); }
// una parte per volta: tutte insieme possono superare il limite di una risposta
const parti = await sql`select n from "GlsFileParte" where "fileId" = ${file.id} order by n`, pezzi: Buffer[] = [];
for (const p of parti) pezzi.push(Buffer.from((await sql`select encode(dati, 'base64') as d from "GlsFileParte" where "fileId" = ${file.id} and n = ${p.n}`)[0].d, "base64"));
const autisti = autistiDelLog(await matriceFoglio(new Uint8Array(gunzipSync(Buffer.concat(pezzi))), "LOG_GIORNALIERO"));

const [cedolini, case_, std] = await Promise.all([
  sql`select "meseBusta", codice, cf, nome, "dataAssunzione", "dataCessazione" from "BustaCedolino" where station = 'GLS' and gruppo = 'SIC'`,
  sql`select chiave, nome from "CasaLavoratore" where station = 'GLS'`,
  sql`select matricola, cognome, nome, "dataInizio", "primaFine", "fineProroga", "dataRealeFine" from "StdContratto" where cliente = 'GLS'`,
]);
const persone = personeGls({ cedolini, case_, std } as any), abbina = abbinaAutista(persone);

const pos = new Map<string, number>();
const righe = autisti.map((r) => { const n = pos.get(r.data) ?? 0; pos.set(r.data, n + 1); return { data: r.data, n, pda: r.pda, targa: r.targa, ...autistaDaSalvare(r, abbina) }; });
const note = righe.filter((r) => r.persona), ignote = righe.filter((r) => r.autistaIgnoto), nomiIgnoti = new Set(autisti.filter((_, i) => righe[i].autistaIgnoto).map((r) => r.nome.toUpperCase()));
console.log(`Log caricato il ${new Date(file.caricatoIl).toISOString().slice(0, 10)}: ${righe.length} uscite, ${righe[0]?.data} → ${righe.at(-1)?.data}. Persone GLS conosciute: ${persone.length}.`);
console.log(`Riconosciute ${note.length} uscite (${new Set(note.map((r) => r.persona)).size} persone: ${note.filter((r) => r.persona!.startsWith("SIC:")).length} dipendenti, ${note.filter((r) => r.persona!.startsWith("STD:")).length} somministrati); non riconosciute ${ignote.length} (${nomiIgnoti.size} nomi diversi); senza nome ${righe.length - note.length - ignote.length}.`);

let scritte = 0;
if (applica) for (let i = 0; i < righe.length; i += 2000) {
  // si scrive solo sulla stessa riga dello stesso file: se nel frattempo è arrivato un log nuovo, è già abbinato
  const r = await sql`update "GlsLogGiro" g set persona = x.persona, "autistaIgnoto" = x."autistaIgnoto"
    from jsonb_to_recordset(${JSON.stringify(righe.slice(i, i + 2000))}::jsonb) as x(data text, n int, pda int, persona text, "autistaIgnoto" boolean)
    where g.data = x.data and g.n = x.n and g.pda = x.pda and g."fileId" = ${file.id} returning 1 as ok`;
  scritte += r.length;
}
console.log(applica ? `Fatto: aggiornate ${scritte} righe su ${righe.length}.` : "Prova: niente scritto. Aggiungi «applica» per scrivere.");
