// L'app Android «FleetDSP Giro» nel database (tabella AppAndroid): la chiave della firma e il file da scaricare.
// Vedi android/giro/LEGGIMI.md. La chiave e la sua password non si stampano mai e non vanno nel repo.
//   NEON_URL=… node scripts/app-android-neon.mjs chiave <cartella>            scrive firma.p12 e firma.pass (se c'è)
//   NEON_URL=… node scripts/app-android-neon.mjs salva-chiave <p12> <pass>    la salva, solo se non c'è già
//   NEON_URL=… node scripts/app-android-neon.mjs carica <apk> <versione> <nome>
//   NEON_URL=… node scripts/app-android-neon.mjs stato
import { neon } from "@neondatabase/serverless";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const url = process.env.NEON_URL;
if (!url) { console.error("Manca NEON_URL."); process.exit(1); }
const sql = neon(url);
const [cosa, a, b, c] = process.argv.slice(2);
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

if (cosa === "stato") {
  const r = await sql`select id, versione, nome, octet_length(dati) as byte, sha256, "aggiornatoIl" from "AppAndroid" order by id`;
  for (const x of r) console.log(x.id, "| versione", x.versione, x.nome, "|", x.byte, "byte |", x.id === "chiave" ? "(impronta non mostrata)" : x.sha256.slice(0, 16), "|", new Date(x.aggiornatoIl).toISOString().slice(0, 16));
  if (!r.length) console.log("AppAndroid è vuota.");
} else if (cosa === "chiave" && a) {
  const r = await sql`select encode(dati, 'hex') as hex, segreto from "AppAndroid" where id = 'chiave'`;
  if (!r.length) { console.log("nessuna chiave nel database"); process.exit(2); }
  mkdirSync(a, { recursive: true });
  writeFileSync(join(a, "firma.p12"), Buffer.from(r[0].hex, "hex"), { mode: 0o600 });
  writeFileSync(join(a, "firma.pass"), r[0].segreto ?? "", { mode: 0o600 });
  console.log("chiave scritta in", a);
} else if (cosa === "salva-chiave" && a && b) {
  const buf = readFileSync(a);
  const r = await sql`insert into "AppAndroid" (id, versione, nome, dati, sha256, segreto, "aggiornatoIl")
    values ('chiave', 1, 'firma', decode(${buf.toString("hex")}, 'hex'), ${sha(buf)}, ${readFileSync(b, "utf8").trim()}, now())
    on conflict (id) do nothing returning id`;
  console.log(r.length ? "chiave salvata" : "una chiave c'è già: non la sostituisco (un'app firmata con un'altra chiave non si aggiorna)");
} else if (cosa === "carica" && a && b) {
  const buf = readFileSync(a);
  if (buf.subarray(0, 2).toString() !== "PK") { console.error("Non è un file .apk."); process.exit(1); }
  await sql`insert into "AppAndroid" (id, versione, nome, dati, sha256, "aggiornatoIl")
    values ('apk', ${Number(b)}, ${c ?? String(b)}, decode(${buf.toString("hex")}, 'hex'), ${sha(buf)}, now())
    on conflict (id) do update set versione = excluded.versione, nome = excluded.nome, dati = excluded.dati, sha256 = excluded.sha256, "aggiornatoIl" = now()`;
  console.log("app caricata: versione", b, "|", buf.length, "byte | sha256", sha(buf).slice(0, 16));
} else {
  console.error("Uso: chiave <cartella> | salva-chiave <p12> <pass> | carica <apk> <versione> <nome> | stato");
  process.exit(1);
}
