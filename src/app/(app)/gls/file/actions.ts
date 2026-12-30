"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { confermaFileGls, giaCaricatiGls, requireFileGls, riceviParteGls, segnaAssentiGls } from "@/lib/gls/file";
import { aggiornaPenaliDaStampe, cercaPenaliGls } from "@/lib/gls/penali";
import { rivediDopo, rivediDopoFile } from "@/lib/gls/righeAperte";
import { registraSosteRecenti } from "@/lib/telematica/soste";
import { registraEsagoniRecenti } from "@/lib/gls/mappaZone";
import { giorniCaricati } from "@/lib/gls/mandati";
import type { Verdetto } from "@/domain/gls/fileGls";

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
/** Il log dice chi guidava: a risposta già data si rifanno le soste del giro e la mappa delle zone degli ultimi giorni. Se non riesce ci pensa la notte. */
const cercaSoste = () => after(async () => { await registraSosteRecenti(oggiRoma()).catch(() => 0); await registraEsagoniRecenti().catch(() => 0); });

/** Prima di caricare: quali di questi file (dal loro sha256) il sito ha già. Non scrive niente. */
export async function fileGiaCaricati(hash: string[]): Promise<string[]> {
  await requireFileGls();
  if (!Array.isArray(hash) || hash.length > 2000) throw new Error("Troppi file insieme: caricane al massimo 2.000 per volta.");
  return giaCaricatiGls(hash.map(String));
}

/** Prima di caricare dei mandati: quali di questi giorni ci sono già, e fin dove arrivava il file da cui vengono. Non scrive niente. */
export async function giorniMandatiNelSito(giorni: string[]): Promise<[string, string][]> {
  await requireFileGls();
  if (!Array.isArray(giorni) || giorni.length > 4000 || !giorni.every((g) => typeof g === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g))) throw new Error("Giorni non validi.");
  return [...(await giorniCaricati(giorni))];
}

/**
 * Una parte di un file (compresso). All'ultima il sito rimette insieme il file, lo riconosce dal contenuto, lo rilegge, lo
 * controlla e lo salva: quello che il browser ha capito del file non conta. Ritorna l'id per le parti dopo, o il verdetto.
 */
export async function caricaParteGls(dati: FormData): Promise<{ fileId: string } | Verdetto> {
  const user = await requireFileGls();
  const parte = dati.get("parte");
  if (!(parte instanceof Blob) || parte.size === 0 || parte.size > 3_500_000) throw new Error("La parte del file non è arrivata.");
  const num = (k: string) => Number(dati.get(k));
  const fileId = dati.get("fileId");
  const r = await riceviParteGls({
    fileId: typeof fileId === "string" && fileId ? fileId : null, sha256: String(dati.get("sha256") ?? ""), nome: String(dati.get("nome") ?? "file"),
    dimensione: num("dimensione"), n: num("n"), parti: num("parti"), dati: new Uint8Array(await parte.arrayBuffer()),
  }, user);
  if ("esito" in r) await audit({ userId: user.id, action: "gls.file.caricato", entity: "GlsFile", meta: { file: r.nome, esito: r.esito, tipo: r.tipo, dal: r.dal, al: r.al, righe: r.righe } });
  // un mandato può portare le penali del mese: a risposta già data si cerca in che giorno sono successe
  if ("esito" in r && r.tipo === "MANDATO" && (r.esito === "CARICATO" || r.esito === "SOSTITUITO")) after(() => cercaPenaliGls().catch((e) => console.error("[penali GLS]", e)));
  // una stampa arrivata dopo può portare la prova di una penale già scritta: i 30 giorni per contestarla corrono
  if ("esito" in r && (r.tipo === "CONSEGNE" || r.tipo === "RITIRI_ORARIO") && r.dal && (r.esito === "CARICATO" || r.esito === "SOSTITUITO")) { const q = { tipo: r.tipo, dal: r.dal }; after(() => aggiornaPenaliDaStampe(q).catch((e) => console.error("[penali GLS]", e))); after(() => rivediDopo(q.tipo, q.dal).catch((e) => console.error("[righe aperte GLS]", e))); }
  if ("esito" in r && r.tipo === "LOG_GIORNALIERO" && r.esito === "CARICATO") cercaSoste();
  return r;
}

/** A fine caricamento: le pagine che leggono questi dati si rifanno. */
export async function fineCaricamentoGls(): Promise<void> {
  await requireFileGls();
  revalidatePath("/gls/file"); revalidatePath("/gls/tariffa"); revalidatePath("/gls"); revalidatePath("/costi/gls/mandati"); revalidatePath("/conto-economico/rotta");
}

/** Il titolare fa entrare nei numeri un file rimasto «da verificare». */
export async function confermaFile(id: string): Promise<{ ok: true } | { ok: false; errore: string }> {
  const user = await requireSuperAdmin();
  const r = await confermaFileGls(String(id));
  if (r.ok) { await audit({ userId: user.id, action: "gls.file.confermato", entity: "GlsFile", entityId: String(id) }); revalidatePath("/gls/file"); cercaSoste(); after(() => aggiornaPenaliDaStampe({ id: String(id) }).catch((e) => console.error("[penali GLS]", e))); after(() => rivediDopoFile(String(id)).catch((e) => console.error("[righe aperte GLS]", e))); }
  return r;
}

/** «Questo file non c'è» per un giorno (o il contrario): chi carica i file. Il giorno non risulta più incompleto per quei file. */
export async function segnaAssenti(giorno: string, tipi: string[], assente: boolean): Promise<{ ok: true } | { ok: false; errore: string }> {
  const user = await requireFileGls();
  if (typeof giorno !== "string" || !Array.isArray(tipi) || tipi.length > 6) return { ok: false, errore: "La richiesta non è arrivata bene: riprova." };
  const r = await segnaAssentiGls(giorno, tipi.map(String), assente === true, user, oggiRoma());
  if (r.ok) { revalidatePath("/gls/file"); revalidatePath("/gls/tariffa"); }
  return r;
}
