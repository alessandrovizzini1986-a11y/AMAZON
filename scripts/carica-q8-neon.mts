/**
 * Carica un export Q8 (anche di un mese non finito) sul sito da una sessione, con le stesse funzioni della pagina
 * «Carburante Q8 del mese»: stessa station, stesse chiavi, PAN mascherato. Le righe del mese che non sono nel file si tolgono.
 *
 *   NEON_URL=… npx tsx scripts/carica-q8-neon.mts <file.xlsx> [applica]
 *
 * Senza «applica» stampa solo i conti. Il file resta fuori dal repo. L'avviso delle tessere strane lo manda il giro della notte.
 */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { workbookToGrids } from "../src/lib/presenze/excelGrid";
import { elaboraQ8 } from "../src/domain/telepass/q8";
import { transazioniDaEsito } from "../src/domain/carburante/q8Righe";
import { chiaveQ8Da, panMascherato } from "../src/lib/carburante/chiave";
import type { Carta } from "../src/domain/telepass/anagrafiche";

const [file, applica] = process.argv.slice(2);
if (!process.env.NEON_URL || !file) { console.error("Uso: NEON_URL=… npx tsx scripts/carica-q8-neon.mts <file.xlsx> [applica]"); process.exit(1); }
const sql = neon(process.env.NEON_URL), buf = fs.readFileSync(file), hash = createHash("sha256").update(buf).digest("hex");
const carte = (await sql`select pan, "numeroCarta", identificativo, targa, bloccata, "centroCosto", appalto, ds, ordine from "CartaCarburante" where not "nonPiuInFile" order by ordine`).map((c) => ({ ...c, dataBlocco: null })) as unknown as Carta[];
const e = elaboraQ8(await workbookToGrids(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer), carte);
const segreto = (await sql`select valore from "SegretoInterno" where chiave = 'q8.chiave'`)[0]?.valore as string;
const righe = transazioniDaEsito(e).map((t) => ({ ...t, id: randomUUID(), chiave: chiaveQ8Da(t.chiave, segreto), pan: panMascherato(t.pan) }));
const mese = `${e.anno}-${String(e.mese).padStart(2, "0")}`, giorni = righe.map((r) => r.giorno).sort();
const prima = Number((await sql`select count(*) n from "Q8Transazione" where mese = ${mese}`)[0].n);
console.log(`${mese}: ${e.righeExport} righe nel file, ${e.tenute} tenute, ${righe.length} rifornimenti dal ${giorni[0]} al ${giorni.at(-1)}; nel sito prima ${prima}`);
console.table(e.perStation); console.log("totale senza IVA", e.totale, "· scartate", JSON.stringify(e.scartate), "· carte non censite", e.nonCensite.length);
if (process.env.USCITA) fs.writeFileSync(process.env.USCITA, JSON.stringify(righe));
if (applica === "applica") {
  const nome = path.basename(file), caricamento = randomUUID(), run = randomUUID(), pezzi = Array.from({ length: Math.ceil(righe.length / 1000) }, (_, i) => JSON.stringify(righe.slice(i * 1000, i * 1000 + 1000)));
  const scartate = e.scartate.reduce((a, x) => a + x.n, 0);
  await sql.transaction([
    ...pezzi.map((p) => sql`insert into "Q8Transazione" (id, chiave, mese, giorno, ora, station, pan, identificativo, "targaQ8", prodotto, litri, importo, "importoNoIva", impianto, indirizzo, citta, km)
      select id, chiave, mese, giorno, ora, station, pan, identificativo, "targaQ8", prodotto, litri, importo, "importoNoIva", impianto, indirizzo, citta, km
      from json_to_recordset(${p}::json) as x(id text, chiave text, mese text, giorno text, ora text, station text, pan text, identificativo text, "targaQ8" text, prodotto text, litri float, importo float, "importoNoIva" float, impianto text, indirizzo text, citta text, km int) on conflict (chiave) do nothing`),
    sql`delete from "Q8Transazione" where mese = ${mese} and chiave <> all(${righe.map((r) => r.chiave)}::text[])`,
    sql`insert into "Q8Run" (id, anno, mese, "nomeFile", "hashSha256", "righeExport", tenute, scartate, "nonCensite", "perIdentificativo", totale, "totaliJson", "anomalieJson", "eseguitoDa") values (${run}, ${e.anno}, ${e.mese}, ${nome}, ${hash}, ${e.righeExport}, ${e.tenute}, ${scartate}, ${e.nonCensite.length}, ${e.perIdentificativo.length}, ${e.totale}, ${JSON.stringify(e.totali)}::jsonb, ${JSON.stringify(e.anomalie)}::jsonb, 'Sessione di lavoro')`,
    sql`insert into "AuditLog" (id, action, entity, meta) values (${randomUUID()}, 'q8.transazioni', 'Q8Transazione', ${JSON.stringify({ mese, nomeFile: nome, hash, caricamento, transazioni: righe.length, da: "sessione" })}::jsonb)`,
  ]);
  console.log("nel sito adesso", (await sql`select count(*) n, max(giorno) fino from "Q8Transazione" where mese = ${mese}`)[0]);
}
