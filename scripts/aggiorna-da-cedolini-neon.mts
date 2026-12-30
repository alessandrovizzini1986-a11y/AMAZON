// Dai JSON dei cedolini (scripts/leggi_lul.py) riempie quello che le altre pagine usano:
//  - BustaCostoPersona (SIC): competenze per categoria e quota TFR, per il Costo per rotta;
//  - PersonaleAssenzaPersona (SIC): eventi di malattia dal calendario (e le persone che mancano), per il Costo della malattia;
//  - CasaLavoratore (DER2 e GLS): via e comune di casa, per i furgoni a casa. I mesi presi per le case sono in MESI_CASE: aggiornali.
// Tocca solo i mesi, le station e i gruppi dei JSON della cartella (i costi degli altri mesi restano): si può lanciare anche per una station sola (es. solo GLS)
// o per i soli STD del mese (i costi e le case dei SIC restano come sono).
// Uso: NEON_URL=… npx tsx scripts/aggiorna-da-cedolini-neon.mts <cartella dei JSON> [applica]   (senza "applica" fa solo la prova)
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { categoriaVoce } from "../src/domain/personale/categoriaVoce.ts";
import { eventiMalattia, eMalattia } from "../src/domain/personale/eventiMalattia.ts";
import { luogoDaIndirizzo } from "../src/domain/telematicaCase.ts";
const agent = new ProxyAgent(process.env.HTTPS_PROXY!);
neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent });
const sql = neon(process.env.NEON_URL!);
const dir = process.argv[2], applica = process.argv[3] === "applica";
/** Busta da cui prendere l'indirizzo di casa, per station e gruppo (la più recente caricata). */
const MESI_CASE: Record<string, Record<string, string>> = { DER2: { SIC: "2026-12", STD: "2026-11" }, GLS: { SIC: "2026-12" } };
const mesi = new Set<string>(), stations = new Set<string>(), stationsSic = new Set<string>();
const costo: any[] = [], ev: any[] = [], case_: any[] = []; const codici: Record<string, number> = {};
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const [mese, gruppo, station] = f.replace(".json", "").split("_"); const visti = new Set<string>(); stations.add(station); mesi.add(mese); if (gruppo === "SIC") stationsSic.add(station);
  for (const c of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))) {
    if (visti.has(c.codice)) continue; visti.add(c.codice);
    if (gruppo === "SIC" && !c.vuoto) {
      const cat: Record<string, number> = {}; let tfr = 0;
      for (const v of c.voci) {
        if (v.codice === "TFR200" || /^QUOTA TFR/i.test(v.descrizione)) tfr += v.figurato ?? v.competenza ?? 0;
        if (v.sezione !== "VOCI" || v.totale || v.azienda) continue;
        const k = categoriaVoce(v.codice, v.descrizione, v);
        if (!k || (k.startsWith("T_"))) continue;
        cat[k] = Math.round(((cat[k] ?? 0) + (k === "ASSENZE_NON_PAGATE" ? -(v.trattenuta ?? 0) : v.competenza ?? 0)) * 100) / 100;
      }
      costo.push({ meseBusta: mese, station, gruppo, codice: c.codice, nome: c.nome ?? "", categorie: cat, tfr: Math.round(tfr * 100) / 100 });
      if (c.calendario?.mese && c.calendario.giorni?.length) {
        for (const d of c.calendario.giorni) for (const [k] of d.giust) codici[k] = (codici[k] ?? 0) + 1;
        const e = eventiMalattia(c.calendario.giorni);
        ev.push({ mese: c.calendario.mese, station, gruppo, codice: c.codice, nome: c.nome ?? "", ggLavorati: c.calendario.giorni.filter((d: any) => d.ore + (d.str ?? 0) > 4).length, ggMalattia: e.giorni, eventi: e.eventi });
      }
    }
    if (c.casa && MESI_CASE[station]?.[gruppo] === mese) {
      const luogo = luogoDaIndirizzo(c.casa.via, c.casa.comune);
      if (luogo) case_.push({ id: "k" + crypto.randomBytes(12).toString("hex"), station, chiave: gruppo === "SIC" ? `SIC:${c.codice}` : `STD:${c.matricola || c.codice}`, nome: c.nome ?? "", luogo, cessato: c.dataCessazione ?? null });
    }
  }
}
console.log("costo persone", costo.length, "| calendari", ev.length, "| con malattia", ev.filter((x) => x.ggMalattia).length, "| eventi", ev.reduce((s, x) => s + x.eventi, 0), "| case", case_.length, "cessati", case_.filter((x) => x.cessato).length);
console.log("codici calendario SIC:", Object.entries(codici).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}${eMalattia(k) ? "*" : ""}`).join(" "));
const ott = ev.filter((x) => x.mese === "2026-10" && x.station === "DLO4").slice(0, 4).map((x) => [x.codice, x.ggLavorati, x.ggMalattia, x.eventi]); console.log("esempio ott DLO4:", JSON.stringify(ott));
if (!applica) process.exit(0);
const lotti = (xs: any[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
await sql.transaction([sql`delete from "BustaCostoPersona" where gruppo='SIC' and "meseBusta" = any(${[...mesi]}) and station = any(${[...stationsSic]})`, ...lotti(costo, 300).map((b) => sql`insert into "BustaCostoPersona" ("meseBusta", station, gruppo, codice, nome, categorie, tfr) select "meseBusta", station, gruppo, codice, nome, categorie, tfr from jsonb_to_recordset(${JSON.stringify(b)}::jsonb) as x("meseBusta" text, station text, gruppo text, codice text, nome text, categorie jsonb, tfr float8)`)]);
const r = !ev.length ? [] : await sql.transaction(lotti(ev, 400).map((b) => sql`with x as (select * from jsonb_to_recordset(${JSON.stringify(b)}::jsonb) as x(mese text, station text, gruppo text, codice text, nome text, "ggLavorati" int, "ggMalattia" int, eventi int)),
  agg as (update "PersonaleAssenzaPersona" p set "eventiMalattia" = x.eventi from x where p.mese=x.mese and p.station=x.station and p.gruppo=x.gruppo and p.codice=x.codice returning p.codice),
  ins as (insert into "PersonaleAssenzaPersona" (mese, station, gruppo, codice, nome, "ggLavorati", "ggMalattia", "eventiMalattia") select x.mese, x.station, x.gruppo, x.codice, x.nome, x."ggLavorati", x."ggMalattia", x.eventi from x where not exists (select 1 from "PersonaleAssenzaPersona" p where p.mese=x.mese and p.station=x.station and p.gruppo=x.gruppo and p.codice=x.codice) returning codice)
  select (select count(*) from agg)::int agg, (select count(*) from ins)::int ins`));
console.log("assenze: aggiornate", r.reduce((s: number, x: any) => s + x[0].agg, 0), "inserite", r.reduce((s: number, x: any) => s + x[0].ins, 0));
// si sostituiscono solo le case della station e del gruppo letti (SIC:… o STD:…): una cartella di soli STD non tocca i SIC
const gruppiCase = [...new Set(case_.map((x) => `${x.station}|${x.chiave.slice(0, 4)}`))];
if (case_.length) await sql.transaction([...gruppiCase.map((g) => { const [st, pref] = g.split("|"); const nuove = case_.filter((x) => x.station === st && x.chiave.startsWith(pref)).map((x) => x.chiave);
  // chi è nella busta nuova si riscrive; chi non c'è più resta, segnato come cessato (non si perde lo storico delle notti)
  return [sql`delete from "CasaLavoratore" where station = ${st} and fonte='BUSTA' and chiave = any(${nuove})`, sql`update "CasaLavoratore" set "cessatoIl" = now(), "aggiornatoIl" = now() where station = ${st} and fonte='BUSTA' and chiave like ${pref + "%"} and "cessatoIl" is null and not (chiave = any(${nuove}))`]; }).flat(), sql`insert into "CasaLavoratore" (id, station, chiave, nome, luogo, fonte, "aggiornatoIl", "cessatoIl") select id, station, chiave, nome, luogo, 'BUSTA', now(), cessato::timestamp from jsonb_to_recordset(${JSON.stringify(case_)}::jsonb) as x(id text, station text, chiave text, nome text, luogo text, cessato text) on conflict (station, chiave) do nothing`]);
console.log(await sql`select (select count(*) from "BustaCostoPersona")::int costo, (select count(*) from "PersonaleAssenzaPersona" where gruppo='SIC' and "eventiMalattia" is not null)::int con_eventi, (select coalesce(sum("eventiMalattia"),0) from "PersonaleAssenzaPersona" where gruppo='SIC')::int eventi, (select count(*) from "CasaLavoratore")::int case_`);
