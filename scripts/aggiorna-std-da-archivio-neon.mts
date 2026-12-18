// Dai cedolini STD di un mese già in archivio (BustaCedolino) riempie le tabelle che le pagine usano:
// PersonaleMese, PersonaleBustaMese, PersonaleBustaVoce, PersonaleOrePersona, PersonaleRateiPersona, PersonaleAddebito
// e PersonaleAssenzaPersona. Regole in src/domain/personale/derivaStd.ts. Sostituisce le righe STD di quel mese (le 7 station
// Amazon; GLS non si tocca). Prima carica l'archivio con scripts/carica-cedolini-neon.mjs.
// Uso: NEON_URL=… npx tsx scripts/aggiorna-std-da-archivio-neon.mts <AAAA-MM> [applica]   (senza "applica" fa solo la prova)
import crypto from "node:crypto";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { assenzeDaSalvare, derivaStd, type CedolinoStd } from "../src/domain/personale/derivaStd.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!);
const mese = process.argv[2], applica = process.argv[3] === "applica";
if (!/^\d{4}-\d{2}$/.test(mese ?? "")) { console.error("uso: aggiorna-std-da-archivio-neon.mts <AAAA-MM> [applica]"); process.exit(1); }
const ced = (await sql`select station, codice, nome, qualifica, "meseLavoro", "oreLav", "totCompetenze", voci, ratei, calendario from "BustaCedolino" where gruppo = 'STD' and "meseBusta" = ${mese} and station <> 'GLS'`) as CedolinoStd[];
if (!ced.length) { console.error(`nessun cedolino STD di ${mese} in archivio: prima carica-cedolini-neon.mjs`); process.exit(1); }
const o = derivaStd(ced, mese);
const prima = new Set((await sql`select distinct station, codice from "PersonaleAssenzaPersona" where gruppo = 'STD' and mese >= ${mese.slice(0, 4) + "-01"} and mese < ${mese}`).map((x) => `${x.station}|${x.codice}`));
const T: [string, Record<string, unknown>[], string][] = [
  ["PersonaleMese", o.mese, `mese text,station text,gruppo text,teste int,calendario bool,rotte int,"rotteTd" int,"rotteStimate" bool,"ggLavorati" int,"ggMalattia" int,"ggInfortunio" int,"ggAltre" int,"ggFerie" int,"ggRol" int,"ggExfest" int,"persMalattia" int,"persInfortunio" int,"persAssenti" int`],
  ["PersonaleBustaMese", o.bustaMese, `mese text,station text,gruppo text,teste int,lordo float8,tfr float8,"impInps" float8,"senzaTotali" int`],
  ["PersonaleBustaVoce", o.voce, `mese text,station text,gruppo text,categoria text,voce text,importo float8,ore float8,persone int`],
  ["PersonaleOrePersona", o.ore, `mese text,station text,gruppo text,codice text,nome text,qualifica text,"meseLavoro" text,"oreLav" float8,"ggLav" int,"oreStr" float8,"oreMagg" float8`],
  ["PersonaleRateiPersona", o.ratei, `mese text,station text,gruppo text,codice text,nome text,qualifica text,"ferieUnita" text,"ferieSaldo" float8,"ferieMatur" float8,"ferieGoduto" float8,"ferieResAP" float8,"rolSaldo" float8,"rolMatur" float8,"rolGoduto" float8,"exfestSaldo" float8,"exfestMatur" float8,"exfestGoduto" float8`],
  ["PersonaleAddebito", o.addebiti.map((a) => ({ id: "c" + crypto.randomBytes(12).toString("hex"), ...a })), `id text,mese text,station text,gruppo text,codice text,nome text,tipo text,voce text,importo float8`],
  ["PersonaleAssenzaPersona", assenzeDaSalvare(o.assenze, prima), `mese text,station text,gruppo text,codice text,nome text,"ggLavorati" int,"ggMalattia" int,"ggInfortunio" int,"ggAltre" int,"ggNonRetribuite" int,"ggIngiustificate" int,"ggMalattiaFiglio" int,"eventiMalattia" int`],
];
// prova del nove: il lordo delle tabelle è il totale competenze dell'archivio
const lordo = o.bustaMese.reduce((s, x) => s + Number(x.lordo), 0), archivio = ced.reduce((s, c) => s + (c.totCompetenze ?? 0), 0);
console.log(`${mese}: ${ced.length} cedolini STD · lordo ${Math.round(lordo)} (archivio ${Math.round(archivio)}; la differenza sono i cedolini senza totali) · rotte ${o.mese.reduce((s, x) => s + Number(x.rotte), 0)}`);
for (const m of [...o.mese].sort((a, b) => String(a.station).localeCompare(String(b.station)))) { const b = o.bustaMese.find((x) => x.station === m.station)!; console.log(`  ${m.station}: ${b.teste} cedolini (${m.teste} con il calendario), lordo ${Math.round(Number(b.lordo))}, rotte ${m.rotte}, malattia ${m.ggMalattia} gg, infortunio ${m.ggInfortunio} gg, senza totali ${b.senzaTotali}`); }
console.log("righe:", T.map(([n, r]) => `${n} ${r.length}`).join(" · "));
if (!applica) { console.log("prova: niente scritto (aggiungi «applica»)"); process.exit(0); }
for (const [nome, righe, tipi] of T) {
  const col = tipi.split(",").map((c) => c.trim().split(" ")[0]).join(",");
  const q = [sql.query(`delete from "${nome}" where mese = $1 and gruppo = 'STD' and station <> 'GLS'`, [mese])];
  for (let i = 0; i < righe.length; i += 200) q.push(sql.query(`insert into "${nome}" (${col}) select ${col} from jsonb_to_recordset($1::jsonb) as x(${tipi})`, [JSON.stringify(righe.slice(i, i + 200))]));
  await sql.transaction(q);
  console.log("scritto", nome, righe.length);
}
