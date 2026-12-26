import "server-only";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import type { SessionUser } from "@/lib/auth";
import { bloccato } from "@/components/navModel";
import { nomeDitta, normalizza, paroleNome, pezzoFattura, pezzoNumero, pezzoTarga, type Risultato } from "@/domain/cerca";
import { riservato } from "@/lib/telematica/riservato";
import { STATUS_LABELS } from "@/app/(app)/vehicles/VehicleForm";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const meseLeggibile = (m: string) => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

/**
 * Station, targhe, numeri SIM, fatture, fornitori, portali e persone che combaciano con `q`, con i permessi di chi cerca: decide il menu (voci nascoste comprese).
 * Poche righe per tipo, scelte dal database: al sito arrivano solo i risultati.
 * Persone: solo il super admin (scelta del titolare), dall'archivio buste: nome, gruppo, station e ultima busta, nient'altro.
 */
export async function cercaGlobale(user: SessionUser, q: string): Promise<Risultato[]> {
  const testo = normalizza(q);
  if (testo.length < 2) return [];
  const puo = (href: string) => !bloccato(href, user.nascosti ?? []);
  const propria = user.role === "ADMIN" ? undefined : user.stationId ?? "nessuna";
  const vediStation = can(user, "dashboard.station") && puo("/dashboard");
  const vediMezzi = can(user, "vehicle.view") && puo("/vehicles");
  const targa = pezzoTarga(q);
  // numeri SIM: chi può aprire Telefoni e SIM; chi ha una station vede solo le SIM della sua
  const vediSim = can(user, "telefoni.view") && puo("/telefoni");
  const numero = vediSim ? pezzoNumero(q) : null;
  const parole = user.superAdmin && puo("/personale-buste/archivio") ? paroleNome(q) : [];

  // fatture Amazon per numero: chi apre il registro; chi ha una station vede solo le sue (la pagina controlla di nuovo)
  const fattura = user.role === "ADMIN" && can(user, "fatture.registro") && puo("/fatture-amazon/registro") ? pezzoFattura(q) : null;
  // una ditta: quanto abbiamo speso (chi apre il consuntivo) e il suo portale (chi apre Portali fornitori; quelli della telematica solo il titolare)
  const ditta = nomeDitta(q);
  const vediFornitori = !!ditta && can(user, "costi.view") && puo("/costi/consuntivo"), vediPortali = !!ditta && user.role === "ADMIN" && puo("/portali");

  const codiceStation = propria && numero ? (await db.station.findUnique({ where: { id: propria }, select: { code: true } }))?.code ?? "nessuna" : undefined;
  const [st, mezzi, persone, sim, fatture, fornitori, portali] = await Promise.all([
    vediStation || vediMezzi
      ? db.station.findMany({
        where: { active: true, ...(propria ? { id: propria } : {}), OR: [{ code: { contains: testo, mode: "insensitive" } }, { name: { startsWith: testo, mode: "insensitive" } }, { name: { contains: ` ${testo}`, mode: "insensitive" } }] },
        select: { id: true, code: true, name: true }, orderBy: { code: "asc" }, take: 5,
      })
      : [],
    targa && vediMezzi
      ? db.vehicle.findMany({
        where: { targa: { contains: targa, mode: "insensitive" }, ...(propria ? { stationId: propria } : {}) },
        select: { id: true, targa: true, modello: true, stato: true, station: { select: { code: true } } },
        orderBy: { targa: "asc" }, take: 12,
      })
      : [],
    parole.length
      // un cedolino per persona (gruppo + codice), il più recente; tutte le parole devono stare nel nome
      ? db.$queryRaw<{ gruppo: string; codice: string; station: string; nome: string; meseBusta: string }[]>`
        select distinct on (gruppo, codice) gruppo, codice, station, nome, "meseBusta" from "BustaCedolino"
        where ${Prisma.join(parole.map((w) => Prisma.sql`(' ' || translate(lower(nome), 'àáèéìíòóùú''', 'aaeeiioouu ')) like ${`% ${w}%`}`), " and ")}
        order by gruppo, codice, "meseBusta" desc limit 20`
      : [],
    numero
      ? db.sim.findMany({
        where: { numero: { contains: numero }, ...(codiceStation ? { station: codiceStation } : {}) },
        select: { numero: true, station: true, stato: true, assegnatario: true, inWind: true }, orderBy: { numero: "asc" }, take: 6,
      })
      : [],
    fattura
      ? db.amazonInvoice.findMany({ where: { numero: { endsWith: fattura } }, select: { numero: true, ds: true, tipo: true, dataFattura: true }, orderBy: { dataFattura: "desc" }, take: 4 })
      : [],
    vediFornitori
      ? db.consuntivoRiga.findMany({ where: { OR: [{ fornitore: { startsWith: ditta!, mode: "insensitive" } }, { fornitore: { contains: ` ${ditta}`, mode: "insensitive" } }] }, distinct: ["fornitore"], select: { fornitore: true }, orderBy: { fornitore: "asc" }, take: 3 })
      : [],
    vediPortali
      ? db.portaleCredenziale.findMany({ where: { portale: { contains: ditta!, mode: "insensitive" } }, select: { portale: true }, orderBy: { portale: "asc" }, take: 4 })
      : [],
  ]);

  // il titolare, per le 7 station Amazon, trova per prima la schermata della station (soldi, rotte, persone, furgoni)
  const out: Risultato[] = user.superAdmin && puo("/panoramica/station") ? st.filter((s) => DS_FATTURATO.includes(s.code)).map((s) => ({ tipo: "station" as const, href: `/panoramica/station?ds=${s.code}`, label: s.code, descr: `${s.name} · come va, in una schermata` })) : [];
  out.push(...st.map((s): Risultato => vediStation
    ? { tipo: "station", href: `/dashboard?station=${s.id}`, label: s.code, descr: `${s.name} · situazione: furgoni e canoni` }
    : { tipo: "station", href: `/vehicles?station=${s.id}`, label: s.code, descr: `${s.name} · i mezzi della station` }));
  // prima le targhe in flotta, poi le dismesse; al massimo 6
  mezzi.sort((a, b) => Number(a.stato === "DISMESSO") - Number(b.stato === "DISMESSO") || a.targa.localeCompare(b.targa));
  for (const m of mezzi.slice(0, 6)) out.push({ tipo: "targa", href: `/vehicles/${m.id}`, label: m.targa, descr: `${m.station.code} · ${m.modello || "modello non scritto"} · ${STATUS_LABELS[m.stato] ?? m.stato}` });
  // niente PIN, PUK né IMEI: solo numero, station, stato e a chi è (come nell'elenco di Telefoni e SIM)
  for (const x of sim) out.push({
    tipo: "sim", href: `/telefoni?${new URLSearchParams({ q: x.numero })}`, label: x.numero,
    descr: [x.station ?? "senza station", x.stato ?? (x.inWind ? "nel file Wind" : "solo nei file delle station"), x.assegnatario ? `a ${x.assegnatario}` : "non assegnata"].join(" · "),
  });
  for (const f of fatture) out.push({ tipo: "fattura", href: `/fatture-amazon/registro/${encodeURIComponent(f.numero)}`, label: f.numero, descr: `${f.tipo} ${f.ds} del ${f.dataFattura.toLocaleDateString("it-IT", { timeZone: "UTC" })}` });
  for (const p of portali.filter((x) => user.superAdmin || !riservato(x.portale)).slice(0, 3)) out.push({ tipo: "portale", href: "/portali", label: p.portale, descr: "indirizzo, nome utente e password del portale" });
  // il nome com'è nella contabilità: la pagina cerca allo stesso modo
  for (const f of fornitori) out.push({ tipo: "fornitore", href: `/costi/consuntivo?${new URLSearchParams({ cerca: f.fornitore })}#fornitori`, label: f.fornitore, descr: "quanto abbiamo speso, mese per mese" });
  persone.sort((a, b) => b.meseBusta.localeCompare(a.meseBusta) || a.nome.localeCompare(b.nome));
  for (const r of persone.slice(0, 6)) out.push({
    tipo: "persona", href: `/personale-buste/archivio?${new URLSearchParams({ codice: r.codice, gruppo: r.gruppo })}`,
    label: r.nome, descr: `${r.gruppo} · ${r.station} · ultima busta ${meseLeggibile(r.meseBusta)}`,
  });
  return out;
}
