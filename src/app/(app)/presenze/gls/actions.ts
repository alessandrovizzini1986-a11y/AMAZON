"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { copertura, estremiMese, type Certificato, type TipoCertificato } from "@/domain/personale/certificati";
import { controlloGiorni, GIORNI_VALIDI, statoCertificato, type StatoCertificato } from "@/domain/personale/malattiaTracking";
import { richiesteMalattiaGls, STATION_GLS, type EsitoMalattiaGls } from "@/domain/gls/malattia";

const Input = z.object({
  mese: z.string().regex(/^\d{4}-\d{2}$/),
  finoA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  persone: z.array(z.object({ cf: z.string().regex(/^[A-Z0-9]{16}$/), nome: z.string().max(120), matricola: z.string().max(40), giorni: z.string().regex(GIORNI_VALIDI) }).strict()).max(1500),
  /** giorni in cui il file presenze dice malattia e il log dà la persona in giro: di questi il sito dice se il certificato c'è */
  inGiro: z.array(z.object({ cf: z.string().regex(/^[A-Z0-9]{16}$/), giorno: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict()).max(2000).default([]),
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
  const { mese, finoA, persone, inGiro } = Input.parse(input);
  const { primo, ultimo } = estremiMese(mese);
  const [cert, imp] = await Promise.all([
    persone.length ? db.certificatoMalattia.findMany({ where: { cf: { in: persone.map((p) => p.cf) }, inizio: { lte: ultimo }, OR: [{ fine: { gte: primo } }, { fine: null, inizio: { gte: primo } }] } }) : [],
    db.certificatiImport.findMany({ select: { rilascioDa: true, rilascioA: true } }),
  ]);
  const certificati: Certificato[] = cert.map((c) => ({ numero: c.numero, cf: c.cf, nome: c.nome, matricola: c.matricola, station: c.station, inizio: c.inizio, fine: c.fine, rilascio: c.rilascio, prognosiClinica: c.prognosiClinica, tipo: c.tipo as TipoCertificato }));
  const reg = copertura(imp.map((f) => ({ da: f.rilascioDa, a: f.rilascioA })));
  const c = controlloGiorni(mese, [{ station: STATION_GLS, finoAl: finoA, senzaCf: 0, persone }], certificati, reg);
  // «malattia nel file, ma era in giro»: la riga la fa il browser; qui solo lo stato del certificato di quei giorni (e solo
  // se nel file mandato quel giorno è davvero malattia). I giorni senza certificato detti lì non si ripetono sotto
  const giro = inGiro.flatMap((x) => { const stato: StatoCertificato | null = statoCertificato(c, x.cf, x.giorno); return stato ? [{ cf: x.cf, giorno: x.giorno, stato }] : []; });
  const salta = new Set(giro.filter((x) => x.stato === "senza").map((x) => `${x.cf}|${x.giorno}`));
  return {
    giro, righe: richiesteMalattiaGls(c, "SIC", salta), persone: persone.length, conMalattia: c.copertura.conMalattia,
    certificatiFinoAl: reg.finoAl, giudicatoFinoAl: c.copertura.giudicatoFinoAl, nonGiudicabili: c.copertura.nonGiudicabili,
  };
}
