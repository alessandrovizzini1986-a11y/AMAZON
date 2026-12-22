"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { copertura, estremiMese, type Certificato, type TipoCertificato } from "@/domain/personale/certificati";
import { controlloGiorni, GIORNI_VALIDI } from "@/domain/personale/malattiaTracking";
import { richiesteMalattiaGls, STATION_GLS, type EsitoMalattiaGls } from "@/domain/gls/malattia";

const Input = z.object({
  mese: z.string().regex(/^\d{4}-\d{2}$/),
  finoA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  persone: z.array(z.object({ cf: z.string().regex(/^[A-Z0-9]{16}$/), nome: z.string().max(120), matricola: z.string().max(40), giorni: z.string().regex(GIORNI_VALIDI) }).strict()).max(1500),
}).strict();

/**
 * Malattia in GLS: i giorni del file presenze (una lettera per persona e giorno, letti nel browser: il file resta lì)
 * contro i certificati di malattia. Stesso confronto di Amazon (`controlloGiorni`). Tornano solo le righe da guardare e
 * fino a che giorno arrivano i certificati: i certificati non lasciano il sito. Solo per chi fa i controlli delle presenze
 * (per gli altri null, e il riquadro lo dice).
 */
export async function malattieGls(input: z.input<typeof Input>): Promise<EsitoMalattiaGls | null> {
  const user = await requireUser();
  if (!can(user, "presenze.run")) return null;
  const { mese, finoA, persone } = Input.parse(input);
  const { primo, ultimo } = estremiMese(mese);
  const [cert, imp] = await Promise.all([
    persone.length ? db.certificatoMalattia.findMany({ where: { cf: { in: persone.map((p) => p.cf) }, inizio: { lte: ultimo }, OR: [{ fine: { gte: primo } }, { fine: null, inizio: { gte: primo } }] } }) : [],
    db.certificatiImport.findMany({ select: { rilascioDa: true, rilascioA: true } }),
  ]);
  const certificati: Certificato[] = cert.map((c) => ({ numero: c.numero, cf: c.cf, nome: c.nome, matricola: c.matricola, station: c.station, inizio: c.inizio, fine: c.fine, rilascio: c.rilascio, prognosiClinica: c.prognosiClinica, tipo: c.tipo as TipoCertificato }));
  const reg = copertura(imp.map((f) => ({ da: f.rilascioDa, a: f.rilascioA })));
  const c = controlloGiorni(mese, [{ station: STATION_GLS, finoAl: finoA, senzaCf: 0, persone }], certificati, reg);
  return {
    righe: richiesteMalattiaGls(c), persone: persone.length, conMalattia: c.copertura.conMalattia,
    certificatiFinoAl: reg.finoAl, giudicatoFinoAl: c.copertura.giudicatoFinoAl, nonGiudicabili: c.copertura.nonGiudicabili,
  };
}
