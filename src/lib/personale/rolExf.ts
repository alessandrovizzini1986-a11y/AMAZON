import "server-only";
import { db } from "@/lib/db";
import { fineAnno, finestraRolExf, rolExfDaGodere, ultimiRatei, type Gruppo, type RateiCompleti, type RolExfDaGodere } from "@/domain/personale/buste";
import { stimeSaldi } from "./confronto";
import { valoriAssenze } from "./ratei";

export type RolExfInScadenza = {
  anno: number; scadenza: string; mesiRestanti: number;
  persone: (RolExfDaGodere & { valore: number | null })[];
  /** già usciti: non vanno fatti godere (le ore si pagano con la busta di uscita); restano qui, con la data di uscita (titolare 15/12/2026) */
  usciti: (RolExfDaGodere & { valore: number | null; uscitoIl: string })[];
  totali: { persone: number; rol: number; exfest: number; valore: number };
};

/** Dal 1° dicembre al 31 marzo: chi deve ancora godere ROL ed ex festività dell'anno, con il valore in euro (null fuori finestra). */
// la stessa lettura serve al controllo e al raccordo dei totali nello stesso giro: si tiene 60 secondi (traffico del database)
let memo: { k: string; t: number; p: Promise<RolExfInScadenza | null> } | null = null;
export function rolExfInScadenza(oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })): Promise<RolExfInScadenza | null> {
  if (memo && memo.k === oggi && Date.now() - memo.t < 60_000) return memo.p;
  const p = calcolaRolExf(oggi);
  memo = { k: oggi, t: Date.now(), p };
  p.catch(() => { memo = null; });
  return p;
}

async function calcolaRolExf(oggi: string): Promise<RolExfInScadenza | null> {
  const fin = finestraRolExf(oggi);
  if (!fin) return null;
  const tutti = (await db.personaleRateiPersona.findMany({ where: { gruppo: "SIC" } })).map((x) => ({ ...x, gruppo: x.gruppo as Gruppo, ferieUnita: x.ferieUnita as "GG" | "ORE" })) as RateiCompleti[];
  const ultime = ultimiRatei(tutti);
  const [stime, valori] = await Promise.all([stimeSaldi(ultime), valoriAssenze(ultime)]);
  const lista = rolExfDaGodere(ultime as RateiCompleti[], fineAnno(tutti, ultime, stime), fin.anno).map((p) => {
    const v = valori[`${p.station}|${p.gruppo}|${p.codice}`];
    return { ...p, valore: v ? Math.round(p.rol * v.rolH + p.exfest * v.exfH) : null };
  });
  // chi è già uscito: data di cessazione nel file HR più recente o nell'ultimo cedolino (GLS non è nel file HR)
  const uscita = await dateUscita(lista.map((p) => p.codice), oggi);
  const persone = lista.filter((p) => !uscita.has(p.codice));
  const usciti = lista.filter((p) => uscita.has(p.codice)).map((p) => ({ ...p, uscitoIl: uscita.get(p.codice)! }));
  const S = (f: (p: (typeof persone)[number]) => number) => Math.round(persone.reduce((a, p) => a + f(p), 0) * 10) / 10;
  return { ...fin, persone, usciti, totali: { persone: persone.length, rol: S((p) => p.rol), exfest: S((p) => p.exfest), valore: Math.round(S((p) => p.valore ?? 0)) } };
}

/** Codice busta → giorno di uscita, per chi alla data di oggi è già cessato (file HR più recente o cedolino). */
async function dateUscita(codici: string[], oggi: string): Promise<Map<string, string>> {
  if (!codici.length) return new Map();
  const [ced, v] = await Promise.all([
    db.bustaCedolino.findMany({ where: { gruppo: "SIC", codice: { in: codici } }, select: { codice: true, cf: true, dataCessazione: true } }),
    db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }),
  ]);
  const cfDi = new Map<string, string>(), daBusta = new Map<string, string>();
  for (const c of ced) {
    if (c.cf) cfDi.set(c.codice, c.cf);
    const d = c.dataCessazione;
    if (d && d <= oggi && d > (daBusta.get(c.codice) ?? "")) daBusta.set(c.codice, d);
  }
  const org = v ? await db.organicoPersona.findMany({ where: { versione: v.versione, cf: { in: [...new Set(cfDi.values())] } }, select: { cf: true, dataCessazione: true } }) : [];
  const daHr = new Map(org.filter((o) => o.dataCessazione && o.dataCessazione.toISOString().slice(0, 10) <= oggi).map((o) => [o.cf, o.dataCessazione!.toISOString().slice(0, 10)]));
  const out = new Map<string, string>();
  for (const k of codici) { const d = daHr.get(cfDi.get(k) ?? "") ?? daBusta.get(k); if (d) out.set(k, d); }
  return out;
}

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
/**
 * Promemoria di inizio mese (da dicembre a marzo) ai super admin: quanti ROL ed ex festività restano da far godere.
 * Una volta per mese; parte dal primo giro notturno del mese.
 */
export async function inviaAvvisoRolExf(ora = new Date()): Promise<number> {
  const oggi = ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const r = await rolExfInScadenza(oggi);
  if (!r?.totali.persone) return 0;
  const titolo = `ROL ed ex festività da far godere: promemoria di ${MESI[Number(oggi.slice(5, 7)) - 1]}`;
  const capi = await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } });
  const gia = new Set((await db.notificaUtente.findMany({ where: { titolo, creataIl: { gte: new Date(ora.getTime() - 40 * 864e5) } }, select: { userId: true } })).map((n) => n.userId));
  const nuovi = capi.filter((c) => !gia.has(c.id));
  if (!nuovi.length) return 0;
  const perStation = [...new Set(r.persone.map((p) => p.station))].sort().map((s) => { const xs = r.persone.filter((p) => p.station === s); return `${s} ${xs.length} (${Math.round(xs.reduce((a, p) => a + p.rol + p.exfest, 0))} h)`; }).join(", ");
  const testo = `${r.totali.persone} persone hanno ancora ${r.totali.rol.toLocaleString("it-IT")} h di ROL e ${r.totali.exfest.toLocaleString("it-IT")} h di ex festività del ${r.anno}${r.totali.valore ? `, valore ${r.totali.valore.toLocaleString("it-IT")} €` : ""}. Vanno fatti godere entro il 31/03, altrimenti si pagano nella busta di aprile. Per station: ${perStation}. Il dettaglio persona per persona è in Buste paga.`;
  await db.notificaUtente.createMany({ data: nuovi.map((c) => ({ userId: c.id, titolo, testo, href: "/personale-buste?scheda=ferie#rol-exf", etichetta: "Vedi chi", creataDa: "Promemoria di inizio mese" })) });
  return nuovi.length;
}
