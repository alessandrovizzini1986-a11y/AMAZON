"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { firmaEsito, perStation, type CessatoRiga, type FatturaRiga, type ListaRiga } from "@/domain/flotta/riconcilia";
import { applicaEsito, applicaStime, calcola, controlli, stimeCanoni } from "@/lib/flotta/aggiorna";

// righe già pulite dai lettori nel browser: qui si controlla solo la forma
const dati = z.object({
  lista: z.array(z.object({ targa: z.string().min(2).max(12), station: z.string().max(10) }).passthrough()).min(1).max(5000),
  cessati: z.array(z.object({ targa: z.string().max(12) }).passthrough()).max(20000),
  fatture: z.array(z.object({ targa: z.string().max(12), fornitore: z.enum(["ALD", "ARVAL", "AVIS", "EUROPCAR", "HERTZ", "NOLEGGIARE"]) }).passthrough()).max(60000),
  preferisciSito: z.boolean(),
  fonte: z.string().max(400),
});
type Dati = z.infer<typeof dati>;
const pulisci = (d: Dati) => ({ lista: d.lista as unknown as ListaRiga[], cessati: d.cessati as unknown as CessatoRiga[], fatture: d.fatture as unknown as FatturaRiga[], preferisciSito: d.preferisciSito });

const MAX = 300;
/** Anteprima: cosa cambierebbe sul sito, senza scrivere niente. */
export async function anteprimaFlotta(input: Dati) {
  const user = await requireUser();
  assertCan(user, "import.run");
  const d = pulisci(dati.parse(input));
  const { esito: e, sito, senzaStation } = await calcola(d);
  const anomalie: Record<string, number> = {};
  for (const a of e.anomalie) anomalie[a.tipo] = (anomalie[a.tipo] ?? 0) + 1;
  return {
    firma: firmaEsito(e), senzaStation, prima: perStation(sito),
    conteggi: { lista: d.lista.length, cessati: d.cessati.length, fatture: d.fatture.length, crea: e.crea.length, riattiva: e.riattiva.length, aggiorna: e.aggiorna.length, dismetti: e.dismetti.length, daVerificare: e.daVerificare.length },
    crea: e.crea.slice(0, MAX).map((c) => ({ targa: c.lista.targa, station: c.lista.station, stato: c.lista.stato, societa: c.lista.societa, modello: `${c.lista.marca} ${c.lista.modello}`.trim(), inizio: c.lista.inizio, canone: c.canone, fonte: c.fonteCanone })),
    riattiva: e.riattiva.slice(0, MAX).map((r) => ({ targa: r.lista.targa, station: r.lista.station, cambi: r.cambi.map((c) => `${c.campo}: ${c.prima ?? "—"} → ${c.dopo ?? "—"}`).join("; ") })),
    aggiorna: e.aggiorna.slice(0, MAX).map((a) => ({ targa: a.veicolo.targa, station: a.veicolo.station, cambi: a.cambi.map((c) => `${c.campo}: ${c.prima ?? "—"} → ${c.dopo ?? "—"}`).join("; ") })),
    dismetti: e.dismetti.map((x) => ({ targa: x.veicolo.targa, station: x.veicolo.station, stato: x.veicolo.stato, societa: x.veicolo.leasingCompany, fine: x.cessato.fine })),
    daVerificare: e.daVerificare.map((x) => ({ targa: x.veicolo.targa, station: x.veicolo.station, stato: x.veicolo.stato, motivo: x.motivo })),
    anomalie, dettaglioAnomalie: e.anomalie.slice(0, 500),
  };
}
export type AnteprimaFlotta = Awaited<ReturnType<typeof anteprimaFlotta>>;

/** Applica: ricalcola sul sito di adesso e scrive solo se coincide con l'anteprima vista. */
export async function applicaFlotta(input: Dati, firma: string) {
  const user = await requireUser();
  assertCan(user, "import.run");
  const parsed = dati.parse(input);
  const d = pulisci(parsed);
  const { esito, senzaStation } = await calcola(d);
  if (senzaStation.length) return { errore: `Queste station non sono sul sito: ${senzaStation.join(", ")}. Non ho aggiornato niente: dillo al titolare.` };
  if (firmaEsito(esito) !== firma) return { errore: "Nel frattempo i dati del sito sono cambiati: non ho aggiornato niente. Premi di nuovo «Guarda cosa cambia»." };
  const { nomi } = await applicaEsito(esito, user.id, parsed.fonte);
  revalidatePath("/vehicles", "layout"); revalidatePath("/dashboard");
  return { nomi, controlli: await controlli(d.lista), stime: await stimeCanoni() };
}

const stime = z.array(z.object({ targa: z.string().max(12), canone: z.number().positive().max(10000), base: z.string().max(200) })).max(2000);
/** Scrive i canoni stimati scelti (solo sugli attivi ancora senza canone). */
export async function salvaCanoniStimati(input: z.infer<typeof stime>) {
  const user = await requireUser();
  assertCan(user, "import.run");
  const s = stime.parse(input);
  await applicaStime(s, user.id);
  revalidatePath("/vehicles", "layout");
  return { salvati: s.length, controlli: null };
}

