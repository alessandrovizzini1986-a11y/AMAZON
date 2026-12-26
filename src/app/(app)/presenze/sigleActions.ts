"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSuperAdmin, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { accessoScrittura } from "@/lib/presenze/accesso";
import { eSigla, sigla as pulisci, type StatoSigla } from "@/domain/presenze/sigle";

/**
 * Sigle della riga RIPOSO che il sito non conosce (richiesta n. 9 del sito). Chi fa la verifica dice cosa vuol dire una
 * sigla; il titolare approva; solo dopo la sigla entra tra quelle che il controllo usa (PresenzeGiustificativo).
 */
export type SiglaVista = { sigla: string; significato: string; giustifica: boolean; stato: StatoSigla; propostaDa: string; nota: string | null };

const vista = (r: { sigla: string; significato: string; giustifica: boolean; stato: string; propostaDa: string; nota: string | null }): SiglaVista =>
  ({ sigla: r.sigla, significato: r.significato, giustifica: r.giustifica, stato: r.stato as StatoSigla, propostaDa: r.propostaDa, nota: r.nota });

async function chiVerifica() {
  const user = await requireUser();
  if (!accessoScrittura(user)) throw new Error("Permesso negato");
  return user;
}

/** A che punto sono le sigle trovate da un controllo: già spiegate, approvate, rifiutate. */
export async function statoSigle(sigle: string[]): Promise<SiglaVista[]> {
  await chiVerifica();
  const xs = z.array(z.string().max(40)).max(200).parse(sigle).map(pulisci).filter(Boolean);
  if (!xs.length) return [];
  return (await db.presenzeSigla.findMany({ where: { sigla: { in: xs } } })).map(vista);
}

const proposta = z.object({
  sigla: z.string().min(1).max(40),
  significato: z.string().trim().min(3, "Scrivi cosa vuol dire, con almeno una parola").max(200),
  giustifica: z.boolean(),
  esempi: z.array(z.object({ station: z.string().max(8), giorno: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), cella: z.string().max(40) })).max(3),
});

/** Chi fa la verifica spiega una sigla (un rifiuto con la sua ragione torna come `errore`: lanciato, il testo non arriva al browser): resta «da approvare» finché il titolare non decide. Una sigla già spiegata non si riscrive. */
export async function proponiSigla(input: z.input<typeof proposta>): Promise<SiglaVista | { errore: string }> {
  const user = await chiVerifica();
  const letta = proposta.safeParse(input);
  if (!letta.success) return { errore: "Scrivi cosa vuol dire la sigla, con almeno una parola." };
  const p = letta.data;
  const s = pulisci(p.sigla);
  if (!s || !eSigla(s)) return { errore: "Questa non sembra una sigla." };
  const gia = await db.presenzeSigla.findUnique({ where: { sigla: s } });
  if (gia) return vista(gia);
  // una sigla che il sito conosce già non si propone
  if (await db.presenzeGiustificativo.findUnique({ where: { codice: s }, select: { codice: true } })) return { errore: "Il sito conosce già questa sigla: rifai la verifica." };
  const r = await db.presenzeSigla.create({ data: { sigla: s, significato: p.significato, giustifica: p.giustifica, esempi: p.esempi, propostaDaId: user.id, propostaDa: user.name } });
  await audit({ userId: user.id, action: "presenze.sigla.proposta", entity: "PresenzeSigla", entityId: s, meta: { significato: p.significato, giustifica: p.giustifica } });
  try {
    const capi = await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } });
    await db.notificaUtente.createMany({ data: capi.map((c) => ({ userId: c.id, creataDa: user.name, titolo: `Sigla nuova nei tracking da approvare: ${s}`, testo: `${user.name} dice che «${s}» vuol dire: ${p.significato}. ${p.giustifica ? "Spiega una giornata di lavoro senza rotta." : "Non spiega una giornata senza rotta."} Finché non decidi il sito non la usa.`, href: "/presenze/configurazione#sigle", etichetta: "Approva o rifiuta" })) });
  } catch { /* l'avviso è in più: la sigla resta in elenco in Presenze Amazon → Impostazioni delle presenze */ }
  return vista(r);
}

const decisione = z.object({
  sigla: z.string().min(1).max(40),
  esito: z.enum(["GIUSTIFICA", "NON_GIUSTIFICA", "RIFIUTA"]),
  significato: z.string().trim().max(200).optional(),
  nota: z.string().trim().max(300).optional(),
});

/**
 * Il titolare decide: «giustifica» (la giornata non va più tra gli errori), «la conosco ma non giustifica» (non si chiede
 * più, l'errore resta), oppure la rifiuta con il motivo (va corretta nel file). Vale dal controllo successivo.
 */
export async function decidiSigla(input: z.input<typeof decisione>): Promise<{ errore?: string }> {
  const user = await requireSuperAdmin();
  const d = decisione.parse(input);
  const s = pulisci(d.sigla);
  const r = await db.presenzeSigla.findUnique({ where: { sigla: s } });
  if (!r) return { errore: "Questa sigla non c'è più: ricarica la pagina." };
  const significato = d.significato || r.significato;
  const approvata = d.esito !== "RIFIUTA";
  // nel frattempo qualcuno l'ha aggiunta a mano tra i giustificativi: «non giustifica» la spegnerebbe senza dirlo
  if (d.esito === "NON_GIUSTIFICA") {
    const gia = await db.presenzeGiustificativo.findUnique({ where: { codice: s }, select: { attivo: true, giustifica: true } });
    if (gia?.attivo && gia.giustifica) return { errore: `«${s}» è già tra le sigle che giustificano, qui sotto: toglila da lì, poi decidi.` };
  }
  await db.$transaction([
    db.presenzeSigla.update({ where: { sigla: s }, data: { stato: approvata ? "APPROVATA" : "RIFIUTATA", significato, giustifica: d.esito === "GIUSTIFICA", decisaDa: user.name, decisaIl: new Date(), nota: d.nota || null } }),
    ...(approvata ? [db.presenzeGiustificativo.upsert({ where: { codice: s }, create: { codice: s, descrizione: significato.slice(0, 100), attivo: true, giustifica: d.esito === "GIUSTIFICA" }, update: { descrizione: significato.slice(0, 100), attivo: true, giustifica: d.esito === "GIUSTIFICA" } })] : []),
    db.notificaUtente.create({ data: { userId: r.propostaDaId, creataDa: user.name,
      titolo: approvata ? `Sigla «${s}» approvata` : `Sigla «${s}» non approvata`,
      testo: d.esito === "GIUSTIFICA" ? `Dalla prossima verifica «${s}» (${significato}) giustifica la giornata.` : d.esito === "NON_GIUSTIFICA" ? `Dalla prossima verifica il sito conosce «${s}» (${significato}), ma non giustifica una giornata senza rotta: l'errore resta.${d.nota ? ` Nota: ${d.nota}` : ""}` : `«${s}» non va usata nei tracking${d.nota ? `: ${d.nota}` : "."}` } }),
  ]);
  await audit({ userId: user.id, action: "presenze.sigla.decisa", entity: "PresenzeSigla", entityId: s, meta: { esito: d.esito, significato, nota: d.nota ?? null } });
  revalidatePath("/presenze/configurazione");
  return {};
}
