"use server";

import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { STATION_CERTIFICATI, type Certificato, type TipoCertificato } from "@/domain/personale/certificati";

const TIPI: TipoCertificato[] = ["INIZIO", "CONT", "RICAD", "RICOVERO", ""];
const data = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const testo = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

/**
 * Salva i certificati letti nel browser: arrivano solo le righe delle nostre station (le altre non lasciano il computer
 * di chi carica) e qui si ricontrolla. La chiave è il numero del certificato: quelli che ci sono già non si toccano.
 */
export async function salvaCertificati(righe: Certificato[], nomeFile: string): Promise<{ ok: true; nuovi: number; gia: number } | { ok: false; errore: string }> {
  const user = await requireSuperAdmin();
  if (!Array.isArray(righe) || !righe.length) return { ok: false, errore: "Nel file non c'è nessuna riga da salvare." };
  if (righe.length > 20000) return { ok: false, errore: "Il file ha troppe righe: serve quello di un mese solo." };
  const buone: (Certificato & { file: string })[] = [];
  for (const r of righe) {
    const inizio = data(r?.inizio), numero = testo(r?.numero, 40).trim(), cf = testo(r?.cf, 16).toUpperCase();
    if (!numero || !inizio || !/^[A-Z0-9]{11,16}$/.test(cf) || !STATION_CERTIFICATI.includes(r.station)) return { ok: false, errore: "Nel file c'è una riga che non so leggere (numero, data d'inizio, codice fiscale o station): non ho salvato niente." };
    buone.push({ numero, cf, inizio, station: r.station, nome: testo(r.nome, 120), matricola: testo(r.matricola, 20), fine: data(r.fine), rilascio: data(r.rilascio), prognosiClinica: data(r.prognosiClinica), tipo: TIPI.includes(r.tipo) ? r.tipo : "", file: testo(nomeFile, 160) });
  }
  const gia = new Set((await db.certificatoMalattia.findMany({ where: { numero: { in: buone.map((b) => b.numero) } }, select: { numero: true } })).map((x) => x.numero));
  const nuove = buone.filter((b) => !gia.has(b.numero)), ril = buone.map((b) => b.rilascio ?? b.inizio).sort();
  if (nuove.length) await db.certificatoMalattia.createMany({ data: nuove, skipDuplicates: true });
  await db.certificatiImport.create({ data: { nomeFile: testo(nomeFile, 160), rilascioDa: ril[0], rilascioA: ril[ril.length - 1], righe: buone.length, nuovi: nuove.length, caricatoDa: user.name } });
  await audit({ userId: user.id, action: "certificati.import", entity: "CertificatoMalattia", meta: { file: testo(nomeFile, 160), righe: buone.length, nuovi: nuove.length, rilascioDa: ril[0], rilascioA: ril[ril.length - 1] } });
  return { ok: true, nuovi: nuove.length, gia: buone.length - nuove.length };
}

/** Quali di questi numeri di certificato il sito ha già: serve all'anteprima, prima di salvare. */
export async function certificatiGiaSalvati(numeri: string[]): Promise<string[]> {
  await requireSuperAdmin();
  if (!Array.isArray(numeri) || numeri.length > 20000) return [];
  return (await db.certificatoMalattia.findMany({ where: { numero: { in: numeri.filter((n) => typeof n === "string") } }, select: { numero: true } })).map((x) => x.numero);
}
