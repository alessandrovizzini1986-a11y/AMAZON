/**
 * Fuel card e Telepass dalla sessione, con le stesse regole della pagina «Fuel card e Telepass»
 * (importaCarte e importaDispositivi in src/app/(app)/carburante-telepass/actions.ts):
 * chi manca dal file resta, segnato «non più nel file»; un file senza PIN non cancella quelli salvati.
 *
 *   NEON_URL=… npx tsx scripts/aggiorna-carte-telepass-neon.mts <TBusiness_carica_veicoli.xlsx | Censimento_fuel_card.xlsx> … [applica]
 *
 * Senza «applica» stampa solo cosa cambierebbe. Dei PIN si stampa quanti, mai quali; di una carta solo le ultime sei cifre.
 */
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { confrontaImport, leggiCensimento, leggiMappaTelepass } from "../src/domain/telepass/anagrafiche";
import { leggiFile } from "../src/lib/telepass/riconosci";

if (!process.env.NEON_URL) throw new Error("NEON_URL mancante");
const sql = neon(process.env.NEON_URL);
const APPLICA = process.argv.includes("applica");
const file = process.argv.slice(2).filter((a) => a !== "applica");
const DA = "Sessione";
const id = () => "c" + crypto.randomBytes(12).toString("hex").slice(0, 24);
const nome = (p: string) => p.split("/").at(-1)!.replace(/^[0-9a-f]{8}-/, "");
const coda = (pan: string) => "…" + pan.slice(-6);

type Riga = Record<string, unknown>;
const CAMPI = {
  TelepassDispositivo: { chiave: "codice", campi: ["station", "targa", "progetto", "check"] },
  CartaCarburante: { chiave: "pan", campi: ["numeroCarta", "identificativo", "targa", "bloccata", "dataBlocco", "centroCosto", "appalto", "ds"] },
} as const;

for (const p of file) {
  const f = await leggiFile(new File([readFileSync(p)], nome(p)));
  if (f.tipo !== "MAPPA" && f.tipo !== "CENSIMENTO") throw new Error(`${nome(p)}: non è né la mappa Telepass né il censimento delle fuel card`);
  const carte = f.tipo === "CENSIMENTO";
  const tabella = carte ? "CartaCarburante" : "TelepassDispositivo";
  const { chiave, campi } = CAMPI[tabella];
  const righe = (carte ? leggiCensimento(f.sheets) : leggiMappaTelepass(f.sheets)) as unknown as Riga[];
  if (!righe.length) throw new Error(`${f.nome}: nessuna riga letta`);
  const attuali = (await sql.query(carte
    ? `SELECT pan, "numeroCarta", identificativo, targa, bloccata, "dataBlocco"::date::text "dataBlocco", "centroCosto", appalto, ds, pin, ordine, "nonPiuInFile" FROM "CartaCarburante"`
    : `SELECT codice, station, targa, progetto, "check", "nonPiuInFile" FROM "TelepassDispositivo"`)) as Riga[];
  const e = confrontaImport(attuali, righe, chiave, [...campi]);
  const per = new Map(righe.map((r) => [String(r[chiave]), r])), prima = new Map(attuali.map((r) => [String(r[chiave]), r]));
  // PIN: solo quelli che il file riporta e che il sito non ha uguali
  const pin = carte ? righe.filter((r) => r.pin && prima.get(String(r.pan))?.pin !== r.pin) : [];
  console.log(`${f.nome}: ${righe.length} righe · nuovi ${e.nuovi} · cambiati ${e.aggiornati} · uguali ${e.invariati} · non più nel file ${e.spariti}${carte ? ` · PIN nel file ${righe.filter((r) => r.pin).length}, da scrivere ${pin.length}` : ""}`);
  for (const d of e.dettaglio) if (d.esito !== "invariato") {
    const r = per.get(d.chiave) ?? prima.get(d.chiave)!;
    console.log(`  ${d.esito} ${carte ? `${coda(d.chiave)} ${r.identificativo ?? ""}` : d.chiave} ${(carte ? r.ds : r.station) ?? ""} ${d.cambi.join("; ")}`);
  }
  if (!APPLICA) continue;

  const q: ReturnType<typeof sql.query>[] = [];
  const col = [...campi, ...(carte ? ["ordine"] : [])];
  const cast = (c: string, i: number) => `$${i + 2}${c === "dataBlocco" ? "::timestamp" : ""}`;
  for (const d of e.dettaglio) {
    const r = per.get(d.chiave);
    if (d.esito === "sparito") { q.push(sql.query(`UPDATE "${tabella}" SET "nonPiuInFile" = true, "aggiornatoIl" = now() WHERE ${chiave} = $1`, [d.chiave])); continue; }
    if (!r) continue;
    const v = col.map((c) => r[c] ?? null);
    if (d.esito === "nuovo") q.push(sql.query(`INSERT INTO "${tabella}" (${chiave}, ${col.map((c) => `"${c}"`).join(", ")}, "aggiornatoIl", "aggiornatoDa") VALUES ($1, ${col.map(cast).join(", ")}, now(), $${col.length + 2})`, [d.chiave, ...v, DA]));
    else if (d.esito === "aggiornato") q.push(sql.query(`UPDATE "${tabella}" SET ${col.map((c, i) => `"${c}" = ${cast(c, i)}`).join(", ")}, "nonPiuInFile" = false, "aggiornatoIl" = now(), "aggiornatoDa" = $${col.length + 2} WHERE ${chiave} = $1`, [d.chiave, ...v, DA]));
    // l'ordine nel file serve all'abbinamento per Identificativo: si aggiorna anche sulle carte uguali
    else if (carte && prima.get(d.chiave)!.ordine !== r.ordine) q.push(sql.query(`UPDATE "CartaCarburante" SET ordine = $2 WHERE pan = $1`, [d.chiave, r.ordine]));
  }
  for (const r of pin) q.push(sql.query(`UPDATE "CartaCarburante" SET pin = $2 WHERE pan = $1`, [r.pan, r.pin]));
  q.push(sql.query(`INSERT INTO "AnagraficaImport" (id, tipo, "nomeFile", "hashSha256", righe, nuovi, aggiornati, invariati, spariti, "eseguitoDa") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [id(), carte ? "FUELCARD" : "TELEPASS", f.nome, f.hash, righe.length, e.nuovi, e.aggiornati, e.invariati, e.spariti, DA]));
  q.push(sql.query(`INSERT INTO "AuditLog" (id, action, entity, meta) VALUES ($1, 'telepass.import', $2, $3::jsonb)`,
    [id(), tabella, JSON.stringify({ file: f.nome, daSessione: true, righe: righe.length, nuovi: e.nuovi, aggiornati: e.aggiornati, spariti: e.spariti, ...(carte ? { pinNelFile: righe.filter((r) => r.pin).length, pinScritti: pin.length } : {}) })]));
  await sql.transaction(q);
  console.log(`  scritto: ${q.length} istruzioni in una transazione`);
}
if (!APPLICA) console.log("prova: non ho scritto niente (aggiungi «applica»)");
