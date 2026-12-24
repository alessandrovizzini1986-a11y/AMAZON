// Passo «fatture» del giro: elenco delle fatture sul portale, PDF delle sole fatture che il sito non ha, lettura nel browser
// con lo stesso lettore di Fatture → Importa, registrazione "da incollare in fatt_2026". Il PDF va anche nell'archivio condiviso
// del sito, nella stessa sezione dei PDF trascinati a mano (titolare 16/12/2026: «si autocarica i pdf?»): così si ritrova e,
// se il sito non è riuscito a leggerlo, si ricarica da «Dall'archivio» senza riscaricarlo dal portale.
import { COMBINAZIONI, elencoDaRighe } from "@/lib/portale-sync/fatture";
import { FATTURE, type MessaggioPortale, type Richiesta } from "@/lib/portale-sync/giro";
import { parseInvoice } from "@/domain/fatture/parser";
import { erroreFattura } from "@/domain/fatture/importa";
import { normalizzaNumero } from "@/domain/fatture/numero";
import { daRigaPdf, ordinaRighe } from "@/domain/fatture/righe";
import { fatturaDaRegistrare, lottiFatture, type FatturaDaRegistrare } from "@/domain/fatture/daRegistrare";
import { pagineDaPdf } from "@/lib/fatture/pdf";
import { sha256 } from "@/lib/presenze/riconosci";
import { condividi } from "@/lib/fileCondivisi";
import { DESTINAZIONI } from "@/domain/riconosciFile";
import type { AzioniGiro } from "./azioni";

/** Zona di Fatture → Importa: i PDF del giro stanno insieme a quelli trascinati lì. */
const IMPORTA = DESTINAZIONI.fatture;
/** Mette il PDF nell'archivio condiviso. Chi fa il giro senza poter aprire Fatture → Importa lo lascia sotto «Rotte fatte». Non blocca mai il giro. */
async function archiviaPdf(pdf: ArrayBuffer, nome: string) {
  try {
    const file = new File([pdf.slice(0)], nome, { type: "application/pdf" });
    if (!(await condividi([file], { sezione: IMPORTA.zona!, pagina: IMPORTA.href, riservato: false })))
      await condividi([file], { sezione: "Fatture dal giro del portale", pagina: "/portale-amazon", riservato: false });
  } catch { /* l'archivio è un di più: la fattura è già letta */ }
}

type Risposta = Extract<MessaggioPortale, { tipo: "risposta" }>;
export type EsitoFatture = { nuove: number; errori: number; inRevisione: number; rimandate: number; fermato: Risposta["blocco"] | null; numeri: string[] };

/** `archivia` = mette anche il PDF nell'archivio condiviso (dal telefono no: lì il riquadro non ha l'accesso all'archivio). */
export async function giroFatture(leggi: (r: Richiesta) => Promise<Risposta>, log: (t: string, tipo?: "ok" | "errore" | "info") => void, conta: (n: number) => void,
  { fattureDaPrendere, registraFattureGiro }: Pick<AzioniGiro, "fattureDaPrendere" | "registraFattureGiro">, archivia = true): Promise<EsitoFatture> {
  const esito: EsitoFatture = { nuove: 0, errori: 0, inRevisione: 0, rimandate: 0, fermato: null, numeri: [] };
  conta(1); // l'elenco delle regioni è una lettura anche lei (prima il contatore arrivava a «122 di 121»)
  const reg = await leggi(FATTURE.regioni());
  if (reg.blocco) return { ...esito, fermato: reg.blocco };
  const corpo = reg.body as unknown;
  const elencoRegioni = (Array.isArray(corpo) ? corpo : ((corpo as { regions?: unknown[] })?.regions ?? [])) as Record<string, unknown>[];
  const regioni = [...new Set(elencoRegioni.map((r) => String(r.regionID ?? r.regionId ?? "")).filter(Boolean))];
  if (reg.status !== 200 || !regioni.length) { log(`Fatture: il portale non ha dato l'elenco delle regioni (${reg.errore ?? reg.status}). Si riprova al prossimo giro.`, "errore"); return { ...esito, errori: 1 }; }
  conta(regioni.length * COMBINAZIONI.length);
  const blocchi: { approvalStatus: string; status: string; rows: Record<string, unknown>[] }[] = [];
  for (const r of regioni) for (const [approvalStatus, status] of COMBINAZIONI) {
    const x = await leggi(FATTURE.elenco(r, approvalStatus, status));
    if (x.blocco) return { ...esito, fermato: x.blocco };
    if (x.status === 200) blocchi.push({ approvalStatus, status, rows: ((x.body as { rows?: Record<string, unknown>[] })?.rows ?? []) });
    else esito.errori++;
  }
  const elenco = elencoDaRighe(blocchi);
  const scelta = await fattureDaPrendere({ elenco });
  esito.inRevisione = scelta.inRevisione.length; esito.rimandate = scelta.rimandate;
  log(`Fatture sul portale: ${elenco.length}, già nel sito ${scelta.giaNelSito}, nuove da scaricare ${scelta.scarica.length}${scelta.rimandate ? ` (+${scelta.rimandate} al prossimo giro)` : ""}${scelta.inRevisione.length ? `, in revisione da Amazon ${scelta.inRevisione.length} (non si importano)` : ""}.`, "info");
  if (!scelta.scarica.length) return esito;
  conta(scelta.scarica.length);

  const lette: FatturaDaRegistrare[] = [];
  for (const f of scelta.scarica) {
    const x = await leggi(FATTURE.pdf(f.draftInvoiceNumber));
    if (x.blocco) { esito.fermato = x.blocco; break; }
    if (!x.pdf) { esito.errori++; log(`Fattura ${f.numero}: PDF non scaricato (${x.errore ?? x.status})`, "errore"); continue; }
    const nome = `${f.ds}-${f.numero}.pdf`;
    if (archivia) await archiviaPdf(x.pdf, nome);
    try {
      const fattura = parseInvoice(await pagineDaPdf(x.pdf), nome);
      const err = erroreFattura(fattura);
      const numero = normalizzaNumero(fattura.numero);
      if (err || numero !== f.numero) { esito.errori++; log(`Fattura ${f.numero}: ${err ?? `nel PDF c'è il numero ${numero}`}. Caricala a mano in Fatture → Importa.`, "errore"); continue; }
      const righe = ordinaRighe(fattura.righe.map((r) => daRigaPdf(r, numero, fattura.ds!)));
      lette.push(fatturaDaRegistrare(numero, fattura, nome, await sha256(x.pdf), righe));
      log(`Fattura ${numero} · ${fattura.ds}: ${righe.length} righe`, "ok");
    } catch {
      esito.errori++; log(`Fattura ${f.numero}: PDF illeggibile. Caricala a mano in Fatture → Importa.`, "errore");
    }
  }
  for (const l of lottiFatture(lette)) esito.nuove += (await registraFattureGiro({ fatture: l })).registrate;
  esito.numeri = lette.map((f) => f.numero);
  return esito;
}
