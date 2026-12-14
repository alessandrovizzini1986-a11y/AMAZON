"use client";
import { useEffect, useRef, useState } from "react";
import { PORTALE, VERSIONE_SEGNALIBRO, type MessaggioPortale, type Richiesta } from "@/lib/portale-sync/giro";
import { mappa, mappaRotte } from "@/lib/portale-sync/mappers";
import { VERSIONE_CONTRATTO, type Lotto } from "@/lib/portale-sync/lotto";
import { chiudiGiro, pianoGiro, salvaLottoGiro, type PianoGiro } from "@/app/(app)/portale-amazon/actions";
import { giroFatture, type EsitoFatture } from "./fatture";

type Risposta = Extract<MessaggioPortale, { tipo: "risposta" }>;

type Riga = { testo: string; tipo: "ok" | "errore" | "info" };
const BLOCCHI: Record<string, string> = {
  login: "Amazon chiede di rifare il login: entra di nuovo nel portale e premi ancora il segnalibro. Il giro riprende da dove si è fermato.",
  captcha: "Amazon chiede una verifica (captcha): il giro si ferma. Apri il portale a mano, controlla che vada tutto bene e riprova più tardi.",
  "403": "Amazon ha negato l'accesso a un dato (403): il giro si ferma. Avvisa il titolare.",
  muta: "La pagina di Amazon non risponde più (chiusa, ricaricata o messa in pausa dal browser): il giro si ferma. Riapri il portale, premi di nuovo il preferito e il giro riprende da dove si è fermato.",
};
/** Letture di fila senza risposta dalla pagina di Amazon dopo cui il giro si ferma (ognuna aspetta 90 secondi). */
const MAX_SILENZI = 2;

