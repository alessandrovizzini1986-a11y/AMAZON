/**
 * Mette nella pagina «Tariffa» di GLS i file e gli appunti preparati da una sessione (docs/gls/PROMPT_tariffa.md).
 * NEON_URL=… npx tsx scripts/carica-tariffa-neon.mts <cartella> [applica]
 * La cartella ha `indice.json` ({ file: [{ nome, categoria, nota }], note: [{ ordine, titolo, sintesi, testo, numeri }] }) e i file in
 * `file/`. Sta fuori dal repo: dentro ci sono prezzi e costi. Stesse regole della pagina: lo stesso file non si ricarica, lo stesso
 * nome è una versione nuova. Un appunto con lo stesso titolo prende il posto di quello di prima, tranne se l'ha corretto una persona.
 */
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { neon } from "@neondatabase/serverless";
import { PEZZO, eCategoria, erroreFile, erroreNota, numeriDa, numeriScritti, stessoNome } from "../src/domain/gls/tariffa";
import { letturaDaFile } from "../src/lib/gls/leggiOfferta";

const [cartella, modo] = process.argv.slice(2), url = process.env.NEON_URL, CHI = "Sessione di lavoro";
if (!cartella || !url) throw new Error("Uso: NEON_URL=… npx tsx scripts/carica-tariffa-neon.mts <cartella> [applica]");
const sql = neon(url), applica = modo === "applica";
const indice = JSON.parse(readFileSync(join(cartella, "indice.json"), "utf8")) as { file: { nome: string; categoria: string; nota: string }[]; note: { ordine: number; titolo: string; sintesi: string; testo: string; numeri: unknown; condivisa?: boolean }[] };

const vivi = (await sql.query(`select id, nome, sha256, lettura is not null as letta from "TariffaFile" where pronto and "sostituitoIl" is null and "toltoIl" is null`)) as { id: string; nome: string; sha256: string; letta: boolean }[];
// dal fondo: in pagina il più recente sta in alto, quindi il primo dell'indice si carica per ultimo
for (const f of [...indice.file].reverse()) {
  const b = readFileSync(join(cartella, "file", f.nome)), no = erroreFile(f.nome, b.length) ?? (eCategoria(f.categoria) ? null : "categoria sconosciuta");
  if (no) { console.log("NO ", f.nome, no); continue; }
  const sha = createHash("sha256").update(b).digest("hex");
  // l'offerta e la proposta: se ne leggono anche i numeri, che la pagina mostra (se non si leggono si caricano solo a mano, dalla pagina)
  const letta = await letturaDaFile(new Uint8Array(b));
  if (letta && "manca" in letta) { console.log("NO ", f.nome, "numeri che non si leggono:", letta.manca.join("; ")); continue; }
  const lettura = letta ? JSON.stringify(letta.lettura) : null, gia = vivi.find((v) => v.sha256 === sha);
  if (gia) {
    console.log("c'è già", f.nome, lettura && !gia.letta ? "(leggo i numeri)" : "");
    if (applica && lettura) await sql.query(`update "TariffaFile" set lettura=$2::jsonb where id=$1`, [gia.id, lettura]);
    continue;
  }
  const prima = vivi.filter((v) => stessoNome(v.nome, f.nome));
  console.log(prima.length ? "versione nuova" : "nuovo", f.nome, b.length);
  if (!applica) continue;
  const id = randomUUID(), z = gzipSync(b);
  await sql.query(`insert into "TariffaFile" (id, nome, sha256, categoria, nota, dimensione, pronto, "caricatoDa", lettura) values ($1,$2,$3,$4,$5,$6,false,$7,$8::jsonb)`, [id, f.nome, sha, f.categoria, f.nota, b.length, CHI, lettura]);
  for (let n = 0; n * PEZZO < z.length; n++) await sql.query(`insert into "TariffaFileParte" ("fileId", n, dati) values ($1,$2,decode($3,'base64'))`, [id, n, z.subarray(n * PEZZO, (n + 1) * PEZZO).toString("base64")]);
  await sql.transaction([sql.query(`update "TariffaFile" set "sostituitoIl"=now() where id = any($1)`, [prima.map((p) => p.id)]), sql.query(`update "TariffaFile" set pronto=true where id=$1`, [id])]);
}
const note = (await sql.query(`select id, titolo, testo, sintesi, numeri, "scrittaDa", condivisa from "TariffaNota" where "toltaIl" is null`)) as { id: string; titolo: string; testo: string; sintesi: string; numeri: unknown; scrittaDa: string; condivisa: boolean }[];
for (const x of indice.note) {
  const no = erroreNota(x.titolo, x.testo), v = note.find((q) => q.titolo === x.titolo);
  if (no) { console.log("NO ", x.titolo, no); continue; }
  if (v && v.testo === x.testo && v.sintesi === x.sintesi && numeriScritti(numeriDa(v.numeri)) === numeriScritti(numeriDa(x.numeri))) { console.log("uguale", x.titolo); continue; }
  if (v && v.scrittaDa !== CHI) { console.log("l'ha corretto una persona, non lo tocco:", x.titolo); continue; }
  console.log(v ? "aggiorno" : "nuovo", "appunto:", x.titolo);
  if (!applica) continue;
  const id = randomUUID();
  await sql.transaction([
    ...(v ? [sql.query(`update "TariffaNota" set "toltaIl"=now(), "primaDi"=$2 where id=$1`, [v.id, id])] : []),
    sql.query(`insert into "TariffaNota" (id, ordine, titolo, sintesi, testo, numeri, "scrittaDa", condivisa) values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)`, [id, x.ordine, x.titolo, x.sintesi, x.testo, JSON.stringify(x.numeri), CHI, v?.condivisa ?? x.condivisa ?? false]),
  ]);
}
if (applica) await sql.query(`insert into "AuditLog" (id, action, entity, meta) values ($1,'gls.tariffa.sessione','TariffaFile',$2::jsonb)`, [randomUUID(), JSON.stringify({ file: indice.file.length, appunti: indice.note.length })]);
console.log(applica ? "fatto" : "prova: niente è stato scritto");