/** Stime correnti (per rivederle senza rifare l'aggiornamento). */
export async function stimeAttuali(tariffe: Record<string, number>) {
  const user = await requireUser();
  assertCan(user, "import.run");
  return stimeCanoni(z.record(z.string().max(40), z.number().positive().max(10000)).parse(tariffe));
}

const rigaFattura = z.object({ fornitore: z.string().max(40), fattura: z.string().max(40), targa: z.string().min(2).max(12), appalto: z.enum(["AMAZON", "GLS", "ALTRO"]), importo: z.number().finite(), ds: z.string().max(10).nullable() });

/**
 * Fattura del mese di un noleggiatore come costo vero: salva le righe con la station del furgone (o la DS scritta in
 * fattura) e mette il totale fatturato nella Situazione per station (FlottaCostoMese, fonte FATTURA).
 * Sostituisce una fattura già caricata per lo stesso mese e noleggiatore.
 */
export async function salvaFatturaNoleggio(input: { mese: string; righe: z.infer<typeof rigaFattura>[]; file: string }) {
  const user = await requireUser();
  assertCan(user, "import.run");
  const mese = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).parse(input.mese);
  const righe = z.array(rigaFattura).min(1).max(5000).parse(input.righe);
  const fornitore = righe[0].fornitore;
  const veicoli = await db.vehicle.findMany({ where: { targa: { in: [...new Set(righe.map((r) => r.targa))] } }, select: { targa: true, stato: true, station: { select: { code: true } } } });
  // stessa targa più volte (vecchio e nuovo record): vale quella non dismessa
  const st = new Map<string, string>();
  for (const v of veicoli.sort((a, b) => Number(a.stato !== "DISMESSO") - Number(b.stato !== "DISMESSO"))) st.set(v.targa.replace(/[\s-]/g, "").toUpperCase(), v.station.code);
  const dati = righe.map((r) => ({ mese, fornitore, fattura: r.fattura, targa: r.targa, appalto: r.appalto, station: r.appalto === "ALTRO" ? null : st.get(r.targa) ?? r.ds, importo: r.importo }));
  const somma = (a: string) => { const x = dati.filter((d) => d.appalto === a); return { canone: Math.round(x.reduce((t, d) => t + d.importo, 0) * 100) / 100, mezzi: new Set(x.filter((d) => d.importo > 0).map((d) => d.targa)).size }; };
  await db.$transaction([
    db.noleggioFatturaRiga.deleteMany({ where: { mese, fornitore } }),
    db.noleggioFatturaRiga.createMany({ data: dati }),
    ...(["AMAZON", "GLS"] as const).filter((a) => dati.some((d) => d.appalto === a)).map((a) => db.flottaCostoMese.upsert({
      where: { mese_appalto_compagnia: { mese, appalto: a, compagnia: fornitore } },
      create: { mese, appalto: a, compagnia: fornitore, ...somma(a), stimati: 0, fonte: "FATTURA" },
      update: { ...somma(a), stimati: 0, fonte: "FATTURA", aggiornatoIl: new Date() },
    })),
  ]);
  await audit({ userId: user.id, action: "flotta.fattura.mese", entity: "NoleggioFatturaRiga", meta: { mese, fornitore, file: z.string().max(300).parse(input.file), righe: dati.length } });
  revalidatePath("/vehicles", "layout"); revalidatePath("/dashboard"); revalidatePath("/cruscotto"); revalidatePath("/conto-economico"); revalidateTag("cruscotto");
  const nonNostre = dati.filter((d) => d.appalto !== "ALTRO" && !d.station);
  return { amazon: somma("AMAZON"), gls: somma("GLS"), altri: Math.round(dati.filter((d) => d.appalto === "ALTRO").reduce((t, d) => t + d.importo, 0)), nonNostre: nonNostre.map((d) => d.targa) };
}

/** La fattura Europcar con cui confrontare una nuova prima di salvarla: lo stesso mese se c'è già, se no l'ultimo prima (somme per cliente). */
export async function fatturaNoleggioPrima(input: { mese: string }): Promise<{ mese: string; stesso: boolean; perAppalto: Record<string, number>; targhe: Record<string, number> } | null> {
  const user = await requireUser();
  assertCan(user, "import.run");
  const mese = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).parse(input.mese);
  const rif = (await db.noleggioFatturaRiga.findFirst({ where: { fornitore: "Europcar", mese: { lte: mese } }, orderBy: { mese: "desc" }, select: { mese: true } }))?.mese;
  if (!rif) return null;
  const g = await db.noleggioFatturaRiga.groupBy({ by: ["appalto"], where: { fornitore: "Europcar", mese: rif }, _sum: { importo: true } });
  const t = await db.noleggioFatturaRiga.groupBy({ by: ["appalto", "targa"], where: { fornitore: "Europcar", mese: rif } });
  const targhe: Record<string, number> = {};
  for (const x of t) targhe[x.appalto] = (targhe[x.appalto] ?? 0) + 1;
  return { mese: rif, stesso: rif === mese, perAppalto: Object.fromEntries(g.map((x) => [x.appalto, Math.round(Number(x._sum.importo ?? 0) * 100) / 100])), targhe };
}
