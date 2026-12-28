"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { allegatiNonValidi, MAX_AL_GIORNO, TIPI_MESSAGGIO, titoloMessaggio, type TipoMessaggio } from "@/domain/segnala";
import { NOME_RUOLO } from "@/domain/ruoli";

export type EsitoMessaggio = { ok: true; numero: number } | { ok: false; errore: string };

/**
 * Una richiesta di modifica scritta a mano, senza assistente: quello che si scrive è quello che arriva. Diventa una richiesta di modifica
 * «da approvare», con gli allegati così come sono; il titolare la vede in /richieste e riceve un avviso.
 */
export async function inviaMessaggio(fd: FormData): Promise<EsitoMessaggio> {
  const user = await requireUser();
  if (!can(user, "segnala.invia")) return { ok: false, errore: "Non hai il permesso di scrivere da qui." };
  const tipo = z.enum(Object.keys(TIPI_MESSAGGIO) as [TipoMessaggio, ...TipoMessaggio[]]).safeParse(fd.get("tipo"));
  const testo = String(fd.get("testo") ?? "").trim();
  if (!tipo.success) return { ok: false, errore: "Scegli di cosa si tratta." };
  if (testo.length < 10) return { ok: false, errore: "Scrivi almeno una frase: cosa stavi facendo e cosa è successo." };
  if (testo.length > 6000) return { ok: false, errore: "La richiesta è troppo lunga: al massimo 6.000 caratteri." };
  const da = String(fd.get("da") ?? "");
  const pagina = /^\/[a-z0-9\-/]{1,80}$/i.test(da) ? da : "/segnala";
  const file = fd.getAll("allegati").filter((f): f is File => f instanceof File && f.size > 0);
  const no = allegatiNonValidi(file.map((f) => ({ name: f.name, size: f.size })));
  if (no) return { ok: false, errore: no };
  const daIeri = await db.richiestaSviluppo.count({ where: { creatoDaId: user.id, creatoIl: { gt: new Date(Date.now() - 24 * 3600 * 1000) } } });
  if (daIeri >= MAX_AL_GIORNO) return { ok: false, errore: "Hai già mandato molte richieste oggi: aspetta la risposta, o riprova domani." };

  const allegati = await Promise.all(file.map(async (f) => ({ nome: f.name.slice(0, 200), tipo: (f.type || "application/octet-stream").slice(0, 100), dati: Buffer.from(await f.arrayBuffer()) })));
  const chi = `${user.name} (${NOME_RUOLO[user.role] ?? user.role}${user.stazioni?.length ? ` ${user.stazioni.join(", ")}` : ""})`;
  const r = await db.richiestaSviluppo.create({
    data: { titolo: titoloMessaggio(tipo.data, testo).slice(0, 200), descrizione: `${TIPI_MESSAGGIO[tipo.data]}. L'ha scritto ${chi}, senza l'assistente.\n\n${testo}`, pagina, creatoDaId: user.id, creatoDa: user.name, stato: "DA_APPROVARE", allegati: { create: allegati } },
    select: { numero: true },
  });
  await audit({ userId: user.id, action: "richiesta.messaggio", entity: "RichiestaSviluppo", entityId: String(r.numero), meta: { tipo: tipo.data, allegati: allegati.length, pagina } });
  try {
    const capi = await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } });
    await db.notificaUtente.createMany({ data: capi.map((c) => ({ userId: c.id, creataDa: user.name, titolo: `Richiesta n. ${r.numero} da ${user.name}`, testo: `${TIPI_MESSAGGIO[tipo.data]}: ${testo.replace(/\s+/g, " ").slice(0, 160)}${testo.length > 160 ? "…" : ""}${allegati.length ? ` (${allegati.length} ${allegati.length === 1 ? "allegato" : "allegati"})` : ""}`, href: "/richieste", etichetta: "Leggi e rispondi" })) });
  } catch { /* l'avviso è in più: il messaggio è comunque in /richieste */ }
  revalidatePath("/segnala");
  return { ok: true, numero: r.numero };
}
