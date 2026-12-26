"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { anteprimaMandato, importaMandato, salvaLogMezzi, type AnteprimaMandato, type EsitoImport } from "@/lib/gls/mandati";
import { cercaPenaliGls } from "@/lib/gls/penali";
import { targaPulita, type MezzoGiorno } from "@/domain/gls/rotte";

async function chiCarica() {
  const user = await requireUser();
  if (!can(user, "costi.run")) throw new Error("Non hai il permesso di caricare i mandati.");
  return user;
}
const giornoOk = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Prima di salvare: il file c'è già? Quali giorni sono nuovi, quali si sostituiscono, quali non si toccano. Non scrive niente. */
export async function anteprimaDelMandato(sha256: string, giorni: string[], periodoAl: string): Promise<AnteprimaMandato> {
  await chiCarica();
  if (!/^[0-9a-f]{64}$/.test(sha256) || !giornoOk(periodoAl) || !Array.isArray(giorni) || giorni.length > 400 || !giorni.every(giornoOk)) throw new Error("Anteprima non valida.");
  return anteprimaMandato(sha256, giorni, periodoAl);
}

/**
 * Salva un mandato: il file arriva intero e il sito lo rilegge e lo ricontrolla da capo (i controlli fatti nel browser
 * servono solo all'anteprima). Un file che non passa i controlli non scrive nessun dato: resta registrato come errore.
 */
export async function salvaMandato(dati: FormData): Promise<EsitoImport> {
  const user = await chiCarica();
  const file = dati.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 8_000_000) return { esito: "ERRORE", errori: ["Il file non è arrivato, o è troppo grande per essere un mandato."] };
  const r = await importaMandato(new Uint8Array(await file.arrayBuffer()), file.name, user.name);
  await audit({ userId: user.id, action: r.esito === "OK" ? "gls.mandato.import" : r.esito === "ERRORE" ? "gls.mandato.errore" : "gls.mandato.gia", entity: "MandatoFile", meta: r.esito === "OK" ? { file: file.name, dal: r.periodoDal, al: r.periodoAl, righe: r.righe, nuovi: r.nuovi.length, sostituiti: r.sostituiti.length, saltati: r.saltati.length } : r.esito === "ERRORE" ? { file: file.name, errori: r.errori.slice(0, 5) } : { file: file.name } });
  if (r.esito === "OK") { after(() => cercaPenaliGls().catch((e) => console.error("[penali GLS]", e))); revalidatePath("/costi/gls/mandati"); revalidatePath("/conto-economico/rotta"); }
  return r;
}

/** Salva il furgone di ogni PDA giorno per giorno, letto nel browser dal «GLS Log Giornaliero»: arrivano solo giorno, PDA e targa. */
export async function salvaLog(righe: MezzoGiorno[], nomeFile: string): Promise<{ ok: true; giorni: number; righe: number } | { ok: false; errore: string }> {
  const user = await chiCarica();
  if (!Array.isArray(righe) || !righe.length) return { ok: false, errore: "Nessuna riga da salvare." };
  if (righe.length > 60_000) return { ok: false, errore: "Troppe righe in un file solo." };
  const buone: MezzoGiorno[] = [];
  for (const r of righe) {
    const targa = targaPulita(r?.targa);
    if (!giornoOk(r?.giorno) || !Number.isInteger(r?.pda) || r.pda <= 0 || r.pda > 99999 || !targa) return { ok: false, errore: "Nel file c'è una riga che non so leggere (giorno, PDA o targa): non ho salvato niente." };
    buone.push({ giorno: r.giorno, pda: r.pda, targa });
  }
  const x = await salvaLogMezzi(buone);
  await audit({ userId: user.id, action: "gls.logmezzi.import", entity: "GlsMezzoGiorno", meta: { file: String(nomeFile).slice(0, 160), ...x } });
  revalidatePath("/costi/gls/mandati"); revalidatePath("/conto-economico/rotta");
  return { ok: true, ...x };
}
