import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { azioniPer, SCADENZA_PROPOSTA_MS } from "@/lib/assistente/azioni";

/** Conferma o annulla una modifica proposta dall'assistente. Solo chi l'ha chiesta, entro 30 minuti, con i permessi di adesso. */
export async function POST(req: Request) {
  const user = await requireUser();
  const p = z.object({ id: z.string().min(10).max(40), scelta: z.enum(["conferma", "annulla"]) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ errore: "Richiesta non valida." }, { status: 400 });
  const x = await db.azioneAssistente.findUnique({ where: { id: p.data.id } });
  if (!x || x.userId !== user.id) return NextResponse.json({ errore: "Modifica non trovata." }, { status: 404 });
  if (x.stato !== "PROPOSTA") return NextResponse.json({ errore: `Questa modifica è già ${x.stato === "ESEGUITA" ? "stata fatta" : x.stato === "ANNULLATA" ? "stata annullata" : "andata in errore"}.` }, { status: 409 });
  // la proposta si "prende" una volta sola: due clic veloci non la eseguono due volte
  const presa = await db.azioneAssistente.updateMany({ where: { id: x.id, stato: "PROPOSTA" }, data: { stato: p.data.scelta === "annulla" ? "ANNULLATA" : "IN_CORSO", decisaIl: new Date() } });
  if (!presa.count) return NextResponse.json({ errore: "Questa modifica è già stata decisa." }, { status: 409 });
  if (p.data.scelta === "annulla") return NextResponse.json({ esito: "Annullata: non ho cambiato niente." });
  if (Date.now() - x.creataIl.getTime() > SCADENZA_PROPOSTA_MS) {
    await db.azioneAssistente.update({ where: { id: x.id }, data: { stato: "ANNULLATA", esito: "scaduta" } });
    return NextResponse.json({ errore: "La proposta è scaduta (30 minuti): chiedila di nuovo all'assistente." }, { status: 410 });
  }
  const a = azioniPer(user).find((y) => y.id === x.tipo);
  if (!a) {
    await db.azioneAssistente.update({ where: { id: x.id }, data: { stato: "ERRORE", esito: "permesso non più disponibile" } });
    return NextResponse.json({ errore: "Non hai più il permesso per questa modifica." }, { status: 403 });
  }
  try {
    const esito = await a.esegui(x.dati as Record<string, unknown>);
    await db.azioneAssistente.update({ where: { id: x.id }, data: { stato: "ESEGUITA", esito } });
    await audit({ userId: user.id, action: "assistente.modifica", entity: "AzioneAssistente", entityId: x.id, meta: { tipo: x.tipo, riassunto: x.riassunto, prima: x.prima, dopo: x.dopo } });
    return NextResponse.json({ esito: `Fatto: ${esito}` });
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 200) : "errore";
    await db.azioneAssistente.update({ where: { id: x.id }, data: { stato: "ERRORE", esito: msg } });
    return NextResponse.json({ errore: `Non sono riuscito a fare la modifica: ${msg}` }, { status: 500 });
  }
}
