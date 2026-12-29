"use server";

import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { erroreNota, numeriLetti } from "@/domain/gls/tariffa";
import { riceviParteTariffa, type EsitoTariffa } from "@/lib/gls/tariffa";

const QUI = "/gls/tariffa";
type Esito = { ok: true } | { ok: false; errore: string };

export async function caricaParteTariffa(fd: FormData): Promise<EsitoTariffa> {
  const user = await requireSuperAdmin();
  const parte = fd.get("parte"), t = (k: string) => String(fd.get(k) ?? "");
  if (!(parte instanceof Blob) || !parte.size || parte.size > 3_500_000) return { ok: false, frase: "Il file non è arrivato bene: trascinalo di nuovo." };
  const r = await riceviParteTariffa({ fileId: t("fileId") || null, sha256: t("sha256"), nome: t("nome"), categoria: t("categoria"), nota: t("nota"), dimensione: Number(t("dimensione")), n: Number(t("n")), parti: Number(t("parti")), dati: new Uint8Array(await parte.arrayBuffer()) }, user.name);
  if ("ok" in r) { await audit({ userId: user.id, action: "gls.tariffa.caricato", entity: "TariffaFile", meta: { file: t("nome"), salvato: r.ok } }); revalidatePath(QUI); }
  return r;
}

/** Toglie un file dall'elenco, o ce lo rimette. Non cancella niente. */
export async function togliFileTariffa(id: string, togli: boolean): Promise<Esito> {
  const user = await requireSuperAdmin();
  const f = await db.tariffaFile.findFirst({ where: { id: String(id), pronto: true }, select: { id: true, nome: true } });
  if (!f) return { ok: false, errore: "Questo file non c'è più." };
  // rimesso in elenco torna in vigore; se intanto ce n'è un altro con lo stesso nome, quello diventa la versione di prima
  if (!togli) await db.tariffaFile.updateMany({ where: { nome: f.nome, pronto: true, id: { not: f.id }, sostituitoIl: null, toltoIl: null }, data: { sostituitoIl: new Date() } });
  await db.tariffaFile.update({ where: { id: f.id }, data: togli ? { toltoIl: new Date() } : { toltoIl: null, sostituitoIl: null } });
  await audit({ userId: user.id, action: togli ? "gls.tariffa.tolto" : "gls.tariffa.rimesso", entity: "TariffaFile", entityId: f.id, meta: { file: f.nome } });
  revalidatePath(QUI);
  return { ok: true };
}

/** Un appunto nuovo, o la correzione di uno che c'è: quello di prima resta nel database. */
export async function salvaNotaTariffa(x: { id: string | null; titolo: string; sintesi: string; testo: string; numeri: string }): Promise<Esito> {
  const user = await requireSuperAdmin();
  const titolo = String(x?.titolo ?? "").trim(), testo = String(x?.testo ?? "").trim(), sintesi = String(x?.sintesi ?? "").trim().slice(0, 300), no = erroreNota(titolo, testo);
  if (no) return { ok: false, errore: no };
  const vecchia = x.id ? await db.tariffaNota.findFirst({ where: { id: String(x.id), toltaIl: null } }) : null;
  if (x.id && !vecchia) return { ok: false, errore: "Questo appunto è cambiato nel frattempo: ricarica la pagina." };
  const ordine = vecchia?.ordine ?? ((await db.tariffaNota.aggregate({ _max: { ordine: true } }))._max.ordine ?? 0) + 10;
  const nuova = await db.tariffaNota.create({ data: { ordine, titolo, sintesi, testo, numeri: numeriLetti(String(x?.numeri ?? "").slice(0, 4000)), scrittaDa: user.name }, select: { id: true } });
  if (vecchia) await db.tariffaNota.update({ where: { id: vecchia.id }, data: { toltaIl: new Date(), primaDi: nuova.id } });
  await audit({ userId: user.id, action: vecchia ? "gls.tariffa.nota.corretta" : "gls.tariffa.nota.nuova", entity: "TariffaNota", entityId: nuova.id });
  revalidatePath(QUI);
  return { ok: true };
}

export async function togliNotaTariffa(id: string): Promise<Esito> {
  const user = await requireSuperAdmin();
  const r = await db.tariffaNota.updateMany({ where: { id: String(id), toltaIl: null }, data: { toltaIl: new Date() } });
  if (!r.count) return { ok: false, errore: "Questo appunto non c'è più." };
  await audit({ userId: user.id, action: "gls.tariffa.nota.tolta", entity: "TariffaNota", entityId: String(id) });
  revalidatePath(QUI);
  return { ok: true };
}
