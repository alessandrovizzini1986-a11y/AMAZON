// Carica nel database (Neon) le tredicesime lette da scripts/leggi_lul.py:
//   NEON_URL=… node scripts/carica-tredicesime-neon.mjs <cartella dei JSON> <anno>
// I JSON hanno nomi AAAA-12_SIC_<STATION>.json e restano fuori dal repo. Vanno in TredicesimaCedolino, mai in BustaCedolino:
// la tredicesima ha lo stesso mese e lo stesso codice della busta ordinaria di dicembre.
// Sostituisce le tredicesime dello stesso anno, gruppo e station. GLS: solo autisti, team leader e supervisor.
import fs from "node:fs"; import crypto from "node:crypto"; import path from "node:path";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
const agent = new ProxyAgent(process.env.HTTPS_PROXY);
neonConfig.fetchFunction = (u, o) => uf(u, { ...o, dispatcher: agent });
const sql = neon(process.env.NEON_URL);
const dir = process.argv[2], anno = Number(process.argv[3]);
if (!dir || !anno) { console.error("uso: carica-tredicesime-neon.mjs <cartella> <anno>"); process.exit(1); }
const GLS_SI = /autista|team leader|supervisor/i;
let tot = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const [, gruppo, station] = f.replace(".json", "").split("_");
  let ced = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  if (station === "GLS") ced = ced.filter((c) => GLS_SI.test(c.qualifica ?? ""));
  if (!ced.length) continue;
  const visti = new Set();
  const righe = ced.filter((c) => { if (visti.has(c.codice)) return false; visti.add(c.codice); return true; }).map((c) => {
    const k = c.controllo ?? {}, T = c.totali ?? {};
    const ok = [k.competenze, k.trattenute, k.netto].every((v) => v !== null && v !== undefined && Math.abs(v) < 0.06);
    const tred = c.voci.filter((v) => /^tredicesima/i.test(v.descrizione ?? "") && v.competenza);
    const base = tred.find((v) => !/e\.?d\.?r/i.test(v.descrizione));
    return {
      id: "t" + crypto.randomBytes(12).toString("hex"), anno, gruppo, station, codice: c.codice, cf: c.cf ?? "", nome: c.nome ?? "", qualifica: c.qualifica ?? "", tipo: c.tipo ?? "", livello: c.livello ?? "", cdc: c.cdc ?? "",
      dataAssunzione: c.dataAssunzione ?? null, dataCessazione: c.dataCessazione ?? null,
      mesi: base?.quantita ?? null, lordo: tred.length ? Math.round(tred.reduce((a, v) => a + v.competenza, 0) * 100) / 100 : null,
      totCompetenze: T.totCompetenze ?? null, totTrattenute: T.totTrattenute ?? null, netto: T.netto ?? null,
      voci: c.voci.map((v) => { const { totale, azienda, compensata, ...r } = v; return totale || azienda || compensata ? { ...r, esclusa: totale ? "totale" : azienda ? "azienda" : "compensata" } : r; }),
      totali: T, daControllare: !ok || !base,
    };
  });
  const q = [sql`delete from "TredicesimaCedolino" where anno=${anno} and gruppo=${gruppo} and station=${station}`];
  for (let i = 0; i < righe.length; i += 40) q.push(sql`insert into "TredicesimaCedolino" (id,anno,gruppo,station,codice,cf,nome,qualifica,tipo,livello,cdc,"dataAssunzione","dataCessazione",mesi,lordo,"totCompetenze","totTrattenute",netto,voci,totali,"daControllare")
    select id,anno,gruppo,station,codice,cf,nome,qualifica,tipo,livello,cdc,"dataAssunzione","dataCessazione",mesi,lordo,"totCompetenze","totTrattenute",netto,voci,totali,"daControllare"
    from jsonb_to_recordset(${JSON.stringify(righe.slice(i, i + 40))}::jsonb) as x(id text,anno int,gruppo text,station text,codice text,cf text,nome text,qualifica text,tipo text,livello text,cdc text,"dataAssunzione" text,"dataCessazione" text,mesi float8,lordo float8,"totCompetenze" float8,"totTrattenute" float8,netto float8,voci jsonb,totali jsonb,"daControllare" boolean)`);
  await sql.transaction(q); tot += righe.length;
}
console.log("caricate", tot);
console.table(await sql`select station, count(*)::int persone, count(*) filter (where "daControllare")::int da_controllare, count(*) filter (where mesi is null)::int senza_mesi from "TredicesimaCedolino" where anno=${anno} group by 1 order by 1`);