/** Fa il giro: chiede al segnalibro (finestra del portale) le letture del piano, legge le risposte e le salva a lotti. */
export function GiroClient() {
  const [righe, setRighe] = useState<Riga[]>([]);
  const [fatte, setFatte] = useState(0);
  const [totali, setTotali] = useState(0);
  const [fine, setFine] = useState<string | null>(null);
  const partito = useRef(false);
  const log = (testo: string, tipo: Riga["tipo"] = "info") => setRighe((x) => [...x.slice(-40), { testo, tipo }]);

  useEffect(() => {
    if (partito.current) return;
    partito.current = true;
    const portale = window.opener as Window | null;
    if (!portale) { setFine("Questa finestra si apre dal preferito «FleetDSP – Giro portale», premuto sulla pagina di logistics.amazon.it."); return; }
    const attesa = new Map<number, (m: Risposta) => void>();
    let id = 0, pausaMs = 1500, versione = 0;
    const ascolta = (ev: MessageEvent) => {
      if (ev.origin !== PORTALE || ev.source !== portale) return;
      const m = ev.data as MessaggioPortale;
      if (m?.tipo === "ciao") versione = Number(m.versione) || 0;
      if (m?.tipo === "risposta") { attesa.get(m.id)?.(m); attesa.delete(m.id); }
    };
    window.addEventListener("message", ascolta);
    const leggi = (r: Richiesta) => new Promise<Risposta>((ok) => {
      const n = ++id;
      const t = setTimeout(() => { attesa.delete(n); ok({ tipo: "risposta", id: n, status: 0, errore: "nessuna risposta dalla pagina di Amazon (è ancora aperta?)" }); }, 90_000);
      attesa.set(n, (m) => { clearTimeout(t); ok(m); });
      portale.postMessage({ tipo: "chiama", id: n, percorso: r.percorso, parametri: r.parametri, formato: r.formato ?? "json", pausaMs }, PORTALE);
    });
    /** Il preferito risponde con la sua versione: uno vecchio non sa scaricare le fatture e va rifatto. */
    const saluta = async () => {
      for (let i = 0; i < 10 && !versione; i++) { portale.postMessage({ tipo: "ciao" }, PORTALE); await new Promise((r) => setTimeout(r, 300)); }
      return versione;
    };

    const modoFile = new URLSearchParams(window.location.search).get("modo") === "file";
    const lotti: Lotto[] = [];
    /** Giro di recupero: i lotti non si salvano, si scaricano in un file compresso da controllare e caricare dopo. */
    const scaricaFile = async (giroId: string, dsp: string) => {
      const testo = JSON.stringify({ formato: "fleetdsp-giro-file/v1", giroId, dsp, creatoIl: new Date().toISOString(), lotti });
      let blob = new Blob([testo], { type: "application/json" }), estensione = "json";
      if (typeof CompressionStream !== "undefined") {
        blob = await new Response(new Blob([testo]).stream().pipeThrough(new CompressionStream("gzip"))).blob(); estensione = "json.gz";
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `recupero_portale_${new Date().toISOString().slice(0, 10)}.${estensione}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      log(`File scaricato: ${a.download} (${(blob.size / 1e6).toLocaleString("it-IT", { maximumFractionDigits: 1 })} MB, ${lotti.length} lotti).`, "ok");
    };

    (async () => {
      const esito = { chiamate: 0, salvate: 0, errori: 0, righeStazione: 0, righeDriver: 0, righeRotte: 0, periodoDa: "", periodoA: "", fermato: null as string | null, fatture: null as Omit<EsitoFatture, "fermato" | "numeri" | "rimandate"> | null };
      let piano: PianoGiro | null = null;
      try {
        log("Collegamento al portale…");
        if ((await saluta()) < VERSIONE_SEGNALIBRO) throw new Error("Il preferito che hai premuto è di una versione vecchia. Apri Soldi → Amazon → Dati Amazon nel sito, trascina di nuovo il pulsante «FleetDSP – Giro portale» nella barra dei preferiti (togli quello vecchio) e riprova.");
        const lc = await leggi({ percorso: "/performance/listCompanies", parametri: {} });
        if (lc.blocco) throw new Error(BLOCCHI[lc.blocco]);
        const co = (lc.body as { records?: { shortCode: string; companyId: string }[] })?.records?.[0];
        if (!co) throw new Error("Il portale non risponde con i dati dell'azienda: sei entrato in logistics.amazon.it?");
        const ls = await leggi({ percorso: "/performance/listStations", parametri: { dspId: co.companyId } });
        if (ls.blocco) throw new Error(BLOCCHI[ls.blocco]);
        const stazioni = ((ls.body as { records?: { shortCode: string; serviceAreaId: string }[] })?.records ?? []).map((s) => ({ codice: String(s.shortCode), serviceAreaId: String(s.serviceAreaId ?? "") }));
        piano = await pianoGiro({ dsp: co.shortCode, stazioni, recupero: modoFile });
        if (modoFile) log("Giro di recupero: non salvo niente nel sito, alla fine scarico un file da controllare.");
        pausaMs = piano.pausaMs;
        setTotali(piano.chiamate.length + (modoFile ? 0 : piano.oggiStazioni.length));
        log(`${piano.chiamate.length} letture di dati mancanti o da rileggere${piano.rimandate ? ` (${piano.rimandate} rimandate al prossimo giro)` : ""}${modoFile ? "." : `, più le rotte di oggi di ${piano.oggiStazioni.length} station.`}`);
        const lotto = (c: { fonte: string; stazione: string; periodi: string[] }, righe: Record<string, unknown>[], errore?: string): Lotto => ({
          versione: VERSIONE_CONTRATTO, agenteId: "browser", giroId: piano!.giroId, fonte: c.fonte, stazione: c.stazione, periodi: c.periodi,
          esito: errore ? "errore" : righe.length ? "ok" : "vuoto", righe: errore ? [] : righe, errore, scaricatoIl: new Date().toISOString(),
        });
        const salva = async (l: Lotto) => {
          if (modoFile) { lotti.push(l); esito.salvate += l.righe.length; return; }
          const r = await salvaLottoGiro(l);
          esito.salvate += r.salvate;
          if (l.fonte === "stazione_giorno") esito.righeStazione += r.salvate;
          if (l.fonte === "driver_giorno") esito.righeDriver += r.salvate;
          if (l.fonte === "rotte_giorno") esito.righeRotte += r.salvate;
          for (const p of l.periodi) if (/^\d{4}-\d{2}-\d{2}$/.test(p)) { if (!esito.periodoDa || p < esito.periodoDa) esito.periodoDa = p; if (p > esito.periodoA) esito.periodoA = p; }
        };
        let silenzi = 0;
        for (const c of piano.chiamate) {
          const r = await leggi(c.richiesta);
          esito.chiamate++; setFatte((x) => x + 1);
          if (r.blocco) { esito.fermato = r.blocco; throw new Error(BLOCCHI[r.blocco]); }
          silenzi = r.status === 0 ? silenzi + 1 : 0;
          if (silenzi >= MAX_SILENZI) { esito.fermato = "muta"; throw new Error(BLOCCHI.muta); }
          if (r.status === 0) { log(`${c.fonte} ${c.stazione} ${c.da}: nessuna risposta dalla pagina di Amazon`, "errore"); continue; }
          if (r.status !== 200) { esito.errori++; await salva(lotto(c, [], r.errore || `HTTP ${r.status}`)); log(`${c.fonte} ${c.stazione} ${c.da}: errore ${r.status}`, "errore"); continue; }
          let righe = mappa(c.fonte, c.stazione, r.body, c.dataSetId);
          if (c.fonte === "rotte_giorno") righe = righe.map((x) => ({ data: c.da, ...x }));
          await salva(lotto(c, righe));
          log(`${c.fonte} · ${c.stazione} · ${c.da === c.a ? c.da : `${c.da} → ${c.a}`}: ${righe.length} righe`, "ok");
        }
        for (const s of modoFile ? [] : piano.oggiStazioni) {
          const r = await leggi(s.richiesta);
          esito.chiamate++; setFatte((x) => x + 1);
          if (r.blocco) { esito.fermato = r.blocco; throw new Error(BLOCCHI[r.blocco]); }
          const c = { fonte: "rotte_oggi", stazione: s.stazione, periodi: [piano.oggi] };
          if (r.status !== 200) { esito.errori++; await salva(lotto(c, [], r.errore || `HTTP ${r.status}`)); continue; }
          const righe = mappaRotte(s.stazione, r.body).map((x) => ({ data: piano!.oggi, ...x }));
          await salva(lotto(c, righe));
          log(`rotte di oggi · ${s.stazione}: ${righe.length}`, "ok");
        }
        if (modoFile) {
          setFine(`Giro di recupero finito: ${esito.chiamate} letture, ${esito.salvate.toLocaleString("it-IT")} righe nel file${esito.errori ? `, ${esito.errori} errori` : ""}. Il file è nei Download: mandalo per il controllo prima di caricarlo. Puoi chiudere questa finestra.`);
          return;
        }
        // fatture: per ultime, perché i PDF sono le letture più pesanti
        log("Fatture: controllo sul portale…");
        const f = await giroFatture(async (r) => { const x = await leggi(r); esito.chiamate++; setFatte((y) => y + 1); return x; }, log, (n) => setTotali((x) => x + n));
        esito.fatture = { nuove: f.nuove, errori: f.errori, inRevisione: f.inRevisione };
        if (f.fermato) { esito.fermato = f.fermato; throw new Error(BLOCCHI[f.fermato]); }
        setFine(`Giro finito: ${esito.chiamate} letture, ${esito.salvate.toLocaleString("it-IT")} righe salvate${esito.errori ? `, ${esito.errori} errori (si riprovano al prossimo giro)` : ""}. Fatture nuove: ${f.nuove}${f.nuove ? " (le righe da incollare in fatt_2026 sono in Fatture → Importa)" : ""}${f.errori ? `, ${f.errori} da caricare a mano` : ""}. Puoi chiudere questa finestra.`);
      } catch (e) {
        setFine(e instanceof Error ? e.message : String(e));
      } finally {
        portale.postMessage({ tipo: "fine" }, PORTALE);
        window.removeEventListener("message", ascolta);
        if (modoFile && piano && lotti.length) await scaricaFile(piano.giroId, piano.dsp).catch((e) => log(`File non scaricato: ${e instanceof Error ? e.message : e}`, "errore"));
        if (piano && !modoFile) await chiudiGiro(piano.giroId, { ...esito, periodoDa: esito.periodoDa || piano.oggi, periodoA: esito.periodoA || piano.oggi }).then((x) => x.collegati && log(`${x.collegati} driver nuovi collegati alle persone.`, "ok")).catch(() => {});
        if (window.opener && !fine) try { (window.opener as Window).focus(); } catch { /* finestra del portale chiusa */ }
      }
    })();
    return () => window.removeEventListener("message", ascolta);
  }, []);

  const pct = totali ? Math.round((fatte / totali) * 100) : 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="h-3 w-full overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
      <p className="text-sm font-semibold">{totali ? `${fatte} di ${totali} letture (${pct}%)` : "Preparazione del giro…"}</p>
      {fine && <p className="rounded-control bg-surface-2 px-3 py-2 text-sm font-semibold" role="status">{fine}</p>}
      <ul className="max-h-[50vh] overflow-auto text-xs">
        {righe.map((r, i) => <li key={i} className={r.tipo === "errore" ? "text-danger" : r.tipo === "ok" ? "text-ink" : "text-ink-muted"}>{r.testo}</li>)}
      </ul>
      {fine && <a className="btn-secondary self-start" href="/portale-amazon" target="_blank" rel="noopener">Apri Dati Amazon</a>}
    </div>
  );
}
