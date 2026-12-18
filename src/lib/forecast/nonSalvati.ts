import "server-only";
import { db } from "@/lib/db";
import { DESTINAZIONI } from "@/domain/riconosciFile";
import { avvisoNonSalvato, forecastNonSalvati, GIORNI_NON_SALVATI, MINUTI_PRIMA_DEL_PROMEMORIA, segnoFile, type NonSalvato } from "@/domain/forecast/nonSalvati";

/** Titolo della zona di caricamento dei forecast: con questo nome i file trascinati stanno nell'archivio condiviso. */
export const ZONA_FORECAST = DESTINAZIONI.forecast.zona!;
const PAGINA = DESTINAZIONI.forecast.href;

/** Indirizzo che riapre il file nella pagina del forecast (la zona di caricamento lo riprende dall'archivio). */
export const indirizzoRiprendi = (hash: string) => `${PAGINA}?${new URLSearchParams({ file: hash, zona: ZONA_FORECAST })}`;

type ConChi = NonSalvato & { daId: string };

/** Forecast trascinati nelle ultime settimane e mai salvati (due letture piccole: nomi e date, mai il contenuto). */
export async function forecastLettiNonSalvati(adesso = new Date()): Promise<ConChi[]> {
  const da = new Date(adesso.getTime() - GIORNI_NON_SALVATI * 86_400_000);
  const trascinati = await db.fileCondiviso.findMany({ where: { sezione: ZONA_FORECAST, completo: true, caricatoIl: { gte: da } }, select: { hash: true, nome: true, caricatoIl: true, caricatoDa: true, caricatoDaId: true } });
  if (!trascinati.length) return [];
  const salvati = await db.forecastFile.findMany({ where: { OR: [{ sha256: { in: trascinati.map((t) => t.hash) } }, { caricatoIl: { gte: da } }] }, select: { sha256: true, linea: true, caricatoIl: true } });
  const chi = new Map(trascinati.map((t) => [t.hash, t.caricatoDaId]));
  return forecastNonSalvati(
    trascinati.map((t) => ({ hash: t.hash, nome: t.nome, quando: t.caricatoIl.toISOString(), da: t.caricatoDa })),
    salvati.map((s) => ({ sha256: s.sha256, linea: s.linea, caricatoIl: s.caricatoIl.toISOString() })),
    adesso.toISOString(),
  ).map((f) => ({ ...f, daId: chi.get(f.hash) ?? "" }));
}

const quandoRoma = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).replace(", ", " alle ");

/**
 * Ricorda a chi ha trascinato un forecast senza salvarlo, e ai super admin, che il file è rimasto a metà (titolare
 * 18/12/2026: «lo devi ricordare a chi carica»): campanella e telefono, una volta sola per file e persona.
 * `subito` = solo questi file e solo a questa persona, senza attesa (lo chiama la pagina quando la si lascia con
 * l'anteprima aperta). Senza `subito` è il promemoria a orario (alle 14 e alle 20): tutti i file fermi da mezz'ora.
 */
export async function ricordaForecastNonSalvati(subito?: { userId: string; hash: string[] }, adesso = new Date()): Promise<number> {
  const limite = new Date(adesso.getTime() - MINUTI_PRIMA_DEL_PROMEMORIA * 60_000).toISOString();
  const fermi = (await forecastLettiNonSalvati(adesso)).filter((f) => (subito ? subito.hash.includes(f.hash) : f.quando <= limite));
  if (!fermi.length) return 0;
  const capi = subito ? [] : (await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } })).map((u) => u.id);
  let mandati = 0;
  for (const f of fermi) {
    const utenti = subito ? [subito.userId] : [...new Set([f.daId, ...capi].filter(Boolean))];
    const href = indirizzoRiprendi(f.hash);
    const gia = new Set((await db.notificaUtente.findMany({ where: { userId: { in: utenti }, href: { contains: segnoFile(f.hash) } }, select: { userId: true } })).map((n) => n.userId));
    const nuovi = utenti.filter((u) => !gia.has(u));
    if (!nuovi.length) continue;
    const quando = quandoRoma(f.quando);
    await db.notificaUtente.createMany({ data: nuovi.map((userId) => ({ userId, ...avvisoNonSalvato(f, userId === f.daId, quando), href, etichetta: "Riaprilo e salvalo", creataDa: "Controllo dei caricamenti" })) });
    const { inviaPush } = await import("@/lib/push");
    await Promise.all(nuovi.map((userId) => { const a = avvisoNonSalvato(f, userId === f.daId, quando); return inviaPush([userId], { titolo: a.titolo, testo: a.testo, url: href, tag: `forecast-${f.hash.slice(0, 12)}` }).catch(() => 0); }));
    mandati += nuovi.length;
  }
  return mandati;
}
