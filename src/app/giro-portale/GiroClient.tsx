"use client";
import { useEffect, useRef, useState } from "react";
import { PORTALE, VERSIONE_COMPLETA, VERSIONE_MINIMA, type MessaggioPortale, type Richiesta } from "@/lib/portale-sync/giro";
import { mappa, mappaRotte } from "@/lib/portale-sync/mappers";
import { VERSIONE_CONTRATTO, type Lotto } from "@/lib/portale-sync/lotto";
import { registraApp } from "./app";
import { chiudiGiro, fattureDaPrendere, importaHarmony, pianoGiro, pianoHarmony, registraFattureGiro, registraHarmonyGiro, salvaLottoGiro, type PianoGiro } from "@/app/(app)/portale-amazon/actions";
import type { AzioniGiro } from "./azioni";
import { giroFatture, type EsitoFatture } from "./fatture";
import { giroHarmony, type EsitoHarmony } from "./harmony";
import { fraseApertura, fraseRiprovate, frasiSecondoGiro, nienteDiNuovo, nomeDato, siRiprova, type SecondoGiro } from "@/domain/giroSecondo";
import { erroreLeggendo } from "@/lib/erroreClient";
import { settimanaScritta } from "@/lib/mesi";
import { ancoraApp, appDaAggiornare, versioneAppDaSaluto, type AncoraApp } from "@/domain/appAndroid";

type Risposta = Extract<MessaggioPortale, { tipo: "risposta" }>;

type Riga = { testo: string; tipo: "ok" | "errore" | "info" };
/** Perché il giro si ferma, e cosa fare: [cosa è successo, cosa fare adesso]. */
const BLOCCHI: Record<string, [string, string]> = {
  login: ["Amazon ti ha fatto uscire.", "Entra di nuovo e premi il preferito: riparto da dove ero."],
  captcha: ["Amazon chiede una verifica, quindi mi fermo.", "Quello già letto è salvato. Apri il portale, guarda cosa chiede e riprova più tardi."],
  "403": ["Amazon non lascia leggere un dato, quindi mi fermo.", "Quello già letto è salvato. Riprova domani; se si ferma ancora, dillo al titolare."],
  muta: ["La pagina di Amazon non risponde più: forse è stata chiusa, o il browser l'ha messa in pausa.", "Riapri il portale e premi il preferito: riparto da dove ero."],
};
const quando = (d: string) => (d.includes("-W") ? settimanaScritta(d) : `${d.slice(8, 10)}/${d.slice(5, 7)}`);
/** Letture di fila senza risposta dalla pagina di Amazon dopo cui il giro si ferma (ognuna aspetta 90 secondi). */
const MAX_SILENZI = 2;

/** Dal computer il giro chiama le azioni del sito così come sono (con il cookie di accesso). */
const AZIONI_SITO: AzioniGiro = { pianoGiro, salvaLottoGiro, chiudiGiro, fattureDaPrendere, registraFattureGiro, pianoHarmony, importaHarmony, registraHarmonyGiro };

/**
 * Fa il giro: chiede al segnalibro (finestra del portale) le letture del piano, legge le risposte e le salva a lotti.
 * Dal telefono (`telefono`) questa pagina è un riquadro dentro la pagina di Amazon: il portale è la pagina che la contiene
 * e le azioni passano con il biglietto (`azioni`), il resto è lo stesso giro.
 */
