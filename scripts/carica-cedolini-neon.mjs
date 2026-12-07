// Carica nel database (Neon) i cedolini letti da scripts/leggi_lul.py: NEON_URL=… node scripts/carica-cedolini-neon.mjs <cartella dei JSON>
// I JSON hanno nomi AAAA-MM_GRUPPO_STATION.json e restano fuori dal repo. Sostituisce i cedolini dello stesso mese, gruppo e station.
import fs from "node:fs"; import crypto from "node:crypto"; import path from "node:path";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
const agent = new ProxyAgent(process.env.HTTPS_PROXY);
neonConfig.fetchFunction = (u, o) => uf(u, { ...o, dispatcher: agent });
const sql = neon(process.env.NEON_URL);
const dir = process.argv[2]; let tot = 0;
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
for (const f of files) {
  const ced = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  if (!ced.length) continue;
  const [mese, gruppo, station] = f.replace(".json", "").split("_");
  const visti = new Set();
  const righe = ced.filter((c) => { const k = c.codice; if (visti.has(k)) return false; visti.add(k); return true; }).map((c) => {
    const k = c.controllo ?? {}; const T = c.totali ?? {};
    const ok = c.vuoto || [k.competenze, k.trattenute, k.netto].every((v) => v !== null && v !== undefined && Math.abs(v) < 0.06);
    return {
      id: "b" + crypto.randomBytes(12).toString("hex"), meseBusta: mese, gruppo, station, codice: c.codice, matricola: c.matricola ?? "", cf: c.cf ?? "", nome: c.nome ?? "", qualifica: c.qualifica ?? "", tipo: c.tipo ?? "", livello: c.livello ?? "", cdc: c.cdc ?? "",
      dataNascita: c.dataNascita ?? null, dataAssunzione: c.dataAssunzione ?? null, dataCessazione: c.dataCessazione ?? null, meseLavoro: c.calendario?.mese ?? null,
      oreLav: c.oreLav ?? null, ggLav: c.ggLav ?? null, oreRetr: c.oreRetr ?? null, ggRetr: c.ggRetr ?? null, oreStr: c.oreStr ?? null,
      totCompetenze: T.totCompetenze ?? null, totTrattenute: T.totTrattenute ?? null, netto: T.netto ?? null,
      elementi: { voci: c.elementi ?? {}, totale: c.totaleElementi ?? null },
      voci: c.voci.map((v) => { const { totale, azienda, compensata, ...r } = v; return totale || azienda || compensata ? { ...r, esclusa: totale ? "totale" : azienda ? "azienda" : "compensata" } : r; }),
      totali: T, ratei: c.ratei ?? {}, calendario: c.calendario ?? null, scartoComp: k.competenze ?? null, scartoTratt: k.trattenute ?? null, daControllare: !ok, pagine: c.pagine ?? 1,
    };
  });
  const q = [sql`delete from "BustaCedolino" where "meseBusta"=${mese} and gruppo=${gruppo} and station=${station}`];
  for (let i = 0; i < righe.length; i += 40) q.push(sql`insert into "BustaCedolino" (id,"meseBusta",gruppo,station,codice,matricola,cf,nome,qualifica,tipo,livello,cdc,"dataNascita","dataAssunzione","dataCessazione","meseLavoro","oreLav","ggLav","oreRetr","ggRetr","oreStr","totCompetenze","totTrattenute",netto,elementi,voci,totali,ratei,calendario,"scartoComp","scartoTratt","daControllare",pagine)
    select id,"meseBusta",gruppo,station,codice,matricola,cf,nome,qualifica,tipo,livello,cdc,"dataNascita","dataAssunzione","dataCessazione","meseLavoro","oreLav","ggLav","oreRetr","ggRetr","oreStr","totCompetenze","totTrattenute",netto,elementi,voci,totali,ratei,calendario,"scartoComp","scartoTratt","daControllare",pagine
    from jsonb_to_recordset(${JSON.stringify(righe.slice(i, i + 40))}::jsonb) as x(id text,"meseBusta" text,gruppo text,station text,codice text,matricola text,cf text,nome text,qualifica text,tipo text,livello text,cdc text,"dataNascita" text,"dataAssunzione" text,"dataCessazione" text,"meseLavoro" text,"oreLav" float8,"ggLav" float8,"oreRetr" float8,"ggRetr" float8,"oreStr" float8,"totCompetenze" float8,"totTrattenute" float8,netto float8,elementi jsonb,voci jsonb,totali jsonb,ratei jsonb,calendario jsonb,"scartoComp" float8,"scartoTratt" float8,"daControllare" boolean,pagine int)`);
  await sql.transaction(q); tot += righe.length;
}
console.log("caricati", tot);
console.table(await sql`select gruppo, count(*)::int cedolini, count(distinct "meseBusta")::int mesi, count(*) filter (where "daControllare")::int da_controllare, round(sum("totCompetenze"))::bigint lordo, round(sum(netto))::bigint netto, sum(jsonb_array_length(voci))::int righe from "BustaCedolino" group by 1`);
console.log(await sql`select pg_size_pretty(pg_total_relation_size('"BustaCedolino"')) sz, pg_size_pretty(pg_database_size(current_database())) db`);
