/**
 * Carica sul sito i fogli dei giri delle station Amazon (foglio GDB di «Giornale di bordo» e «Attività day by day»),
 * con lo stesso lettore della pagina «Tessere da controllare»: giorno, furgone, km, tessera e Telepass. Mai nomi né PIN.
 *
 *   NEON_URL=… npx tsx scripts/carica-giornali-neon.mts <file.xlsx> [altri file…] [applica]
 *
 * Senza «applica» stampa solo i conti. La station la dicono le tessere del file. I giorni che il file copre si
 * sostituiscono per intero. I file restano fuori dal repo.
 */
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { leggiFoglio, fogliDelFile } from "../src/lib/fatture/xlsxStream";
import { FOGLIO_GIRI, GIRI_DAL, correggiGiri, lettoreGiri, stationDelFoglio } from "../src/domain/carburante/giornale";

const arg = process.argv.slice(2), applica = arg.at(-1) === "applica", files = applica ? arg.slice(0, -1) : arg;
if (!process.env.NEON_URL || !files.length) { console.error("Uso: NEON_URL=… npx tsx scripts/carica-giornali-neon.mts <file.xlsx> … [applica]"); process.exit(1); }
const sql = neon(process.env.NEON_URL);
const carte = (await sql`select pan, ds from "CartaCarburante"`) as { pan: string; ds: string | null }[];
const mezzi = (await sql`select distinct targa from "Vehicle"`) as { targa: string }[];
for (const file of files) {
  const buf = fs.readFileSync(file), dati = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  if (!(await fogliDelFile(dati)).includes(FOGLIO_GIRI)) { console.log(`${file}: non ha il foglio ${FOGLIO_GIRI}, saltato`); continue; }
  const l = lettoreGiri(GIRI_DAL);
  await leggiFoglio(dati, FOGLIO_GIRI, { interiLunghi: true, onCelle: (c) => l.riga(c) });
  const e = l.fine();
  if (!e || !e.giri.length) { console.log(`${file}: nessun giro dal ${GIRI_DAL}`); continue; }
  const giuste = correggiGiri(e.giri, { pan: carte.map((c) => c.pan), targhe: mezzi.map((m) => m.targa) });
  e.giri = giuste.giri;
  const s = stationDelFoglio(e.giri.map((g) => g.pan).filter(Boolean), carte);
  console.log(`${s.station ?? "station non riconosciuta"}: ${e.giri.length} giri dal ${e.da} al ${e.a} · senza tessera ${e.senzaPan} · tessere rovinate ${e.panRovinati} · senza km ${e.senzaKm} · righe senza targa ${e.senzaTarga} · con Telepass ${e.giri.filter((g) => g.telepass).length} · con ID autista ${e.giri.filter((g) => g.autista).length} · corrette ${giuste.pan} tessere e ${giuste.targhe} targhe · tessere conosciute ${s.sue} su ${s.conosciute}`);
  if (!applica || !s.station) continue;
  const n = new Map<string, number>(), righe = e.giri.map((g) => { const k = (n.get(g.giorno) ?? 0) + 1; n.set(g.giorno, k); return { ...g, station: s.station, n: k }; });
  const pezzi = Array.from({ length: Math.ceil(righe.length / 1000) }, (_, i) => JSON.stringify(righe.slice(i * 1000, i * 1000 + 1000)));
  await sql.transaction([
    sql`delete from "GiornaleGiro" where station = ${s.station} and giorno >= ${e.da} and giorno <= ${e.a}`,
    ...pezzi.map((p) => sql`insert into "GiornaleGiro" (station, giorno, n, targa, "kmDa", "kmA", pan, telepass, autista)
      select station, giorno, n, targa, "kmDa", "kmA", pan, telepass, autista from json_to_recordset(${p}::json) as x(station text, giorno text, n int, targa text, "kmDa" int, "kmA" int, pan text, telepass text, autista text)`),
    sql`insert into "AuditLog" (id, action, entity, meta) values (${randomUUID()}, 'giornale.giri', 'GiornaleGiro', ${JSON.stringify({ station: s.station, giri: righe.length, da: e.da, a: e.a, senzaTessera: e.senzaPan, daDove: "sessione" })}::jsonb)`,
  ]);
  console.log("  salvati:", (await sql`select count(*) n, max(giorno) fino from "GiornaleGiro" where station = ${s.station}`)[0]);
}
