"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { collegaAutomatico } from "@/lib/costoPacco/dati";
import { pianificaGiro } from "@/lib/portale-sync/pianificatore";
import { FONTI_GIRO, PAUSA_MS, richiesta, richiestaOggi, type Richiesta } from "@/lib/portale-sync/giro";
import { hashGiro, salvaLotto } from "@/lib/portale-sync/salva";
import { fattiGiro, impostazioniGiro, oggiRoma, requireGiro, stazioniGiro } from "@/lib/portale-sync/server";
import { addGiorni } from "@/lib/costo-pacco/periods";

const Stazione = z.object({ codice: z.string().min(1).max(20), serviceAreaId: z.string().max(80) });

export type PianoGiro = {
  giroId: string; oggi: string; pausaMs: number; rimandate: number;
  chiamate: { fonte: string; stazione: string; periodi: string[]; da: string; a: string; motivo: string; dataSetId?: string; richiesta: Richiesta }[];
  oggiStazioni: { stazione: string; richiesta: Richiesta }[];
};

/** Cosa scaricare in questo giro: dati mancanti o da rileggere (pianificatore del kit) + le rotte di oggi di ogni station. */
export async function pianoGiro(input: { dsp: string; stazioni: z.infer<typeof Stazione>[] }): Promise<PianoGiro> {
  const user = await requireGiro();
  const dsp = z.string().min(1).max(20).parse(input.dsp);
  const portale = z.array(Stazione).max(100).parse(input.stazioni);
  const oggi = oggiRoma();
  const [volute, fatti, { budget }] = await Promise.all([stazioniGiro(oggi), fattiGiro(), impostazioniGiro()]);
  const stazioni = portale.filter((s) => volute.includes(s.codice));
  const { chiamate, rimandate } = pianificaGiro(FONTI_GIRO, stazioni.map((s) => s.codice), fatti, oggi, budget);
  const giroId = randomUUID();
  await db.portaleImport.create({
    data: { caricatoDaId: user.id, nomeFile: `Giro portale ${oggi}`, hashFile: hashGiro(giroId), dspCodice: dsp, periodoDa: oggi, periodoA: addGiorni(oggi, -1), versioneEstrattore: `giro:${giroId}`, righeStazione: 0, righeDriver: 0, righeRotte: 0, avvisi: { chiamate: chiamate.length, rimandate } },
  });
  return {
    giroId, oggi, pausaMs: PAUSA_MS, rimandate,
    chiamate: chiamate.map((c) => ({ ...c, dataSetId: FONTI_GIRO.find((f) => f.id === c.fonte)?.parametri.dataSetId, richiesta: richiesta(c, dsp, stazioni) })),
    oggiStazioni: stazioni.map((s) => ({ stazione: s.codice, richiesta: richiestaOggi(oggi, s) })),
  };
}

/** Un lotto del giro (righe già lette dal portale nel browser): si salva come farebbe l'import del file. */
export async function salvaLottoGiro(lotto: unknown) {
  await requireGiro();
  return salvaLotto(lotto);
}

const Esito = z.object({ chiamate: z.number().int(), salvate: z.number().int(), errori: z.number().int(), righeStazione: z.number().int(), righeDriver: z.number().int(), righeRotte: z.number().int(), periodoDa: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), periodoA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fermato: z.string().max(200).nullable() });

/** Fine del giro: il caricamento risulta fatto (semafori, "caricato fino a"), i driver nuovi si collegano alle persone. */
export async function chiudiGiro(giroId: string, esito: z.infer<typeof Esito>) {
  const user = await requireGiro();
  const e = Esito.parse(esito);
  const imp = await db.portaleImport.findFirst({ where: { versioneEstrattore: `giro:${z.string().uuid().parse(giroId)}` }, select: { id: true } });
  if (imp) await db.portaleImport.update({ where: { id: imp.id }, data: { completato: !e.fermato && e.salvate > 0, nuove: e.salvate, righeStazione: e.righeStazione, righeDriver: e.righeDriver, righeRotte: e.righeRotte, periodoDa: e.periodoDa, periodoA: e.periodoA, avvisi: { chiamate: e.chiamate, errori: e.errori, fermato: e.fermato } } });
  const collegati = await collegaAutomatico().catch(() => 0);
  await audit({ userId: user.id, action: "portale.giro", entity: "PortaleImport", entityId: imp?.id ?? giroId, meta: e });
  revalidatePath("/portale-amazon"); revalidatePath("/costo-pacco"); revalidatePath("/cruscotto");
  return { collegati };
}
