// Carica su Neon i mandati GLS E3 («E3_AL_ggmmaa.txt») e, se c'è, il «GLS Log Giornaliero» (furgone di ogni PDA per giorno).
// Stesse regole della pagina Costi → Mandati GLS (src/lib/gls/mandati.ts, docs/gls/MANDATI_E3_formato.md): un file che non
// passa i controlli non entra; lo stesso file (stesso hash) non si ricarica; per ogni giorno vale il file con il periodo più
// lungo. Serve quando i file li manda il titolare alla sessione; di norma li carica lui dal sito.
// Uso: NEON_URL=… npx tsx scripts/carica-mandati-neon.mts <cartella dei txt> [--log <GLS_Log_Giornaliero.xlsx>] [applica]
//      (senza «applica» fa solo la prova). I file restano fuori dal repo.
import crypto from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { NUM_DIST, NUM_MAG, controlliMandato, decodificaMandato, giorniDaScrivere, leggiMandato, valoriControllo } from "../src/domain/gls/mandato.ts";
import { leggiLogMezzi } from "../src/domain/gls/rotte.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!);
const arg = process.argv.slice(2), applica = arg.includes("applica"), iLog = arg.indexOf("--log");
const cartella = arg.find((a, i) => a !== "applica" && a !== "--log" && (iLog < 0 || i !== iLog + 1));
const logFile = iLog >= 0 ? arg[iLog + 1] : null;
if (!cartella && !logFile) { console.error("uso: carica-mandati-neon.mts <cartella dei txt> [--log <file.xlsx>] [applica]"); process.exit(1); }
const id = () => "c" + crypto.randomBytes(12).toString("hex");
const ins = (tab: string, tipi: string, righe: unknown[]) => { const col = tipi.split(",").map((c) => c.trim().split(" ")[0]).join(","); return sql.query(`insert into "${tab}" (${col}) select ${col} from jsonb_to_recordset($1::jsonb) as x(${tipi})`, [JSON.stringify(righe)]); };
const INT = new Set(["cons_affid", "cons_fatte", "cons_non_fatte", "cons_shop", "cons_sds", "cons_col_aff", "cons_col_fatti", "cons_col_non", "cons_col_shop", "cons_col_sds", "cons_stop_tot", "cons_stop_shop", "cons_stop_sds", "rit_fatti", "rit_non_fatti", "rit_shop", "rit_sped_tot", "rit_sped_shop", "rit_col_tot", "rit_col_shop", "rit_stop_tot", "rit_stop_shop", "totale_servizi", "part_sped", "part_colli", "arr_sped", "arr_colli"]);
const tipi = (cols: readonly string[]) => cols.map((c) => `${c} ${INT.has(c) ? "int" : "numeric"}`).join(",");

