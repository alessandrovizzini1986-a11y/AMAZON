"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { assertCan, can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ENTITA_LAVORO, erroreMeseLavoro, LAVORO, stessaTraccia } from "@/domain/percorsi/lavori";
import { righeLavoro } from "@/lib/lavori";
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

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const meseRe = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), conteggio = z.number().int().min(0).max(100000);
const Traccia = z.object({
  mese: meseRe, finoA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), righe: conteggio, persone: conteggio, badgebox: conteggio, senzaLog: conteggio,
  controlli: z.object({ giri: z.boolean(), malattie: z.boolean(), timbrature: z.boolean(), orario: z.boolean() }).strict(),
}).strict();

/**
 * La Verifica GLS è stata fatta: una riga di registro con il mese, fino a che giorno, quante righe e quante persone da guardare e che cosa si è
 * potuto controllare (titolare 24/12/2026). Niente nomi: il controllo resta nel browser. Se l'ultima riga del mese dice già le
 * stesse cose non se ne scrive un'altra, così riaprire la pagina non riempie il registro.
 */
export async function registraVerificaGls(input: z.input<typeof Traccia>): Promise<{ nuova: boolean }> {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  const t = Traccia.parse(input), errore = erroreMeseLavoro(t.mese, oggiRoma(), "in-corso") ?? (t.finoA.startsWith(t.mese) ? null : "Il giorno non è del mese controllato.");
  if (errore) throw new Error(errore);
  const [ultima] = await righeLavoro(LAVORO.verificaGls, t.mese, 1);
  if (ultima && stessaTraccia(ultima, t)) return { nuova: false };
  await audit({ userId: user.id, action: LAVORO.verificaGls, entity: ENTITA_LAVORO, entityId: t.mese, meta: t });
  return { nuova: true };
}

/** Lo Zucchetti di GLS è stato scaricato compilato: una riga di registro con il mese, quante persone e quanti orari, senza nomi. */
export async function registraZucchettiGls(input: { mese: string; persone: number; orari: number }): Promise<{ ok: true }> {
  const user = await requireUser();
  assertCan(user, "presenze.run");
  const mese = meseRe.parse(input.mese), errore = erroreMeseLavoro(mese, oggiRoma(), "prossimo");
  if (errore) throw new Error(errore);
  await audit({ userId: user.id, action: LAVORO.zucchettiGls, entity: ENTITA_LAVORO, entityId: mese, meta: { mese, persone: conteggio.parse(input.persone), orari: conteggio.parse(input.orari) } });
  return { ok: true };
}
