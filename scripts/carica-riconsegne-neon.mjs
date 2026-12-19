/**
 * Carica su Neon il piano delle riconsegne dei furgoni (tabella RiconsegnaPrevista, pagina Mezzi → Riconsegne).
 * Uso: NEON_URL=... node scripts/carica-riconsegne-neon.mjs <piano.json> [applica]
 *
 * Il file (fuori dal repo) è un elenco di righe: { giorno: "AAAA-MM-GG", station, noleggiatore, quantita, contratto?,
 * tipo? ("RESTITUZIONE" | "SPOSTAMENTO"), dove?, nota?, targhe? }. Il noleggiatore va scritto come nella scheda del mezzo
 * (Avis, ALD MT, NoloExpress…): lo script dice quali nomi il sito non conosce.
 * Una riga che c'è già (stesso giorno, station, noleggiatore, contratto, tipo e posto) si aggiorna e tiene il suo esito;
 * una riga del sito che nel file non c'è più si toglie solo se è ancora «da fare». Senza «applica» stampa e basta.
 */
import { neon } from "@neondatabase/serverless";
import { ProxyAgent, setGlobalDispatcher } from "undici";
import fs from "node:fs";
import crypto from "node:crypto";

if (process.env.HTTPS_PROXY) setGlobalDispatcher(new ProxyAgent(process.env.HTTPS_PROXY));
if (!process.env.NEON_URL) throw new Error("NEON_URL mancante");
const [file, modo] = process.argv.slice(2);
if (!file) throw new Error("Manca il file del piano");
const sql = neon(process.env.NEON_URL);
const piano = JSON.parse(fs.readFileSync(file, "utf8")).map((r, i) => ({ giorno: r.giorno, station: r.station, noleggiatore: r.noleggiatore, contratto: r.contratto ?? null, quantita: Number(r.quantita), tipo: r.tipo ?? "RESTITUZIONE", dove: r.dove ?? null, nota: r.nota ?? null, targhe: r.targhe ?? [], ordine: i }));
for (const r of piano) if (!/^\d{4}-\d{2}-\d{2}$/.test(r.giorno) || !r.station || !r.noleggiatore || !(r.quantita > 0) || !["RESTITUZIONE", "SPOSTAMENTO"].includes(r.tipo)) throw new Error("Riga non valida: " + JSON.stringify(r));
const chiave = (r) => [r.giorno, r.station, r.noleggiatore, r.contratto ?? "", r.tipo, r.dove ?? ""].join("|");
if (new Set(piano.map(chiave)).size !== piano.length) throw new Error("Due righe uguali nel file (stesso giorno, station, noleggiatore, contratto, tipo e posto)");

const noti = new Set((await sql.query(`select distinct lower("leasingCompany") n from "Vehicle" where "leasingCompany" is not null`)).map((x) => x.n));
const station = new Set((await sql.query(`select code from "Station"`)).map((x) => x.code));
for (const n of new Set(piano.map((r) => r.noleggiatore))) if (!noti.has(n.toLowerCase())) console.log(`ATTENZIONE: il sito non ha furgoni di «${n}» (nome diverso nella scheda del mezzo?)`);
for (const s of new Set(piano.map((r) => r.station))) if (!station.has(s)) console.log(`ATTENZIONE: station «${s}» sconosciuta`);

const prima = await sql.query(`select id, giorno, station, noleggiatore, contratto, tipo, dove, stato, quantita from "RiconsegnaPrevista"`);
const perChiave = new Map(prima.map((r) => [chiave(r), r]));
const nuove = piano.filter((r) => !perChiave.has(chiave(r))), cambiate = piano.filter((r) => perChiave.has(chiave(r)));
const nelFile = new Set(piano.map(chiave)), via = prima.filter((r) => !nelFile.has(chiave(r)) && r.stato === "DA_FARE"), tenute = prima.filter((r) => !nelFile.has(chiave(r)) && r.stato !== "DA_FARE");
const tot = (t) => piano.filter((r) => r.tipo === t).reduce((a, r) => a + r.quantita, 0);
console.log(`Piano: ${piano.length} righe, ${tot("RESTITUZIONE")} furgoni da restituire, ${tot("SPOSTAMENTO")} da spostare`);
for (const g of [...new Set(piano.map((r) => r.giorno))].sort()) console.log(`  ${g}: ${piano.filter((r) => r.giorno === g && r.tipo === "RESTITUZIONE").reduce((a, r) => a + r.quantita, 0)} restituzioni, ${piano.filter((r) => r.giorno === g && r.tipo === "SPOSTAMENTO").reduce((a, r) => a + r.quantita, 0)} spostamenti`);
for (const s of [...new Set(piano.map((r) => r.station))].sort()) console.log(`  ${s}: ${piano.filter((r) => r.station === s).reduce((a, r) => a + r.quantita, 0)}`);
console.log(`Nuove ${nuove.length}, da aggiornare ${cambiate.length}, da togliere (ancora da fare) ${via.length}, non più nel file ma con un esito (restano) ${tenute.length}`);
if (modo !== "applica") { console.log("Prova: niente è stato scritto. Aggiungi «applica» per salvare."); process.exit(0); }
const q = [];
for (const r of via) q.push(sql.query(`delete from "RiconsegnaPrevista" where id = $1`, [r.id]));
for (const r of cambiate) q.push(sql.query(`update "RiconsegnaPrevista" set quantita = $2, nota = $3, targhe = case when cardinality($4::text[]) > 0 then $4::text[] else targhe end, ordine = $5, "updatedAt" = now() where id = $1`, [perChiave.get(chiave(r)).id, r.quantita, r.nota, r.targhe, r.ordine]));
for (const r of nuove) q.push(sql.query(`insert into "RiconsegnaPrevista" (id, giorno, station, noleggiatore, contratto, quantita, tipo, dove, nota, targhe, ordine, "updatedAt") values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())`, ["rc" + crypto.randomUUID().replace(/-/g, "").slice(0, 22), r.giorno, r.station, r.noleggiatore, r.contratto, r.quantita, r.tipo, r.dove, r.nota, r.targhe, r.ordine]));
await sql.transaction(q);
await sql.query(`insert into "AuditLog" (id, action, entity, meta, "createdAt") values ($1, 'riconsegna.piano', 'RiconsegnaPrevista', $2::jsonb, now())`, ["au" + crypto.randomUUID().replace(/-/g, "").slice(0, 22), JSON.stringify({ daSessione: true, righe: piano.length, restituzioni: tot("RESTITUZIONE"), spostamenti: tot("SPOSTAMENTO"), nuove: nuove.length, aggiornate: cambiate.length, tolte: via.length })]);
console.log("Salvato.");