if (cartella) {
  // dal periodo più vecchio al più recente: così la regola «vale il periodo più lungo» si vede nell'ordine giusto
  const file = readdirSync(cartella).filter((f) => /\.txt$/i.test(f)).map((f) => { const bytes = new Uint8Array(readFileSync(`${cartella}/${f}`)); const { testo, codifica } = decodificaMandato(bytes); return { f, bytes, testo, codifica }; });
  const letti = file.map((x) => { try { const o = leggiMandato(x.testo, x.f); return { ...x, o, c: controlliMandato(o) }; } catch (e: any) { return { ...x, o: null, c: { ok: false, errori: [`C0: ${e.message}`] } }; } })
    .sort((a, b) => (a.o?.periodo_al ?? "").localeCompare(b.o?.periodo_al ?? ""));
  for (const x of letti) {
    const sha256 = crypto.createHash("sha256").update(x.bytes).digest("hex");
    if (!x.o || !x.c.ok) { console.log(`${x.f}: NON ENTRA · ${x.c.errori.join(" | ")}`); continue; }
    const o = x.o, v = valoriControllo(o);
    if ((await sql`select 1 from "MandatoFile" where sha256 = ${sha256} and esito = 'OK' limit 1`).length) { console.log(`${x.f}: già caricato`); continue; }
    const giorni = [...new Set([...o.righe.map((r) => r.data), ...o.sanzioni.map((r) => r.data), ...o.magazzino.righe.map((r) => r.data)])].sort();
    const gia = new Map((await sql.query(`select x.data, max(f."periodoAl") as al from (select distinct data, "fileId" from "MandatoRiga" where data = any($1) union select distinct data, "fileId" from "MandatoSanzione" where data = any($1) union select distinct data, "fileId" from "MandatoMagazzino" where data = any($1)) x join "MandatoFile" f on f.id = x."fileId" group by x.data`, [giorni])).map((r: any) => [r.data as string, r.al as string]));
    const { nuovi, sostituiti, saltati } = giorniDaScrivere(giorni, o.periodo_al!, gia), scrivo = new Set([...nuovi, ...sostituiti]);
    console.log(`${x.f}: ${o.periodo_dal}…${o.periodo_al} · ${v.righe} righe, ${v.blocchi} blocchi, GG ${v.gg}, affidate ${v.cons_affid}, sanzioni ${v.n_sanzioni} (${v.tot_sanzioni} €), magazzino ${v.mag_giorni} giorni · giorni nuovi ${nuovi.length}, sostituiti ${sostituiti.length}, saltati ${saltati.length}`);
    if (!applica) continue;
    const fid = id(), mag = o.magazzino, gg = [...scrivo];
    const dettaglio = `Controlli C0–C8 passati. ${o.righe.length} righe giornaliere, ${o.blocchi.length} blocchi, ${o.sanzioni.length} sanzioni, ${mag.righe.length} giorni di magazzino. Giorni nuovi ${nuovi.length}, sostituiti ${sostituiti.length}, non toccati ${saltati.length}. Caricato dalla sessione.`;
    const q = [
      sql.query(`insert into "MandatoFile" (id, "nomeFile", sha256, stato, filiale, "periodoDal", "periodoAl", codifica, "caricatoDa", esito, dettaglio, magazzino) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'OK',$10,$11::jsonb)`,
        [fid, x.f, sha256, o.stato ?? "", o.filiale ?? "", o.periodo_dal, o.periodo_al, x.codifica, "sessione", dettaglio, JSON.stringify({ cooperativa_cod: mag.cooperativa_cod, cooperativa: mag.cooperativa, contratto: mag.contratto, n_giorni: mag.n_giorni, ...mag.riepilogo, totale: mag.totale })]),
      sql.query(`insert into "MandatoFileTesto" ("fileId", gzip) values ($1, decode($2, 'base64'))`, [fid, gzipSync(Buffer.from(x.bytes)).toString("base64")]),
      ins("MandatoSocieta", `"fileId" text,"societaCod" int,"societaNome" text,"perConsegne" numeric,"perRitiri" numeric,"totaleSanzioni" numeric,"totaleImponibile" numeric`, o.societa.map((s) => ({ fileId: fid, societaCod: s.cod, societaNome: s.nome, perConsegne: s.riepilogo.per_consegne ?? null, perRitiri: s.riepilogo.per_ritiri ?? null, totaleSanzioni: s.riepilogo.totale_sanzioni ?? null, totaleImponibile: s.riepilogo.totale_imponibile ?? null }))),
      ins("MandatoBlocco", `"fileId" text,"rigaFile" int,"societaCod" int,pda int,descrizione text,"nRighe" int,"perConsegne" numeric,"perRitiri" numeric,totale jsonb`, o.blocchi.map((b) => ({ fileId: fid, rigaFile: b.riga_file, societaCod: b.societa_cod, pda: b.pda, descrizione: b.descrizione, nRighe: b.n_righe, perConsegne: b.per_consegne, perRitiri: b.per_ritiri, totale: b.totale ?? {} }))),
      sql.query(`delete from "MandatoRiga" where data = any($1)`, [gg]), sql.query(`delete from "MandatoSanzione" where data = any($1)`, [gg]), sql.query(`delete from "MandatoMagazzino" where data = any($1)`, [gg]),
    ];
    const righe = o.righe.filter((r) => scrivo.has(r.data)).map((r) => ({ ...r, fileId: fid }));
    for (let i = 0; i < righe.length; i += 400) q.push(ins("MandatoRiga", `data text,societa_cod int,pda int,descrizione text,tipo_tariffa text,${tipi(NUM_DIST)},"fileId" text,riga_file int`, righe.slice(i, i + 400)));
    const sanz = o.sanzioni.filter((r) => scrivo.has(r.data)).map((s) => ({ id: id(), data: s.data, societaCod: s.societa_cod, causale: s.causale, quantita: s.quantita, unitario: s.unitario, totale: s.totale, note: s.note, fileId: fid, rigaFile: s.riga_file }));
    if (sanz.length) q.push(ins("MandatoSanzione", `id text,data text,"societaCod" int,causale text,quantita int,unitario numeric,totale numeric,note text,"fileId" text,"rigaFile" int`, sanz));
    const mg = mag.righe.filter((r) => scrivo.has(r.data)).map((r) => ({ ...r, fileId: fid }));
    if (mg.length) q.push(ins("MandatoMagazzino", `data text,${tipi(NUM_MAG)},"fileId" text,riga_file int`, mg));
    await sql.transaction(q);
    console.log(`  scritto: ${righe.length} righe, ${sanz.length} sanzioni, ${mg.length} giorni di magazzino`);
  }
}

if (logFile) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(logFile) as any);
  const ws = wb.worksheets.find((w) => w.name.trim().toUpperCase() === "LOG_GIORNALIERO");
  if (!ws) { console.error("nel file non c'è il foglio LOG_GIORNALIERO"); process.exit(1); }
  const m: any[][] = [];
  ws.eachRow({ includeEmpty: true }, (r, i) => { m[i - 1] = (r.values as any[]).slice(1).map((v) => (v && typeof v === "object" && !(v instanceof Date) ? ("result" in v ? v.result : "text" in v ? v.text : null) : v)); });
  const letto = leggiLogMezzi(Array.from(m, (r) => r ?? []));
  if (!letto) { console.error("nel foglio LOG_GIORNALIERO non trovo le colonne DATA, COD e TARGA"); process.exit(1); }
  const giorni = [...new Set(letto.righe.map((r) => r.giorno))].sort();
  console.log(`log dei mezzi: ${letto.righe.length} righe (giorno, PDA, targa), ${giorni.length} giorni dal ${giorni[0]} al ${giorni[giorni.length - 1]}, ${letto.scartate} righe senza una targa leggibile`);
  if (applica) {
    const q = [sql.query(`delete from "GlsMezzoGiorno" where giorno = any($1)`, [giorni])];
    for (let i = 0; i < letto.righe.length; i += 3000) q.push(sql.query(`insert into "GlsMezzoGiorno" (giorno, pda, targa) select giorno, pda, targa from jsonb_to_recordset($1::jsonb) as x(giorno text, pda int, targa text) on conflict do nothing`, [JSON.stringify(letto.righe.slice(i, i + 3000))]));
    await sql.transaction(q);
    console.log("  scritto il log dei mezzi");
  }
}
if (!applica) console.log("prova: niente scritto (aggiungi «applica»)");
