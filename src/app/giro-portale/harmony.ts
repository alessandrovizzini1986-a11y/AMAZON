// Passo «Harmony» del giro (fase 2, titolare 16/12/2026): per ogni station lo ZIP dell'«Esportazione settimanale», lo stesso
// del pulsante di Harmony. Si legge qui nel browser con le regole del caricamento a mano; al sito vanno solo rotte, km e pacchi.
// È l'ultimo passo del giro: se Amazon lo blocca, tutto il resto è già salvato.
import { HARMONY, type MessaggioPortale, type Richiesta } from "@/lib/portale-sync/giro";
import { annullateDi, annullateTipiDi, kmControlloDi, leggiZipHarmony } from "@/lib/portale-sync/harmonyZip";
import { kmConfermati } from "@/domain/harmony";
import { codiceAzienda, controllaZip } from "@/domain/harmonyGiro";
import type { AzioniGiro } from "./azioni";

type Risposta = Extract<MessaggioPortale, { tipo: "risposta" }>;
export type EsitoHarmony = { modo: string; letti: number; giorni: number; rotte: number; km: number; errori: number; fermato: Risposta["blocco"] | null };

/** Perché Amazon ha fermato la lettura, in parole (va nel registro e si legge in Rotte fatte). */
const FERMO: Record<string, string> = { login: "ha chiesto di entrare di nuovo", captcha: "ha chiesto una verifica", "403": "non lascia leggere questo dato" };
const gg = (d: string) => d.slice(5).split("-").reverse().join("/");
const n = (x: number) => Math.round(x).toLocaleString("it-IT", { useGrouping: "always" });

export async function giroHarmony(
  giroId: string, stazioni: { codice: string; serviceAreaId: string }[],
  leggi: (r: Richiesta) => Promise<Risposta>, log: (t: string, tipo?: "ok" | "errore" | "info") => void, conta: (n: number) => void,
  { importaHarmony, pianoHarmony, registraHarmonyGiro }: Pick<AzioniGiro, "importaHarmony" | "pianoHarmony" | "registraHarmonyGiro">,
): Promise<EsitoHarmony> {
  const piano = await pianoHarmony({ stazioni });
  const esito: EsitoHarmony = { modo: piano.modo, letti: 0, giorni: 0, rotte: 0, km: 0, errori: 0, fermato: null };
  if (!piano.letture.length) return esito;
  const prova = piano.modo === "prova";
  conta(piano.letture.length + 1);
  log(`Rotte e km pagati (Harmony): ${piano.letture.length} file da leggere${piano.rimandate ? `, ${piano.rimandate} al prossimo giro` : ""}${prova ? ". È una prova: leggo e mostro, non salvo." : "."}`);

  // il codice dell'azienda sta nella risposta sullo stato dei fogli della settimana: resta in questa finestra
  let azienda: string | null = null;
  for (const l of piano.letture.slice(0, 3)) {
    const r = await leggi(HARMONY.settimana(l.serviceAreaId, l.domenica));
    if (r.blocco) return { ...esito, fermato: r.blocco };
    azienda = r.status === 200 ? codiceAzienda(r.body) : null;
    if (azienda) break;
  }
  if (!azienda) { log("Harmony: Amazon non mi dà i dati dell'azienda. Le rotte e i km pagati li legge il prossimo giro.", "errore"); return { ...esito, errori: 1 }; }

  for (const l of piano.letture) {
    const registra = (x: Omit<Parameters<typeof registraHarmonyGiro>[0], "giroId" | "stazione" | "domenica">) => registraHarmonyGiro({ giroId, stazione: l.stazione, domenica: l.domenica, ...x }).catch(() => null);
    const sbagliato = async (perche: string) => { esito.errori++; log(`Harmony · ${l.stazione} · settimana dal ${gg(l.domenica)}: ${perche}`, "errore"); await registra({ esito: "errore", errore: perche }); };
    const r = await leggi(HARMONY.zip(l.serviceAreaId, azienda, l.localDate));
    if (r.blocco) { esito.fermato = r.blocco; await registra({ esito: "errore", errore: `Amazon ${FERMO[r.blocco] ?? "ha fermato la lettura"}` }); break; }
    if (!r.zip) { await sbagliato(r.errore ? r.errore.slice(0, 200) : `Amazon ha risposto con un errore (${r.status})`); continue; }
    try {
      const nome = `Giro portale · ${l.stazione} · settimana dal ${l.domenica}`;
      let z: Awaited<ReturnType<typeof leggiZipHarmony>>;
      try { z = await leggiZipHarmony(r.zip, nome); }
      catch (e) {
        // uno ZIP senza righe è una settimana senza rotte (station chiusa o non ancora partita): non è un errore
        if (e instanceof Error && /non ha righe/.test(e.message)) { await registra({ esito: "vuoto" }); log(`Harmony · ${l.stazione} · settimana dal ${gg(l.domenica)}: nessuna rotta`, "info"); continue; }
        throw e;
      }
      const no = controllaZip(l, z.f);
      if (no) { await sbagliato(no); continue; }
      const giorni = z.f.giorni.map((g) => ({ data: g.data, stazione: g.stazione, rotte: g.rotte, km: g.km, kmControllo: g.kmControllo, provvisorie: g.provvisorie, rotteSwa: g.rotteSwa, daVerificare: g.daVerificare,
        // i km delle rotte confermate devono essere quelli del riepilogo di Amazon (stesso controllo dell'anteprima a mano)
        kmTornano: g.kmControllo === null ? null : Math.abs(kmConfermati(z.f.rotte, g.stazione, g.data) - g.kmControllo) <= 0.5 }));
      let salvati = giorni.length;
      if (!prova) {
        const s = await importaHarmony({ nomeFile: nome, estrattoIl: z.estrattoIl, rotte: z.f.rotte, kmControllo: kmControlloDi(z.f), annullate: annullateDi(z.f), annullateTipi: annullateTipiDi(z.f), avvisi: z.f.avvisi });
        salvati = s.giorni.length - s.saltati;
      }
      await registra({ esito: "ok", estrattoIl: z.estrattoIl, giorni });
      esito.letti++; esito.giorni += salvati;
      const rotte = giorni.reduce((t, g) => t + g.rotte, 0), km = giorni.reduce((t, g) => t + g.km, 0);
      esito.rotte += rotte; esito.km += km;
      log(`Harmony · ${l.stazione} · settimana dal ${gg(l.domenica)}: ${giorni.length} giorni, ${n(rotte)} rotte, ${n(km)} km${prova ? " (prova, non salvato)" : salvati < giorni.length ? ` (${giorni.length - salvati} giorni lasciati com'erano: il sito ha già un file più nuovo)` : ""}`, "ok");
      for (const a of z.f.avvisi.slice(0, 3)) log(`  da guardare: ${a}`, "info");
    } catch (e) {
      await sbagliato(e instanceof Error ? e.message.slice(0, 200) : "il file non si apre");
    }
  }
  return esito;
}
