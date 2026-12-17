// Ricalcola le notti dei furgoni a casa dei lavoratori (NotteFuoriBase) per tutti i giorni scaricati della telematica:
//   NEON_URL=… npx tsx scripts/ricalcola-notti-neon.mts [applica]
// Stessa regola di src/lib/telematica/notti.ts (registraNotti), ma senza il limite di tempo di una chiamata del sito.
// Non tocca stato e nota delle notti già guardate; senza "applica" stampa solo i conteggi.
import crypto from "node:crypto";
import { neon, neonConfig } from "@neondatabase/serverless"; import { ProxyAgent, fetch as uf } from "undici";
import { avvisiMezzo, basi, giornataMezzo, luogo, mediana, tappeDelGiorno, type Tappa } from "../src/domain/telematica";
import { chiaveLuogo, parcheggiConCivico, tappeConParcheggi, unisciNomi } from "../src/domain/telematicaCase";
import { GIORNI_NON_TROVATA, RAGGIO_CASA_METRI, parcheggiDelMese, pezziDaPhoton, testoDaCercare, vieVicine, type Riquadro } from "../src/domain/telematicaVicine";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!); const applica = process.argv[2] === "applica";
const cfg = await sql`select value from "AppConfig" where key = 'telematica.case.station'`;
const stations: string[] = cfg.length ? JSON.parse(cfg[0].value) : ["DER2", "GLS"];
const giorni = (await sql`select giorno from "TelematicaScarico" order by giorno`).map((x) => x.giorno as string);
const centri = await sql`select indirizzo, localita from "ServiceCenter"`;
const esistenti = new Map((await sql`select id, giorno, targa, luogo, alle, stato from "NotteFuoriBase"`).map((x) => [`${x.giorno}|${x.targa}`, x]));
// vie sulla mappa (solo "via, comune"), come src/lib/telematica/mappa.ts, senza limite di quante cercarne
const rg = await sql`select value from "AppConfig" where key = 'telematica.case.raggioMetri'`;
const raggio = rg.length ? Number(rg[0].value) : RAGGIO_CASA_METRI;
const mappa: Record<string, Riquadro[] | null> = {}; const cercata = new Set<string>(); let cercate = 0;
for (const x of await sql`select chiave, pezzi, trovato, "cercatoIl" from "LuogoMappa"`) { mappa[x.chiave] = x.trovato ? x.pezzi : null; if (x.trovato || new Date(x.cercatoIl).getTime() > Date.now() - GIORNI_NON_TROVATA * 864e5) cercata.add(x.chiave); }
const agent = process.env.HTTPS_PROXY ? new ProxyAgent(process.env.HTTPS_PROXY) : undefined;
async function suMappa(luoghi: string[]) {
  for (const l of luoghi) {
    const k = chiaveLuogo(l), t = testoDaCercare(l);
    if (!k || cercata.has(k)) continue;
    cercata.add(k);
    if (!t) continue;
    const r = await uf(`https://photon.komoot.io/api/?q=${encodeURIComponent(t.q)}&limit=50&osm_tag=highway&dedupe=0`, { headers: { "User-Agent": "FleetDSP/1.0" }, dispatcher: agent } as any).catch(() => null);
    if (!r || !r.ok) { console.log("mappa non raggiungibile:", r?.status); cercata.delete(k); continue; }
    const pezzi = pezziDaPhoton(await r.json(), t.via, t.comune); cercate++;
    mappa[k] = pezzi.length ? pezzi : null;
    // la mappa si salva anche nella prova: sono solo vie, non notti
    await sql`insert into "LuogoMappa" (chiave, luogo, pezzi, trovato, "cercatoIl") values (${k}, ${l}, ${pezzi.length ? JSON.stringify(pezzi) : null}::jsonb, ${pezzi.length > 0}, now())
      on conflict (chiave) do update set luogo = excluded.luogo, pezzi = excluded.pezzi, trovato = excluded.trovato, "cercatoIl" = excluded."cercatoIl"`;
    await new Promise((ok) => setTimeout(ok, 250));
  }
}
let nuove = 0, tolte = 0, vicine = 0; const perPersona: Record<string, number> = {};
for (const station of stations) {
  const targhe = (await sql`select v.targa from "Vehicle" v join "Station" s on s.id = v."stationId" where s.code = ${station} and v.stato <> 'DISMESSO'`).map((x) => String(x.targa).replace(/\s+/g, "").toUpperCase());
  const luoghi = await sql`select luogo, tipo, nota from "TelematicaLuogo" where station = ${station}`;
  const case2 = await sql`select luogo, nome from "CasaLavoratore" where station = ${station} and "cessatoIl" is null`;
  const case_: Record<string, string> = {};
  const metti = (l: string, chi: string) => { for (const k of [l, chiaveLuogo(l)]) if (k) case_[k] = unisciNomi(case_[k], chi); };
  for (const l of luoghi.filter((x) => x.tipo === "CASA")) metti(l.luogo, l.nota ?? "");
  for (const c of case2) metti(c.luogo, c.nome);
  const officine = [...luoghi.filter((l) => l.tipo === "OFFICINA").flatMap((l) => [l.luogo, chiaveLuogo(l.luogo)]), ...centri.map((c) => chiaveLuogo(c.indirizzo, c.localita))].filter((x): x is string => !!x);
  for (const mese of [...new Set(giorni.map((g) => g.slice(0, 7)))]) {
    const conCivico = parcheggiConCivico(luoghi as any), segnati = luoghi.filter((l) => l.tipo === "PARCHEGGIO").map((l) => String(l.luogo));
    const righe = (await sql`select giorno, targa, km, "velMax", "fermoMotoreAccSec", autista, tappe from "TelematicaGiorno" where giorno like ${mese + "-%"} and targa = any(${targhe}) order by giorno, targa`).map((r) => ({ ...r, tappe: tappeConParcheggi(r.tappe as Tappa[] | null, conCivico) }));
    const partenze = righe.filter((r) => r.km >= 1).map((r) => { const t = tappeDelGiorno(r.tappe as Tappa[] | null); const i = t.findIndex((x) => x.t === "G"); return i <= 0 ? null : luogo(t[i - 1].dove); });
    const basiStation = [...new Set([...basi(partenze).filter((b) => !officine.includes(b) && !(b in case_)), ...luoghi.filter((l) => l.tipo === "PARCHEGGIO").map((l) => l.luogo)])];
    await suMappa(Object.keys(case_).filter((l) => !l.includes("|")));
    const parcheggi = parcheggiDelMese(righe as any);
    for (const giorno of giorni.filter((g) => g.startsWith(mese))) {
      const del = righe.filter((r) => r.giorno === giorno), med = mediana(del.filter((r) => r.km >= 1).map((r) => r.km));
      const ieri = new Date(Date.parse(giorno + "T12:00:00Z") - 864e5).toISOString().slice(0, 10); const trovate: string[] = [];
      const gg = del.map((r) => giornataMezzo(r.tappe as Tappa[] | null, basiStation));
      const giaNoto = (l: string) => basiStation.includes(l) || parcheggi.has(chiaveLuogo(l) ?? "\u0000") || officine.includes(l) || officine.includes(chiaveLuogo(l) ?? "\u0000") || case_[l] !== undefined || case_[chiaveLuogo(l) ?? "\u0000"] !== undefined;
      const candidati = [...new Set(gg.filter((_, i) => del[i].km >= 1).flatMap((g) => [g.finisceA, g.parteDa]).filter((l): l is string => !!l && !giaNoto(l)))];
      await suMappa(candidati);
      const vic = vieVicine(candidati, case_, mappa, raggio);
      for (const [i, r] of del.entries()) {
        const g = gg[i];
        const prima = esistenti.get(`${ieri}|${r.targa}`);
        if (g.parteDa && g.partenza && prima && !prima.alle && chiaveLuogo(prima.luogo) === chiaveLuogo(g.parteDa)) { prima.alle = g.partenza; if (applica && prima.id) await sql`update "NotteFuoriBase" set alle = ${g.partenza} where id = ${prima.id}`; }
        const avvisi = avvisiMezzo({ km: r.km, velMax: r.velMax, fermoMotoreAccSec: r.fermoMotoreAccSec }, g, basiStation, med, officine, case_, vic, segnati);
        if (!avvisi.some((a) => a.codice === "CASA_DRIVER") || !g.finisceA) continue;
        const vicina = case_[g.finisceA] ?? case_[chiaveLuogo(g.finisceA) ?? ""] ? undefined : vic[g.finisceA];
        const persona = (case_[g.finisceA] ?? case_[chiaveLuogo(g.finisceA) ?? ""] ?? vicina?.nome ?? "") || "?"; trovate.push(r.targa);
        const metri = vicina ? vicina.metri : null; if (vicina) { vicine++; if (process.env.DETTAGLIO) console.log("vicina", station, giorno, r.targa, g.finisceA, "→", vicina.via, vicina.metri, "m"); }
        const k = `${giorno}|${r.targa}`, c = esistenti.get(k);
        if (!c) { nuove++; perPersona[`${station} ${persona}`] = (perPersona[`${station} ${persona}`] ?? 0) + 1; }
        const id = c?.id ?? "n" + crypto.randomBytes(12).toString("hex");
        if (applica) await sql`insert into "NotteFuoriBase" (id, giorno, station, targa, luogo, persona, metri, autista, dalle) values (${id}, ${giorno}, ${station}, ${r.targa}, ${g.finisceA}, ${persona}, ${metri}, ${r.autista}, ${g.rientro})
          on conflict (giorno, targa) do update set luogo = excluded.luogo, persona = excluded.persona, metri = excluded.metri, autista = excluded.autista, dalle = excluded.dalle`;
        esistenti.set(k, { id: applica ? id : null, giorno, targa: r.targa, luogo: g.finisceA, alle: c?.alle ?? null, stato: c?.stato ?? "DA_VERIFICARE" });
      }
      for (const [k, c] of esistenti) if (c.giorno === giorno && c.stato === "DA_VERIFICARE" && !trovate.includes(c.targa) && (await sql`select 1 from "NotteFuoriBase" where id = ${c.id} and station = ${station}`).length) { tolte++; if (applica) await sql`delete from "NotteFuoriBase" where id = ${c.id}`; esistenti.delete(k); }
    }
  }
}
console.log(applica ? "APPLICATO" : "PROVA (niente scritto)", "| giorni", giorni.length, giorni[0], "→", giorni.at(-1), "| notti nuove", nuove, "| tolte", tolte, "| in via vicina", vicine, "| vie cercate sulla mappa", cercate, "| raggio", raggio);
console.table(Object.entries(perPersona).sort((a, b) => b[1] - a[1]).map(([persona, notti]) => ({ persona, notti })));
