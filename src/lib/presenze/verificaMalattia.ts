import "server-only";
import { db } from "@/lib/db";
import { controlloGiorniMese } from "@/lib/personale/certificati";
import { conCertificatoAmazon, richiesteMalattia, type EsitoMalattia } from "@/domain/presenze/verificaMalattia";
import type { Richiesta } from "@/domain/presenze/verifica";

/**
 * Le righe di malattia della Verifica tracking per un mese e alcune station: tracking dei dipendenti (i giorni che il
 * browser manda a ogni controllo, `TrackingGiorni`) contro i certificati. Stesso confronto della pagina dei certificati
 * (`controlloGiorniMese`): nessun conto nuovo. Al browser tornano solo le righe, mai i certificati.
 */
export async function richiesteMalattiaMese<T extends { chiave: string; station: string; tipo: string; rif: string; testo: string; breve: string }>(mese: string, stations: readonly string[], finoA: string, trovate: readonly T[] = []): Promise<{ richieste: Richiesta[]; esito: EsitoMalattia; trovate: T[] }> {
  const [c, arrivati] = await Promise.all([controlloGiorniMese(mese), certificatiFinoAl()]);
  const conGiorni = new Set((c?.copertura.station ?? []).map((s) => s.station));
  const senzaGiorni = stations.filter((s) => !conGiorni.has(s));
  // le righe «malattia nel tracking, ma ha consegnato su Amazon» arrivano dal browser: qui prendono la frase sul certificato
  const amazon = conCertificatoAmazon(c, trovate, stations.filter((s) => conGiorni.has(s)));
  const richieste = c ? richiesteMalattia(c, { stations: stations.filter((s) => conGiorni.has(s)), finoA, salta: amazon.giaDetti }) : [];
  return { richieste, esito: { righe: richieste.length, giudicatoFinoAl: c?.copertura.giudicatoFinoAl ?? null, certificatiFinoAl: arrivati, senzaGiorni, conGiorni: stations.length - senzaGiorni.length }, trovate: amazon.trovate };
}

/**
 * I codici fiscali dei dipendenti che il sito conosce in quelle station: organico HR (ultime tre versioni) e tracking
 * salvati dall'ufficio a Fine mese (ultimi mesi). Serve quando i giorni del tracking li manda un operations: il sito
 * accetta solo le persone delle sue station, così nessuno può chiedere dei certificati di qualcun altro.
 */
export async function cfDelleStation(stations: readonly string[]): Promise<Set<string>> {
  if (!stations.length) return new Set();
  const versioni = (await db.organicoPersona.groupBy({ by: ["versione"], orderBy: { versione: "desc" }, take: 3 })).map((v) => v.versione);
  const mesi = (await db.trackingPersonaMese.groupBy({ by: ["mese"], where: { gruppo: "SIC" }, orderBy: { mese: "desc" }, take: 3 })).map((m) => m.mese);
  const [organico, tracking] = await Promise.all([
    versioni.length ? db.organicoPersona.findMany({ where: { versione: { in: versioni }, station: { in: [...stations] } }, select: { cf: true } }) : [],
    mesi.length ? db.trackingPersonaMese.findMany({ where: { mese: { in: mesi }, gruppo: "SIC", station: { in: [...stations] }, cf: { not: "" } }, select: { cf: true } }) : [],
  ]);
  return new Set([...organico, ...tracking].map((x) => x.cf.trim().toUpperCase()).filter(Boolean));
}

/**
 * Fino a che giorno di rilascio il sito ha i certificati di malattia (titolare 22/12/2026: «indicami sempre fino a che
 * giorno arrivano le malattie, settimanalmente caricherò un file nuovo»). È solo una data: la vede chiunque apra la Verifica.
 */
export async function certificatiFinoAl(): Promise<string | null> {
  try { return (await db.certificatiImport.aggregate({ _max: { rilascioA: true } }))._max.rilascioA ?? null; } catch { return null; }
}