export function GiroClient({ telefono = false, azioni = AZIONI_SITO, ultimaApp = null, importa = false }: { telefono?: boolean; azioni?: AzioniGiro; /** versione dell'app Android che si scarica dal sito */ ultimaApp?: number | null; /** chi guarda può aprire Fatture → Importa: a fine giro ha il collegamento alle fatture arrivate */ importa?: boolean }) {
  const [righe, setRighe] = useState<Riga[]>([]);
  const [fatte, setFatte] = useState(0);
  const [totali, setTotali] = useState(0);
  const [fine, setFine] = useState<string | null>(null);
  const [vecchio, setVecchio] = useState(false);
  /** Finestra a parte aperta da un telefono: lì il giro si ferma (la scheda di Amazon va in pausa). Serve il preferito nuovo. */
  const [telefonoVecchio, setTelefonoVecchio] = useState(false);
  /** Dentro l'app Android: finestra a parte come dal computer, ma chiusa dal pulsante dell'app e senza collegamenti che aprono altre finestre. */
  const [app, setApp] = useState(false);
  /** L'app aperta è più vecchia di quella che si scarica dal sito: a fine giro lo si dice. */
  const [appVecchia, setAppVecchia] = useState(false);
  /** Fatture arrivate con questo giro: dal computer, a fine giro, il collegamento porta a prenderle. */
  const [fattureArrivate, setFattureArrivate] = useState(0);
  const partito = useRef(false);
  // l'app Android scrive queste righe nel suo diario
  const log = (testo: string, tipo: Riga["tipo"] = "info") => { console.info(`[giro] ${testo}`); setRighe((x) => [...x.slice(-40), { testo, tipo }]); };

  useEffect(() => {
    if (partito.current) return;
    partito.current = true;
    const { pianoGiro, salvaLottoGiro, chiudiGiro } = azioni;
    const portale = (telefono ? (window.parent !== window ? window.parent : null) : window.opener) as Window | null;
    const inApp = !telefono && new URLSearchParams(window.location.search).get("app") === "1";
    // la versione dell'app la dice il codice che porta dentro, nel saluto: la 1 non la dice
    let versioneApp = 1;
    if (inApp) setApp(true);
    // l'app non legge la pagina: sa come è andata dall'ancora dell'indirizzo (#fine, #fermato), e il sito dal registro
    // (con history.replaceState, che il sito rispetta: un'ancora messa con location.hash la cancella al primo salvataggio)
    const segnaApp = (come: AncoraApp) => { if (inApp) try { window.history.replaceState(null, "", `#${come}`); } catch { /* resta com'è */ } };
    let riuscito = false, senzaNovita = false;
    if (!telefono && !inApp && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) setTelefonoVecchio(true);
    if (!portale) { setFine("Questa finestra si apre dal preferito «FleetDSP – Giro portale», premuto sulla pagina di logistics.amazon.it."); return; }
    const attesa = new Map<number, (m: Risposta) => void>();
    let id = 0, pausaMs = 1500, versione = 0;
    const ascolta = (ev: MessageEvent) => {
      if (ev.origin !== PORTALE || ev.source !== portale) return;
      const m = ev.data as MessaggioPortale;
      if (m?.tipo === "ciao") { versione = Number(m.versione) || 0; versioneApp = versioneAppDaSaluto(m.app); }
      if (m?.tipo === "risposta") { attesa.get(m.id)?.(m); attesa.delete(m.id); }
    };
    window.addEventListener("message", ascolta);
    const leggi = (r: Richiesta) => new Promise<Risposta>((ok) => {
      const n = ++id;
      const t = setTimeout(() => { attesa.delete(n); ok({ tipo: "risposta", id: n, status: 0, errore: "nessuna risposta dalla pagina di Amazon" }); }, 90_000);
      attesa.set(n, (m) => { clearTimeout(t); ok(m); });
      portale.postMessage({ tipo: "chiama", id: n, percorso: r.percorso, parametri: r.parametri, formato: r.formato ?? "json", pausaMs }, PORTALE);
    });
    /** Il preferito risponde con la sua versione: uno vecchio non sa scaricare le fatture e va rifatto. */
    const saluta = async () => {
      for (let i = 0; i < 10 && !versione; i++) { portale.postMessage({ tipo: "ciao" }, PORTALE); await new Promise((r) => setTimeout(r, 300)); }
      return versione;
    };

    const modoFile = !telefono && new URLSearchParams(window.location.search).get("modo") === "file";
    // il giro di recupero non salva niente e non riparte da dove era: quello già letto sta nel file. Nell'app il preferito non c'è
    const fermo = (b: string) => (modoFile ? `${BLOCCHI[b][0]} Quello già letto è nel file.` : `${BLOCCHI[b][0]} ${inApp ? BLOCCHI[b][1].replace("premi il preferito", "tocca «Fai il giro»") : BLOCCHI[b][1]}`);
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
      log(`File scaricato: ${a.download} (${(blob.size / 1e6).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} MB).`, "ok");
    };

    (async () => {
      const esito = { chiamate: 0, salvate: 0, errori: 0, righeStazione: 0, righeDriver: 0, righeRotte: 0, periodoDa: "", periodoA: "", fermato: null as string | null, fatture: null as Omit<EsitoFatture, "fermato" | "numeri" | "rimandate"> | null,
        versionePreferito: 0, harmony: null as { modo: string; letti: number; giorni: number; errori: number; fermato: string | null } | null };
      let piano: PianoGiro | null = null;
      try {
        log("Mi collego al portale…");
        esito.versionePreferito = await saluta();
        // l'app si è collegata: il sito lo segna (con la versione) e, se nel sito ce n'è una più nuova, a fine giro lo dice
        if (inApp && esito.versionePreferito) { setAppVecchia(appDaAggiornare(versioneApp, ultimaApp)); void registraApp("aperta", versioneApp).catch(() => {}); }
        if (esito.versionePreferito < VERSIONE_MINIMA) throw new Error("Il tuo preferito è vecchio e non funziona più. Nel sito apri Amazon → Rotte fatte, trascina di nuovo il pulsante «FleetDSP – Giro portale» nella barra dei preferiti, togli quello vecchio e riprova.");
        // un preferito di prima fa il giro di sempre: gli mancano solo le letture nuove (Harmony), e alla fine si dice come rifarlo
        const preferitoVecchio = esito.versionePreferito < VERSIONE_COMPLETA;
        if (preferitoVecchio && !modoFile) { setVecchio(true); log("Il preferito è vecchio: faccio il giro senza le rotte e i km pagati di Harmony."); }
        const lc = await leggi({ percorso: "/performance/listCompanies", parametri: {} });
        if (lc.blocco) throw new Error(fermo(lc.blocco));
        const co = (lc.body as { records?: { shortCode: string; companyId: string }[] })?.records?.[0];
        if (!co) throw new Error("Amazon non mi dà i dati dell'azienda. Entra in logistics.amazon.it e riprova.");
        const ls = await leggi({ percorso: "/performance/listStations", parametri: { dspId: co.companyId } });
        if (ls.blocco) throw new Error(fermo(ls.blocco));
        const stazioni = ((ls.body as { records?: { shortCode: string; serviceAreaId: string }[] })?.records ?? []).map((s) => ({ codice: String(s.shortCode), serviceAreaId: String(s.serviceAreaId ?? "") }));
        piano = await pianoGiro({ dsp: co.shortCode, stazioni, recupero: modoFile });
        if (modoFile) log("Giro di recupero: non salvo niente nel sito, alla fine scarico un file.");
        pausaMs = piano.pausaMs;
        setTotali(piano.chiamate.length + (modoFile ? 0 : piano.oggiStazioni.length));
        // oggi un giro è già stato fatto: si scarica solo il nuovo, e lo si dice subito
        if (piano.giaFattoAlle && !modoFile) log(fraseApertura(piano.giaFattoAlle, piano.chiamate.length));
        else log(`Da leggere: ${piano.chiamate.length} dati${piano.rimandate ? ` (altri ${piano.rimandate} al prossimo giro)` : ""}${modoFile ? "." : `, più le rotte di oggi di ${piano.oggiStazioni.length} station.`}`);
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
        let silenzi = 0, rotteOggi = 0, righeDati = 0, riprovateBene = 0;
        // una lettura senza risposta (o con un errore del portale) si riprova una volta, alla fine del giro: `siRiprova`
        const allaFine: { cosa: string; riprova: () => Promise<number> }[] = [];
        const rimando = (cosa: string, riprova: () => Promise<number>) => {
          allaFine.push({ cosa, riprova }); setTotali((x) => x + 1);
          log(`${cosa}: nessuna risposta dalla pagina di Amazon, la riprovo alla fine del giro`);
        };
        /** Due letture di fila senza risposta: la pagina di Amazon non c'è più, il giro si ferma. */
        const silenzio = (r: Risposta) => {
          silenzi = r.status === 0 ? silenzi + 1 : 0;
          if (silenzi >= MAX_SILENZI) { esito.fermato = "muta"; throw new Error(fermo("muta")); }
        };
        type Chiamata = PianoGiro["chiamate"][number];
        const leggiDato = async (c: Chiamata, ultima: boolean): Promise<number> => {
          const cosa = `${nomeDato(c.fonte)} · ${c.stazione} · ${c.da === c.a ? quando(c.da) : `${quando(c.da)} – ${quando(c.a)}`}`;
          const r = await leggi(c.richiesta);
          esito.chiamate++; setFatte((x) => x + 1);
          if (r.blocco) { esito.fermato = r.blocco; throw new Error(fermo(r.blocco)); }
          if (!ultima) silenzio(r);
          if (!ultima && siRiprova(r)) { rimando(cosa, () => leggiDato(c, true)); return r.status; }
          if (r.status !== 200) { esito.errori++; await salva(lotto(c, [], r.errore || `HTTP ${r.status}`)); log(`${cosa}: ${r.status === 0 ? "nessuna risposta dalla pagina di Amazon" : "Amazon ha risposto con un errore"}`, "errore"); return r.status; }
          let righe = mappa(c.fonte, c.stazione, r.body, c.dataSetId);
          if (c.fonte === "rotte_giorno") righe = righe.map((x) => ({ data: c.da, ...x }));
          await salva(lotto(c, righe));
          righeDati += righe.length;
          log(`${cosa}: ${righe.length} righe`, "ok");
          return 200;
        };
        type Oggi = PianoGiro["oggiStazioni"][number];
        const leggiOggi = async (s: Oggi, ultima: boolean): Promise<number> => {
          const r = await leggi(s.richiesta);
          esito.chiamate++; setFatte((x) => x + 1);
          if (r.blocco) { esito.fermato = r.blocco; throw new Error(fermo(r.blocco)); }
          const c = { fonte: "rotte_oggi", stazione: s.stazione, periodi: [piano!.oggi] };
          if (!ultima) silenzio(r);
          if (!ultima && siRiprova(r)) { rimando(`Rotte di oggi · ${s.stazione}`, () => leggiOggi(s, true)); return r.status; }
          if (r.status !== 200) { esito.errori++; await salva(lotto(c, [], r.errore || `HTTP ${r.status}`)); log(`Rotte di oggi · ${s.stazione}: ${r.status === 0 ? "nessuna risposta dalla pagina di Amazon" : "Amazon ha risposto con un errore"}`, "errore"); return r.status; }
          const righe = mappaRotte(s.stazione, r.body).map((x) => ({ data: piano!.oggi, ...x }));
          await salva(lotto(c, righe));
          // contate come le tiene il sito (una riga per codice di rotta), per dire se sono cambiate dal giro di prima
          const codici = new Set(righe.map((x) => String((x as Record<string, unknown>).route_code ?? "")).filter(Boolean)).size;
          rotteOggi += codici;
          const prima = piano!.rotteOggiPrima?.[s.stazione];
          log(`Rotte di oggi · ${s.stazione}: ${codici}${prima === undefined ? "" : codici === prima ? " (come prima)" : ` (prima ${prima})`}`, "ok");
          return 200;
        };
        /** Le letture rimandate, una volta sola. Se la pagina di Amazon tace ancora, le altre non si provano: restano errori. */
        const riprova = async () => {
          let muta = false;
          for (const x of allaFine.splice(0)) {
            if (muta) { esito.errori++; setFatte((y) => y + 1); log(`${x.cosa}: non riprovata, la pagina di Amazon non risponde`, "errore"); continue; }
            log(`${x.cosa}: riprovo…`);
            const stato = await x.riprova();
            if (stato === 200) riprovateBene++;
            if (stato === 0) muta = true;
          }
        };
        for (const c of piano.chiamate) await leggiDato(c, false);
        for (const s of modoFile ? [] : piano.oggiStazioni) await leggiOggi(s, false);
        if (modoFile) await riprova();
        if (modoFile) {
          setFine(`Giro di recupero finito: ${esito.salvate.toLocaleString("it-IT", { useGrouping: "always" })} righe nel file${esito.errori ? `, ${esito.errori === 1 ? "1 lettura non riuscita" : `${esito.errori} letture non riuscite`}` : ""}. Il file è nei Download: mandalo per il controllo prima di caricarlo. Puoi chiudere questa finestra.`);
          return;
        }
        // fatture: per ultime, perché i PDF sono le letture più pesanti
        log("Fatture: guardo se ce ne sono di nuove…");
        const f = await giroFatture(async (r) => { const x = await leggi(r); esito.chiamate++; setFatte((y) => y + 1); return x; }, log, (n) => setTotali((x) => x + n), azioni, !telefono);
        setFattureArrivate(f.nuove);
        esito.fatture = { nuove: f.nuove, errori: f.errori, inRevisione: f.inRevisione };
        if (f.fermato) { esito.fermato = f.fermato; throw new Error(fermo(f.fermato)); }
        // Harmony: per ultimo, così se Amazon lo ferma il resto del giro è già salvato
        let h: EsitoHarmony | null = null;
        if (!preferitoVecchio) {
          try {
            h = await giroHarmony(piano.giroId, stazioni, async (r) => { const x = await leggi(r); esito.chiamate++; setFatte((y) => y + 1); return x; }, log, (n) => setTotali((x) => x + n), azioni);
            esito.harmony = { modo: h.modo, letti: h.letti, giorni: h.giorni, errori: h.errori, fermato: h.fermato ?? null };
          } catch (e) { log(`Rotte e km pagati (Harmony) non letti: ${erroreLeggendo(e)} Il resto del giro è salvo.`, "errore"); }
        }
        // per ultime, le letture che non avevano risposto (non dopo un blocco di Amazon: lì ci si ferma)
        if (h?.fermato) { for (const x of allaFine.splice(0)) { esito.errori++; setFatte((y) => y + 1); log(`${x.cosa}: non riprovata, Amazon ha fermato il giro`, "errore"); } }
        else await riprova();
        const secondo: SecondoGiro = {
          giaFattoAlle: piano.giaFattoAlle, letture: piano.chiamate.length, righe: righeDati, rotteOggi,
          rotteOggiPrima: piano.rotteOggiPrima ? Object.values(piano.rotteOggiPrima).reduce((t, x) => t + x, 0) : null,
          fattureNuove: f.nuove, harmonyLetti: h?.letti ?? 0, errori: esito.errori + f.errori + (h?.errori ?? 0) + (h?.fermato ? 1 : 0),
        };
        const niente = nienteDiNuovo(secondo);
        senzaNovita = niente;
        const frasi = niente ? [...frasiSecondoGiro(secondo), telefono ? "Premi «Chiudi» per tornare al portale." : inApp ? "Tocca «Chiudi» in alto." : "Puoi chiudere questa finestra."] : [
          ...(piano.giaFattoAlle ? frasiSecondoGiro(secondo) : [`Giro finito: ${esito.salvate.toLocaleString("it-IT", { useGrouping: "always" })} righe salvate.`]),
          fraseRiprovate(riprovateBene),
          esito.errori ? `${esito.errori === 1 ? "1 lettura non riuscita: la rifà" : `${esito.errori} letture non riuscite: le rifà`} il prossimo giro.` : "",
          `Fatture nuove: ${f.nuove}${f.nuove ? " (le trovi in Fatture → Importa)" : ""}${f.errori ? `, ${f.errori} da caricare a mano (vedi le righe rosse qui sotto)` : ""}${f.rimandate ? `, ${f.rimandate} al prossimo giro` : ""}.`,
          h && h.modo !== "spento" && (h.letti || h.errori || h.fermato) ? `Rotte e km pagati (Harmony): ${h.letti === 1 ? "1 file letto" : `${h.letti} file letti`}, ${h.giorni} giorni${h.modo === "prova" ? " in prova (non salvati: i numeri sono in «Rotte fatte»)" : " salvati"}${h.errori ? `, ${h.errori === 1 ? "1 non letto (lo rifà il prossimo giro)" : `${h.errori} non letti (li rifà il prossimo giro)`}` : ""}${h.fermato ? ". Qui Amazon mi ha fermato: il resto del giro è salvo" : ""}.` : "",
          telefono ? "Premi «Chiudi» per tornare al portale." : inApp ? "Tocca «Chiudi» in alto: il giro di oggi è fatto." : "Puoi chiudere questa finestra.",
        ];
        setFine(frasi.filter(Boolean).join(" "));
        riuscito = true;
      } catch (e) {
        setFine(erroreLeggendo(e));
      } finally {
        portale.postMessage({ tipo: "fine" }, PORTALE);
        window.removeEventListener("message", ascolta);
        if (modoFile && piano && lotti.length) await scaricaFile(piano.giroId, piano.dsp).catch((e) => log(`Il file non si è scaricato. ${erroreLeggendo(e)}`, "errore"));
        if (piano && !modoFile) await chiudiGiro(piano.giroId, { ...esito, periodoDa: esito.periodoDa || piano.oggi, periodoA: esito.periodoA || piano.oggi }).then((x) => x.collegati && log(`Autisti nuovi riconosciuti: ${x.collegati}.`, "ok")).catch(() => {});
        if (!telefono && window.opener && !fine) try { (window.opener as Window).focus(); } catch { /* finestra del portale chiusa */ }
        // per ultimo, quando tutto è salvato: da qui l'app dice «Chiudi»
        if (inApp && riuscito) await registraApp("giro", versioneApp).catch(() => {});
        segnaApp(ancoraApp(riuscito, senzaNovita, versioneApp));
      }
    })();
    return () => window.removeEventListener("message", ascolta);
  }, []);

  const pct = totali ? Math.min(100, Math.round((fatte / totali) * 100)) : 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="h-3 w-full overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
      {telefonoVecchio && (
        <p className="rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm">
          <b>Sei sul telefono con il preferito di prima.</b> Il giro si può fermare a metà, perché il telefono mette in pausa la scheda di Amazon. Quello nuovo fa il giro in una scheda sola.{" "}
          <a className="font-semibold underline" href="/portale-amazon#telefono" target="_blank" rel="noopener">Rifai il preferito</a>
        </p>
      )}
      <p className="text-sm font-semibold">{totali ? `Letti ${Math.min(fatte, totali)} dati di ${totali} (${pct}%)` : "Preparo il giro…"}</p>
      {fine && <p className="rounded-control bg-surface-2 px-3 py-2 text-sm font-semibold" role="status">{fine}</p>}
      <ul className="max-h-[50vh] overflow-auto text-xs">
        {righe.map((r, i) => <li key={i} className={r.tipo === "errore" ? "text-danger" : r.tipo === "ok" ? "text-ink" : "text-ink-muted"}>{r.testo}</li>)}
      </ul>
      {fine && vecchio && (
        <p className="rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm">
          <b>Il tuo preferito è vecchio: rifallo, basta un minuto.</b> Così il giro prende anche le rotte e i km pagati di Harmony.{" "}
          <a className="font-semibold underline" href="/portale-amazon#giro" target="_blank" rel="noopener">Come si fa, in Rotte fatte</a>
        </p>
      )}
      {fine && appVecchia && (
        <p className="rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm" id="app-vecchia">
          <b>C&apos;è una versione nuova dell&apos;app.</b> Questa funziona lo stesso. Per aggiornarla apri il sito dal browser del telefono, vai in «Il giro del portale, dal telefono», tocca «Scarica l&apos;app» e installala sopra questa.
        </p>
      )}
      {fine && telefono && <button type="button" className="btn-primary self-start" onClick={() => window.parent.postMessage({ tipo: "chiudi" }, PORTALE)}>Chiudi e torna al portale</button>}
      {fine && !app && (
        <div className="flex flex-wrap gap-2">
          {fattureArrivate > 0 && importa && !telefono && <a className="btn-primary" href="/fatture-amazon/importa" target="_blank" rel="noopener">{fattureArrivate === 1 ? "Prendi la fattura nuova" : `Prendi le ${fattureArrivate} fatture nuove`} →</a>}
          <a className="btn-secondary" href="/portale-amazon" target="_blank" rel="noopener">Rotte fatte →</a>
        </div>
      )}
    </div>
  );
}
