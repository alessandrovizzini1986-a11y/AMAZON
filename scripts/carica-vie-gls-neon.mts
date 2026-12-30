// Le vie della provincia di Bologna per la mappa delle zone di GLS (tabella GlsVia, una volta sola), e le celle dei giorni passati.
// I due file vengono da OpenStreetMap (© collaboratori di OpenStreetMap, ODbL) e si chiedono per tutta la provincia, mai per le nostre vie:
//   vie.json    way(area)[highway][name]; out tags geom          (Overpass, provincia di Bologna)
//   civici.tsv  addr:street, addr:housenumber, lat, lon          (Overpass, out:csv con il centro)
// Uso: NEON_URL=… npx tsx scripts/carica-vie-gls-neon.mts <cartella con vie.json e civici.tsv> [applica]
import { readFileSync } from "node:fs";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { cellaDi, chiaveVia, disegnaZone, fuoriZona, leggiIndirizzo, puntoDi, type PuntoVia } from "../src/domain/gls/mappaZone.ts";
import { codiciZona } from "../src/domain/gls/zone.ts";
import { durataMin, tappeDelGiorno } from "../src/domain/telematica.ts";
if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: any, o: any) => uf(u, { ...o, dispatcher: agent }); }
const sql = neon(process.env.NEON_URL!), cartella = process.argv[2], applica = process.argv[3] === "applica";

const vie = new Map<string, PuntoVia[]>(), metti = (k: string, p: PuntoVia) => { const x = vie.get(k); if (x) x.push(p); else vie.set(k, [p]); }, r5 = (x: number) => Math.round(x * 1e5) / 1e5;
for (const riga of readFileSync(`${cartella}/civici.tsv`, "utf8").split("\n")) { const [via, civ, lat, lon] = riga.split("\t"), n = /^\d+/.exec(civ ?? ""); if (lon && chiaveVia(via) && n) metti(chiaveVia(via), [Number(n[0]), r5(Number(lat)), r5(Number(lon))]); }
for (const e of JSON.parse(readFileSync(`${cartella}/vie.json`, "utf8")).elements) { const p = e.geometry?.[e.geometry.length >> 1], k = chiaveVia(e.tags.name); if (p && k) metti(k, [null, r5(p.lat), r5(p.lon)]); }

// dove sta un paese: il punto di mezzo delle sue vie che nella provincia esistono in un posto solo
const uscite = await sql`select l.data, l.targa, array_agg(l.zona) as zone, (array_agg(t.tappe))[1] as tappe from "GlsLogGiro" l join "TelematicaGiorno" t on t.targa = l.targa and t.giorno = l.data and t.km >= 1 and t.tappe is not null where l.data >= '2026-08-24' group by l.data, l.targa` as any[];
const mezzo = (xs: number[]) => xs.sort((a, b) => a - b)[xs.length >> 1], delPaese = new Map<string, Set<string>>();
for (const u of uscite) for (const t of u.tappe) { const a = leggiIndirizzo(t.dove); if (a) delPaese.set(a.paese, (delPaese.get(a.paese) ?? new Set()).add(a.via)); }
for (const [paese, sue] of delPaese) {
  const punti = [...sue].flatMap((v) => { const p = vie.get(v); if (!p) return []; const m = [mezzo(p.map((x) => x[1])), mezzo(p.map((x) => x[2]))]; return p.every((x) => Math.hypot((x[1] - m[0]) * 110950, (x[2] - m[1]) * 79400) < 3000) ? [m] : []; });
  if (punti.length >= 2 || (punti.length === 1 && sue.size <= 3)) vie.set(paese, [[null, r5(mezzo(punti.map((p) => p[0]))), r5(mezzo(punti.map((p) => p[1])))]]);
}
const celle = new Map<string, { data: string; zona: string; q: number; r: number; soste: number }>(); let con = 0, senza = 0;
for (const u of uscite) {
  const z = [...new Set((u.zone as string[]).flatMap(codiciZona))]; if (z.length !== 1) continue;
  for (const t of tappeDelGiorno(u.tappe)) {
    if (t.t !== "S" || durataMin(t) < 1) continue;
    const a = leggiIndirizzo(t.dove); if (a && fuoriZona(a.via)) continue;
    const p = a && puntoDi(a, vie); if (!p) { senza++; continue; } con++;
    const c = cellaDi(p), k = [u.data, z[0], c.q, c.r].join("|"), x = celle.get(k); if (x) x.soste++; else celle.set(k, { data: u.data, zona: z[0], ...c, soste: 1 });
  }
}
const righe = [...celle.values()], giorniZona = new Map<string, Set<string>>(), somma = new Map<string, any>();
for (const x of righe) { giorniZona.set(x.zona, (giorniZona.get(x.zona) ?? new Set()).add(x.data)); const k = `${x.zona}|${x.q}|${x.r}`; somma.set(k, { zona: x.zona, q: x.q, r: x.r, giorni: (somma.get(k)?.giorni ?? 0) + 1 }); }
const disegno = disegnaZone([...somma.values()], new Map([...giorniZona].map(([k, v]) => [k, v.size])));
console.log(`${vie.size} vie e paesi, ${uscite.length} uscite viste, ${con} soste messe sulla mappa, ${senza} senza un punto sicuro (${((con / (con + senza)) * 100).toFixed(1)}%), ${righe.length} righe, ${disegno.length} zone disegnate su ${giorniZona.size} viste`);
console.log(disegno.map((z) => `${z.codice} ${z.esagoni}e/${z.anelli.length}p/${z.giorni}g`).join(", "));
if (!applica) { console.log("Prova: non ho scritto niente. Aggiungi «applica»."); process.exit(0); }
const elenco = [...vie].map(([chiave, punti]) => ({ chiave, punti })), PEZZO = 400;
for (let i = 0; i < elenco.length; i += PEZZO) await sql`insert into "GlsVia" (chiave, punti) select x.chiave, x.punti from jsonb_to_recordset(${JSON.stringify(elenco.slice(i, i + PEZZO))}::jsonb) as x(chiave text, punti jsonb) on conflict (chiave) do update set punti = excluded.punti`;
const giorni = [...new Set(righe.map((x) => x.data))];
await sql.transaction([sql`delete from "GlsZonaCella" where data = any(${giorni})`, sql`insert into "GlsZonaCella" (data, zona, q, r, soste) select * from jsonb_to_recordset(${JSON.stringify(righe)}::jsonb) as x(data text, zona text, q int, r int, soste int)`]);
console.log("Scritto.");
