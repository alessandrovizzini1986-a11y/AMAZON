// Rilegge gli originali di GLS già in archivio (`GlsFile`, `GlsFileParte`) e riscrive le loro righe con il lettore di oggi.
// Serve quando il sito comincia a tenere un dato che prima non teneva (titolare 24/12/2026: «quei file li deve conservare il
// sito, alla bisogna si rileggono»): nessuno deve ricaricare niente. Gli originali non si toccano.
// Prima di scrivere controlla che le colonne che c'erano già diano gli stessi numeri: se cambiano si ferma e lo dice.
// Uso: NEON_URL=… npx tsx scripts/rileggi-file-gls-neon.mts CONSEGNE|RITIRI_ORARIO|RITIRI_PANNELLO [dal AAAA-MM-GG] [applica]
// I mandati si rileggono da `MandatoFileTesto` con scripts/carica-mandati-neon.mts.
import crypto from "node:crypto";
import { gunzipSync } from "node:zlib";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { leggiFileGls } from "../src/lib/gls/leggiFile.ts";
import { filaGls } from "./gls-fila.mts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!);
const TABELLA: Record<string, { t: string; chiave: string }> = { CONSEGNE: { t: "GlsConsegneGiorno", chiave: "pda" }, RITIRI_ORARIO: { t: "GlsRitiriZona", chiave: "zona" }, RITIRI_PANNELLO: { t: "GlsPannelloGiorno", chiave: "n" } };
const [tipo, ...resto] = process.argv.slice(2), applica = resto.includes("applica"), dal = resto.find((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)) ?? "0000";
const tab = TABELLA[tipo];
if (!tab) { console.error("uso: rileggi-file-gls-neon.mts CONSEGNE|RITIRI_ORARIO|RITIRI_PANNELLO [dal] [applica]"); process.exit(1); }
const ordina = (o: any): any => (Array.isArray(o) ? o.map(ordina) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, ordina(o[k])])) : o ?? null);

const file = await sql.query(`select id, dal, dimensione, sha256 from "GlsFile" where tipo = $1 and stato = 'VALIDO' and dal >= $2 order by dal`, [tipo, dal]);
let righe = 0, scritti = 0; const diversi: string[] = [];
const uno = async (f: any) => {
  const parti = await sql.query(`select encode(dati, 'base64') as b from "GlsFileParte" where "fileId" = $1 order by n`, [f.id]);
  const bytes = new Uint8Array(gunzipSync(Buffer.concat(parti.map((p: any) => Buffer.from(p.b, "base64")))));
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== f.sha256) { diversi.push(`${f.dal}: l'originale non è integro`); return; }
  const l = await leggiFileGls(bytes);
  if (typeof l === "string" || l.tipo !== tipo) { diversi.push(`${f.dal}: riconosciuto come ${typeof l === "string" ? l : l.tipo}`); return; }
  const nuove: any[] = [], q: any[] = [];
  await l.scrivi(new Proxy({}, { get: () => ({ deleteMany: async () => {}, createMany: async ({ data }: any) => { nuove.push(...data); } }) }) as any, f.id, []);
  const vecchie = await sql.query(`select * from "${tab.t}" where "fileId" = $1`, [f.id]), per = new Map(vecchie.map((r: any) => [String(r[tab.chiave]), r]));
  // le colonne che c'erano: quelle con un valore nella riga di prima
  const cambia = vecchie.length !== nuove.length || nuove.some((n) => { const v: any = per.get(String(n[tab.chiave])); return !v || Object.keys(v).some((k) => v[k] !== null && JSON.stringify(ordina(v[k])) !== JSON.stringify(ordina(n[k]))); });
  if (cambia) { diversi.push(`${f.dal}: ${vecchie.length} righe prima, ${nuove.length} adesso, o numeri diversi`); return; }
  righe += nuove.length;
  if (!applica) return;
  await l.scrivi(filaGls(sql, q), f.id, []);
  await sql.transaction(q); scritti++;
};
for (let i = 0; i < file.length; i += 6) await Promise.all(file.slice(i, i + 6).map(uno));
console.log(`${tipo}: ${file.length} file, ${righe} righe con gli stessi numeri di prima${applica ? `, ${scritti} file riscritti` : " (prova: niente è stato scritto)"}.`);
if (diversi.length) { console.log(`${diversi.length} file NON toccati:`); for (const d of diversi) console.log("  " + d); }
if (applica) await sql.query(`insert into "AuditLog" (id, action, entity, meta, "createdAt") values ($1, 'gls.file.riletti', 'GlsFile', $2::jsonb, now())`, ["c" + crypto.randomBytes(12).toString("hex"), JSON.stringify({ sessione: true, tipo, file: scritti, nonToccati: diversi.length })]);
