// Dai JSON dei cedolini SIC di una busta (scripts/leggi_lul.py, Amazon e GLS) riempie le tabelle che le pagine usano:
// PersonaleBustaMese, PersonaleBustaVoce, PersonaleOrePersona, PersonaleRateiPersona, PersonaleAddebito (mese della busta) e
// PersonaleMese, PersonaleAssenzaPersona, BustaLavoroPersona (mese di lavoro, quello prima). Regole in src/domain/personale/derivaSic.ts.
// Sostituisce solo le righe SIC di quel mese per le station della cartella. Nella cartella ci sono tutti, anche chi in archivio non va.
// Uso: NEON_URL=… npx tsx scripts/aggiorna-sic-da-cedolini-neon.mts <cartella dei JSON> <AAAA-MM della busta> [applica]
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { derivaSic, type CedolinoSic } from "../src/domain/personale/derivaSic.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!);
const [dir, busta, ap] = process.argv.slice(2), applica = ap === "applica";
if (!dir || !/^\d{4}-\d{2}$/.test(busta ?? "")) { console.error("uso: aggiorna-sic-da-cedolini-neon.mts <cartella dei JSON> <AAAA-MM della busta> [applica]"); process.exit(1); }
const [a, m] = busta.split("-").map(Number), lavoro = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
const ced: CedolinoSic[] = []; const stations: string[] = [];
for (const f of fs.readdirSync(dir).filter((x) => x.startsWith(`${busta}_SIC_`) && x.endsWith(".json")).sort()) {
  const st = f.replace(".json", "").split("_")[2]; stations.push(st); const visti = new Set<string>();
  for (const c of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))) {
    if (visti.has(c.codice)) continue; visti.add(c.codice);
    if (c.calendario?.mese && c.calendario.mese !== lavoro) { console.error(`${st} ${c.codice}: il calendario è di ${c.calendario.mese}, mi aspettavo ${lavoro}`); process.exit(1); }
    ced.push({ station: st, codice: c.codice, cf: c.cf ?? "", nome: c.nome ?? "", qualifica: c.qualifica ?? "", meseLavoro: c.calendario?.mese ?? null, totCompetenze: c.totali?.totCompetenze ?? (c.vuoto ? 0 : null),
      voci: c.voci.map((v: any) => ({ ...v, esclusa: v.totale ? "totale" : v.azienda ? "azienda" : v.compensata ? "compensata" : undefined })), ratei: c.ratei ?? {}, calendario: c.calendario ?? null });
  }
}
if (!ced.length) { console.error(`nessun cedolino SIC di ${busta} nella cartella`); process.exit(1); }
const o = derivaSic(ced, busta, lavoro);
const T: [string, string, string, Record<string, unknown>[], string][] = [
  ["PersonaleMese", "mese", lavoro, o.mese, `mese text,station text,gruppo text,teste int,calendario bool,rotte int,"rotteTd" int,"rotteStimate" bool,"ggLavorati" int,"ggMalattia" int,"ggInfortunio" int,"ggAltre" int,"ggFerie" int,"ggRol" int,"ggExfest" int,"persMalattia" int,"persInfortunio" int,"persAssenti" int`],
  ["PersonaleBustaMese", "mese", busta, o.bustaMese, `mese text,station text,gruppo text,teste int,lordo float8,tfr float8,"impInps" float8,"senzaTotali" int`],
  ["PersonaleBustaVoce", "mese", busta, o.voce, `mese text,station text,gruppo text,categoria text,voce text,importo float8,ore float8,persone int`],
  ["PersonaleOrePersona", "mese", busta, o.ore, `mese text,station text,gruppo text,codice text,nome text,qualifica text,"meseLavoro" text,"oreLav" float8,"ggLav" int,"oreStr" float8,"oreMagg" float8`],
  ["PersonaleRateiPersona", "mese", busta, o.ratei, `mese text,station text,gruppo text,codice text,nome text,qualifica text,"ferieUnita" text,"ferieSaldo" float8,"ferieMatur" float8,"ferieGoduto" float8,"ferieResAP" float8,"rolSaldo" float8,"rolMatur" float8,"rolGoduto" float8,"exfestSaldo" float8,"exfestMatur" float8,"exfestGoduto" float8`],
  ["PersonaleAddebito", "mese", busta, o.addebiti.map((x) => ({ id: "c" + crypto.randomBytes(12).toString("hex"), ...x })), `id text,mese text,station text,gruppo text,codice text,nome text,tipo text,voce text,importo float8`],
  ["PersonaleAssenzaPersona", "mese", lavoro, o.assenze, `mese text,station text,gruppo text,codice text,nome text,"ggLavorati" int,"ggMalattia" int,"ggInfortunio" int,"ggAltre" int,"ggNonRetribuite" int,"ggIngiustificate" int,"ggMalattiaFiglio" int,"eventiMalattia" int`],
  ["BustaLavoroPersona", "meseLavoro", lavoro, o.lavoro, `"meseLavoro" text,station text,gruppo text,cf text,codice text,nome text,"meseBusta" text,"oreOrdinarie" float8,"oreStraord" float8,"oreSuppl" float8,"oreFerie" float8,"ggFerie" int,"oreRol" float8,"oreExf" float8,"oreMalattia" float8,"oreInfortunio" float8`],
];
const prima = await sql`select station, teste, lordo from "PersonaleBustaMese" where gruppo='SIC' and mese = (select max(mese) from "PersonaleBustaMese" where gruppo='SIC' and mese < ${busta})`;
console.log(`busta ${busta}, lavoro ${lavoro}: ${ced.length} cedolini`);
for (const b of o.bustaMese) { const x = o.mese.find((y) => y.station === b.station)!, p = prima.find((y) => y.station === b.station); console.log(`  ${b.station}: cedolini ${b.teste} (prima ${p?.teste}), lordo ${Math.round(Number(b.lordo))} (prima ${Math.round(p?.lordo ?? 0)}), rotte ${x.rotte}, lavorati ${x.ggLavorati} gg, malattia ${x.ggMalattia}, infortunio ${x.ggInfortunio}, ferie ${x.ggFerie}, senza totali ${b.senzaTotali}`); }
console.log("righe:", T.map(([n, , , r]) => `${n} ${r.length}`).join(" · "));
if (!applica) { console.log("prova: niente scritto (aggiungi «applica»)"); process.exit(0); }
const q = [];
for (const [nome, campo, mese, righe, tipi] of T) {
  const col = tipi.split(",").map((c) => c.trim().split(" ")[0]).join(",");
  q.push(sql.query(`delete from "${nome}" where "${campo}" = $1 and gruppo = 'SIC' and station = any($2)`, [mese, stations]));
  for (let i = 0; i < righe.length; i += 200) q.push(sql.query(`insert into "${nome}" (${col}) select ${col} from jsonb_to_recordset($1::jsonb) as x(${tipi})`, [JSON.stringify(righe.slice(i, i + 200))]));
}
await sql.transaction(q); // tutto o niente
console.log("scritte", T.map(([n, , , r]) => `${n} ${r.length}`).join(" · "));
