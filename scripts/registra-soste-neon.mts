// Cerca le soste del giro (SostaGiro) per tutti i giorni che hanno ancora i percorsi della telematica (richiesta n. 13):
//   NEON_URL=… npx tsx scripts/registra-soste-neon.mts [applica]
// Stesse regole di src/lib/telematica/soste.ts (registraSoste), ma senza il limite di tempo di una chiamata del sito. Prima va
// lanciato scripts/abbina-autisti-gls-neon.mts, che dice chi guidava. Delle soste già guardate non tocca stato, nota e autista.
// Una sosta «vicino a casa» di chi non ha più una casa nel sito (uscito da più di 30 giorni) resta: colonna «caseTolte». Senza
// «applica» stampa solo i conteggi, senza nomi.
import crypto from "node:crypto";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { chiaveLuogo, unisciNomi } from "../src/domain/telematicaCase.ts";
import { personeGls } from "../src/domain/gls/autisti.ts";
import { SOGLIE_SOSTE, casaPersa, codiciStation, confrontaSoste, giorniGuardati, giornoTarga, numeriSoste, sosteDaSalvare, sosteDeiGiorni, type GiroLog, type RigaPercorso, type SostaSalvata, type SostaTrovata } from "../src/domain/telematicaSoste.ts";
import type { Riquadro } from "../src/domain/telematicaVicine.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!), applica = process.argv[2] === "applica";
const cfg = Object.fromEntries((await sql`select key, value from "AppConfig" where key like 'telematica.soste.%'`).map((x) => [x.key.split(".").pop(), JSON.parse(x.value)]));
const soglie = { ...SOGLIE_SOSTE, ...Object.fromEntries(Object.entries(cfg).filter(([k]) => k !== "station")) }, stations = codiciStation(cfg.station ?? ["GLS"]);
const mesi = (await sql`select distinct left(giorno, 7) as mese from "TelematicaGiorno" where tappe is not null order by 1`).map((x) => x.mese as string);
const centri = await sql`select indirizzo, localita from "ServiceCenter"`;
const mappa: Record<string, Riquadro[] | null> = {};
for (const x of await sql`select chiave, pezzi, trovato from "LuogoMappa"`) mappa[x.chiave] = x.trovato ? x.pezzi : null;
const viste = new Set<string>(), tabella: Record<string, unknown>[] = [];
for (const station of [...stations].sort((a, b) => Number(b === "GLS") - Number(a === "GLS"))) {
  const gls = station === "GLS";
  const nostre = new Set((await sql`select v.targa from "Vehicle" v join "Station" s on s.id = v."stationId" where s.code = ${station} and v.stato <> 'DISMESSO'`).map((x) => String(x.targa).toUpperCase().replace(/[^A-Z0-9]/g, "")));
  const luoghi = (await sql`select luogo, tipo, nota from "TelematicaLuogo" where station = ${station}`) as { luogo: string; tipo: string; nota: string | null }[];
  const abitazioni = await sql`select chiave, luogo, nome, "cessatoIl" from "CasaLavoratore" where station = ${station}`;
  // case e officine come caseEOfficine (src/lib/telematica/giornata.ts): servono a riconoscere il deposito
  const case_: Record<string, string> = {}, metti = (l: string, nome: string) => { for (const k of [l, chiaveLuogo(l)]) if (k) case_[k] = unisciNomi(case_[k], nome); };
  for (const l of luoghi.filter((x) => x.tipo === "CASA")) metti(l.luogo, l.nota ?? "");
  for (const c of abitazioni.filter((x) => !x.cessatoIl)) metti(c.luogo, c.nome);
  const officine = [...luoghi.filter((l) => l.tipo === "OFFICINA").flatMap((l) => [l.luogo, chiaveLuogo(l.luogo)]), ...centri.map((c) => chiaveLuogo(c.indirizzo, c.localita))].filter((x): x is string => !!x);
  const persone = gls ? personeGls({
    cedolini: await sql`select "meseBusta", codice, cf, nome, "dataAssunzione", "dataCessazione" from "BustaCedolino" where station = 'GLS' and gruppo = 'SIC'`, case_: abitazioni,
    std: await sql`select matricola, cognome, nome, "dataInizio", "primaFine", "fineProroga", "dataRealeFine" from "StdContratto" where cliente = 'GLS'`,
  } as any) : [];
  const casaDi = new Map<string, string>(gls ? abitazioni.map((c) => [c.chiave, c.luogo]) : []), nomeDi = new Map(persone.map((p) => [p.chiave, p.nome]));
  for (const mese of mesi) {
    const giri = new Map<string, GiroLog[]>();
    if (gls) for (const { data, targa, ...g } of await sql`select data, targa, persona, "autistaIgnoto", u1, e2 from "GlsLogGiro" where data like ${mese + "-%"} and targa is not null`) { const k = giornoTarga(data, targa); giri.set(k, [...(giri.get(k) ?? []), g as GiroLog]); }
    const targhe = [...new Set([...nostre, ...[...giri.keys()].map((k) => k.split("|")[1])])];
    const righe = ((await sql`select giorno, targa, km, tappe from "TelematicaGiorno" where giorno like ${mese + "-%"} and targa = any(${targhe}) and km >= 1 and tappe is not null`) as unknown as RigaPercorso[]).filter((r) => { const k = giornoTarga(r.giorno, r.targa); return (nostre.has(r.targa) || giri.has(k)) && !viste.has(k); });
    const giorni = new Set(righe.map((r) => r.giorno)), { soste, parcheggi, lette } = sosteDeiGiorni({ righe, giorni, luoghi, officine, case_ });
    for (const k of lette) viste.add(k);
    const trovate = sosteDaSalvare({ soste, parcheggi, giri, casaDi, nomeDi, mappa, soglie });
    const salvate = (await sql`select id, giorno, targa, dalle, alle, minuti, luogo, tipo, persona, nome, "autistaIgnoto", metri, stato from "SostaGiro" where giorno = any(${[...giorni]})`) as unknown as SostaSalvata[];
    const { nuove, cambiate, togli } = confrontaSoste(trovate, salvate, lette, casaPersa(giri, casaDi));
    const prima = new Map((await sql`select giorno, "conCasa" from "SostaGiroGiorno" where station = ${station} and giorno = any(${[...giorni]})`).map((x) => [x.giorno as string, x.conCasa as number]));
    const guardati = giorniGuardati(lette, giri, casaDi, prima);
    const num = numeriSoste(trovate.map((t) => ({ ...t, stato: "DA_VERIFICARE" })));
    tabella.push({ station, mese, giorni: giorni.size, furgoni: lette.size, conCasaNota: guardati.reduce((t, g) => t + g.conCasa, 0), aCasa: num.casa, viaVicina: trovate.filter((t) => t.metri !== null).length, autisti: num.autisti, minuti: num.minuti, lunghe: num.lunghe, nuove: nuove.length, cambiate: cambiate.length, tolte: togli.length, caseTolte: salvate.filter(casaPersa(giri, casaDi)).length });
    if (!applica) continue;
    if (togli.length) await sql`delete from "SostaGiro" where id = any(${togli}) and stato = 'DA_VERIFICARE'`;
    const con = (s: SostaTrovata, id: string) => ({ ...s, id, station });
    for (let i = 0; i < cambiate.length; i += 500) await sql`update "SostaGiro" g set station = x.station, dalle = x.dalle, alle = x.alle, minuti = x.minuti, luogo = x.luogo, tipo = x.tipo, persona = x.persona, nome = x.nome, "autistaIgnoto" = x."autistaIgnoto", metri = x.metri
      from jsonb_populate_recordset(null::"SostaGiro", ${JSON.stringify(cambiate.slice(i, i + 500).map((c) => con(c.dati, c.id)))}::jsonb) x where g.id = x.id`;
    for (let i = 0; i < nuove.length; i += 500) await sql`insert into "SostaGiro" (id, giorno, station, targa, dalle, alle, minuti, luogo, tipo, persona, nome, "autistaIgnoto", metri)
      select id, giorno, station, targa, dalle, alle, minuti, luogo, tipo, persona, nome, "autistaIgnoto", metri from jsonb_populate_recordset(null::"SostaGiro", ${JSON.stringify(nuove.slice(i, i + 500).map((s) => con(s, "s" + crypto.randomBytes(12).toString("hex"))))}::jsonb) on conflict (giorno, targa, dalle) do nothing`;
    await sql`insert into "SostaGiroGiorno" (giorno, station, viste, "conCasa") select giorno, ${station}, viste, "conCasa" from jsonb_to_recordset(${JSON.stringify(guardati)}::jsonb) as x(giorno text, viste int, "conCasa" int)
      on conflict (giorno, station) do update set viste = excluded.viste, "conCasa" = excluded."conCasa", "calcolatoIl" = now()`;
  }
}
console.table(tabella);
console.log(applica ? "APPLICATO" : "PROVA (niente scritto): aggiungi «applica» per scrivere.", "| soglie", JSON.stringify(soglie));
