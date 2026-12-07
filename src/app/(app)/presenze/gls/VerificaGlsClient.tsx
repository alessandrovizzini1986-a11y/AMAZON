"use client";

import { useMemo, useState } from "react";
import { Guida } from "@/components/Guida";
import { Dropzone } from "@/components/Dropzone";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { mesePresenzeGls } from "@/domain/gls/presenze";
import {
  AREA, TITOLO, csvVerificaGls, isGiornalieroGls, isLogGls, isTimbrature, isZucchetti, leggiGiornalieroGls, leggiLogGls, leggiTimbrature, leggiZucchetti, riepilogoVerificaGls, verificaGls,
  type AreaGls, type CodiceGls, type GiornalieroGls, type LogGls, type Timbrature, type Zucchetti,
} from "@/domain/gls/verifica";
import type { SheetGrid } from "@/domain/presenze/grid";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const it = (m: string) => `${MESI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const giorno = (iso: string) => `${["dom", "lun", "mar", "mer", "gio", "ven", "sab"][new Date(iso + "T12:00:00Z").getUTCDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const AREE: { id: AreaGls; titolo: string; cosa: string; guida: { cosa: string; da: string; come?: string; perche?: string } }[] = [
  { id: "PRESENZE", titolo: "Presenze e orario di contratto", cosa: "Le ore scritte nel file presenze, confrontate con l'orario standard dello Zucchetti.", guida: { cosa: "I giorni in cui le ore scritte nel file presenze non tornano con l'orario di contratto.", da: "Il file presenze GLS del mese e lo Zucchetti con gli orari standard, trascinati in questa pagina.", perche: "Per trovare le ore da correggere prima di chiudere il mese." } },
  { id: "ZUCCHETTI", titolo: "Zucchetti", cosa: "Chi manca da una parte o dall'altra e chi ha un part-time diverso tra i due file.", guida: { cosa: "Le persone che sono in un file e non nell'altro, e quelle con un part-time diverso tra i due.", da: "Il file presenze GLS e lo Zucchetti del mese, trascinati in questa pagina.", perche: "Se i due file non parlano delle stesse persone, i controlli sulle ore non valgono per tutti." } },
  { id: "LOG", titolo: "Log giornaliero", cosa: "Chi è uscito in giro e quanto, confrontato con le ore del file presenze. Il driver si riconosce dal nome.", guida: { cosa: "Chi è uscito in giro senza ore nel file presenze, e chi ha ore senza essere uscito.", da: "Il log giornaliero GLS e il file presenze del mese, trascinati in questa pagina. Il driver si riconosce dal nome.", perche: "Per trovare giornate lavorate e non segnate, o segnate e non lavorate." } },
  { id: "TIMBRATURE", titolo: "Timbrature", cosa: "Chi non timbra, e dove le ore del file non corrispondono al tempo tra entrata e uscita.", guida: { cosa: "Chi ha giorni lavorati senza timbratura, e dove le ore del file non tornano con quelle timbrate.", da: "L'export delle timbrature e il file presenze del mese, trascinati in questa pagina.", come: "Le ore timbrate sono il tempo tra entrata e uscita, pausa compresa.", perche: "Per sapere chi non timbra e in quali giorni." } },
];
/** Cosa fare per ogni tipo di riga, in una frase. */
const FARE: Record<CodiceGls, string> = {
  VUOTO: "Chiedi il giustificativo (ferie, malattia, permesso) oppure fai scrivere le ore.",
  MANCANO: "Manca un giustificativo per le ore che non tornano, oppure le ore lavorate sono incomplete.",
  TROPPE: "Nello stesso giorno c'è un giustificativo intero e anche lavoro: uno dei due è sbagliato.",
  FUORI_CONTRATTO: "Il part-time ha lavorato in un giorno che non è suo: quelle ore sono supplementari, non ordinarie.",
  ORARIO: "Controlla entrate e uscite scritte nel file.",
  RIPOSO: "Lo segnala il file stesso: troppi giorni di lavoro di fila.",
  NON_IN_ZUCCHETTI: "Va aggiunto allo Zucchetti con il suo orario standard.",
  NON_IN_PRESENZE: "È nello Zucchetti ma non nel file presenze: è cessato o manca dal file?",
  PT_DIVERSO: "Uno dei due file ha la percentuale sbagliata: vale il contratto.",
  LOG_SENZA_ORE: "Il log dice che quel giorno era in giro, ma nel file presenze non ha ore: se c'è un giustificativo, uno dei due è sbagliato.",
  ORE_SENZA_LOG: "Nel file ha ore lavorate, ma nel log di quel giorno non compare: ha lavorato davvero, o manca la riga nel log?",
  LOG_ORE_SOPRA: "Nel file ci sono più ore di quanto è durato il giro, dalla prima entrata all'ultima uscita.",
  LOG_ORE_SOTTO: "Il giro è durato molto più delle ore scritte: straordinario non imputato?",
  LOG_SENZA_NOME: "Nel log c'è un driver che nel file presenze non riconosco dal nome: controlla come è scritto.",
  MAI_TIMBRA: "Ha ore nel file ma in tutto il mese non ha mai timbrato.",
  NON_TIMBRA: "Quel giorno ha ore nel file ma nessuna timbratura.",
  TIMBRA_SENZA_ORE: "Ha timbrato, ma nel file quel giorno non ha ore lavorate.",
  DISPARI: "Manca un'entrata o un'uscita: le ore timbrate non si possono calcolare.",
  ORE_SOPRA: "Nel file ci sono più ore di quelle passate tra entrata e uscita.",
  ORE_SOTTO: "È rimasto timbrato molto più a lungo delle ore scritte: straordinario non imputato, o uscita timbrata tardi.",
};

type Caricati = { presenze?: { nome: string; dati: GiornalieroGls }; zucchetti?: { nome: string; dati: Zucchetti }; timbrature?: { nome: string; grids: SheetGrid[] }; log?: { nome: string; grids: SheetGrid[] } };

export function VerificaGlsClient() {
  const [f, setF] = useState<Caricati>({});
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState<string[]>([]);
  const [errori, setErrori] = useState<string[]>([]);
  const [aperti, setAperti] = useState<Set<CodiceGls>>(new Set());
  const [soloPersone, setSoloPersone] = useState(false);

  const aggiungi = async (files: File[]) => {
    setLavoro(true);
    const out: string[] = [], err: string[] = [];
    let nuovo: Caricati = { ...f };
    for (const file of files) {
      try {
        const g = await workbookToGrids(await file.arrayBuffer());
        if (isGiornalieroGls(g)) {
          const m = mesePresenzeGls(g);
          if (!m) throw new Error("non riconosco il mese del file presenze (manca il foglio col nome del mese)");
          const dati = leggiGiornalieroGls(g, m);
          nuovo = { ...nuovo, presenze: { nome: file.name, dati } };
          out.push(`${file.name}: presenze di ${it(m)}, ${new Set(dati.giorni.map((x) => x.cf)).size} persone`);
        } else if (isZucchetti(g)) {
          const dati = leggiZucchetti(g);
          nuovo = { ...nuovo, zucchetti: { nome: file.name, dati } };
          out.push(`${file.name}: Zucchetti di ${it(dati.mese)}, ${dati.persone.length} dipendenti${dati.persone.every((p) => !Object.keys(p.giorni).length) ? " (ancora vuoto: nessun orario scritto)" : ""}`);
        } else if (isTimbrature(g)) {
          nuovo = { ...nuovo, timbrature: { nome: file.name, grids: g } };
          out.push(`${file.name}: export delle timbrature`);
        } else if (isLogGls(g)) {
          nuovo = { ...nuovo, log: { nome: file.name, grids: g } };
          out.push(`${file.name}: log giornaliero`);
        } else err.push(`${file.name}: non lo riconosco. Servono il file presenze GLS, lo Zucchetti (foglio ORARI), il log giornaliero e l'export delle timbrature.`);
      } catch (e) { err.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    setF(nuovo); setMsg(out); setErrori(err); setLavoro(false);
  };

  const mese = f.presenze?.dati.mese ?? null;
  const timbrature = useMemo<Timbrature | null>(() => { try { return mese && f.timbrature ? leggiTimbrature(f.timbrature.grids, mese) : null; } catch { return null; } }, [f.timbrature, mese]);
  const log = useMemo<LogGls | null>(() => { try { return mese && f.log ? leggiLogGls(f.log.grids, mese) : null; } catch { return null; } }, [f.log, mese]);
  const esito = useMemo(() => (f.presenze ? verificaGls({ giornaliero: f.presenze.dati, zucchetti: f.zucchetti?.dati, timbrature, log }) : null), [f.presenze, f.zucchetti, timbrature, log]);
  const riepilogo = useMemo(() => (esito ? riepilogoVerificaGls(esito) : []), [esito]);
  const zAltroMese = !!f.zucchetti && !!mese && f.zucchetti.dati.mese !== mese;

  const scarica = () => {
    if (!esito) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csvVerificaGls(esito)], { type: "text/csv;charset=utf-8" }));
    a.download = `Verifica_GLS_${esito.mese}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  const apri = (c: CodiceGls) => setAperti((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; });

  return (
    <div className="flex flex-col gap-6">
      <Dropzone
        titolo="File GLS del mese" multiple accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={aggiungi} riservato
        testo={<>Quattro file, riconosciuti dal contenuto: <b>presenze</b> (<code className="break-all">GLS_Castel_Maggiore_-_Presenze_…_Delivery.xlsx</code>), <b>Zucchetti</b> (<code className="break-all">GLS_AAAA_MM_Castelmaggiore__Autisti.xlsm</code>) <b>log giornaliero</b> (<code className="break-all">GLS_Log_Giornaliero.xlsx</code>, foglio LOG_GIORNALIERO) e <b>timbrature</b> (l&apos;export con i fogli «Quantità verticali» e «Timbrature verticali»). Basta il file presenze per cominciare: gli altri aggiungono i loro controlli.</>}
      />
      {errori.map((e) => <p key={e} role="alert" className="rounded-control bg-red-50 px-3 py-2 text-sm text-red-800 [overflow-wrap:anywhere]">{e}</p>)}
      {msg.length > 0 && <ul className="rounded-control bg-green-50 px-3 py-2 text-sm text-green-800 [overflow-wrap:anywhere]">{msg.map((m) => <li key={m}>{m}</li>)}</ul>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([["presenze", "File presenze", "obbligatorio"], ["zucchetti", "Zucchetti", "orario di contratto"], ["log", "Log giornaliero", "chi è uscito in giro"], ["timbrature", "Timbrature", "chi timbra e quanto"]] as const).map(([k, t, d]) => (
          <div key={k} className="card min-w-0 p-3">
            <div className="text-xs text-ink-muted">{t} · {d}</div>
            <div className={`mt-1 text-sm font-semibold ${f[k] ? "text-green-700" : "text-ink-faint"}`}>{f[k] ? "caricato" : "manca"}</div>
            {f[k] && <div className="truncate text-xs text-ink-muted" title={f[k]!.nome}>{f[k]!.nome}</div>}
          </div>
        ))}
      </div>
      {zAltroMese && <p role="alert" className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800">Lo Zucchetti è di {it(f.zucchetti!.dati.mese)}, il file presenze di {it(mese!)}: i controlli sull&apos;orario di contratto non partono finché i mesi non coincidono.</p>}
      {f.log && mese && (!log || !log.giri.length) && <p role="alert" className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800">Nel log giornaliero non trovo righe di {it(mese)}.</p>}
      {timbrature === null && f.timbrature && mese && <p role="alert" className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800">Non riesco a leggere le timbrature di {it(mese)} da questo file.</p>}

      {esito && (
        <>
          <section className="card flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold">{it(esito.mese)}: {esito.richieste.length ? `${esito.richieste.length} righe da guardare` : "tutto a posto"}<Guida cosa="Il mese controllato e quante righe la verifica ha trovato da guardare." da="I file GLS del mese trascinati in questa pagina. Restano in questo browser." come="È il totale delle righe dei controlli qui sotto. I controlli che dipendono da un file non caricato non partono." perche="Per capire subito quanto lavoro c'è; l'elenco intero si scarica in CSV." /></h2>
              <button type="button" className="btn-secondary text-sm" onClick={scarica} disabled={!esito.richieste.length}>Scarica l&apos;elenco (CSV)</button>
            </div>
            <p className="text-sm text-ink-muted">
              {esito.persone.length} persone nel file presenze.
              {" "}{esito.conZucchetti ? `Orario di contratto dallo Zucchetti per ${esito.persone.filter((p) => p.inZucchetti).length} dipendenti.` : "Senza Zucchetti non controllo l'orario di contratto."}
              {" "}{esito.conLog ? `Log giornaliero: ${esito.persone.filter((p) => p.giorniLog > 0).length} driver riconosciuti.` : "Senza il log giornaliero non controllo chi è uscito in giro."}
              {" "}{esito.conTimbrature ? "Timbrature confrontate giorno per giorno." : "Senza l'export delle timbrature non controllo chi timbra."}
            </p>
          </section>

          {AREE.map((a) => {
            const voci = riepilogo.filter((r) => r.area === a.id);
            const spenta = (a.id === "TIMBRATURE" && !esito.conTimbrature) || (a.id === "ZUCCHETTI" && !esito.conZucchetti) || (a.id === "LOG" && !esito.conLog);
            return (
              <section key={a.id} className="flex flex-col gap-2">
                <div>
                  <h2 className="text-[17px] font-semibold">{a.titolo}<Guida {...a.guida} /></h2>
                  <p className="text-sm text-ink-muted">{a.cosa}</p>
                </div>
                {spenta ? <p className="card p-3 text-sm text-ink-muted">Carica il file per fare questo controllo.</p>
                  : !voci.length ? <p className="card p-3 text-sm text-green-800">Niente da segnalare.</p>
                  : voci.map((v) => {
                    const righe = esito.richieste.filter((r) => r.codice === v.codice), on = aperti.has(v.codice);
                    return (
                      <div key={v.codice} className="card overflow-x-auto p-3">
                        <button type="button" className="flex w-full flex-wrap items-baseline justify-between gap-2 text-left" onClick={() => apri(v.codice)} aria-expanded={on}>
                          <span className="font-semibold">{TITOLO[v.codice]}</span>
                          <span className="text-sm text-ink-muted">{v.righe} {v.righe === 1 ? "riga" : "righe"} · {v.persone} {v.persone === 1 ? "persona" : "persone"} · <span className="text-brand underline">{on ? "chiudi" : "apri"}</span></span>
                        </button>
                        <p className="text-sm text-ink-muted">{FARE[v.codice]}</p>
                        {on && (
                          <table className="table-base mt-2 text-sm">
                            <thead><tr><th>Persona</th><th>Tipo</th><th>Giorno</th><th>Dettaglio</th></tr></thead>
                            <tbody>{righe.map((r) => <tr key={r.chiave}><td className="whitespace-nowrap font-medium">{r.nome}</td><td>{r.tipo}</td><td className="whitespace-nowrap">{r.data ? giorno(r.data) : "tutto il mese"}</td><td>{r.breve}</td></tr>)}</tbody>
                          </table>
                        )}
                      </div>
                    );
                  })}
              </section>
            );
          })}

          {esito.conTimbrature && (
            <section className="card overflow-x-auto p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[17px] font-semibold">Ore del file e ore timbrate, persona per persona<Guida cosa="Per ogni persona: giorni lavorati, giorni timbrati, giorni senza timbratura, ore nel file presenze e ore timbrate." da="Il file presenze e l'export delle timbrature del mese, trascinati in questa pagina." come="Ore timbrate = tempo tra entrata e uscita, pausa compresa. Differenza = ore timbrate meno ore del file: è in rosso se le timbrate sono più di un'ora sotto." perche="Se le ore timbrate sono meno di quelle del file, nel file ci sono ore non coperte da timbrature." /></h2>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={soloPersone} onChange={(e) => setSoloPersone(e.target.checked)} /> solo chi ha giorni senza timbratura</label>
              </div>
              <p className="mb-2 text-sm text-ink-muted">Le ore timbrate sono il tempo tra entrata e uscita, pausa compresa: è normale che siano un po&apos; più delle ore del file. Se sono meno, nel file ci sono ore non coperte dalle timbrature.</p>
              <table className="table-base text-sm">
                <thead><tr><th>Persona</th><th>Tipo</th><th className="text-right">Giorni lavorati</th><th className="text-right">Giorni timbrati</th><th className="text-right">Senza timbratura</th><th className="text-right">Ore nel file</th><th className="text-right">Ore timbrate</th><th className="text-right">Differenza</th></tr></thead>
                <tbody>
                  {esito.persone.filter((p) => p.giorniLavorati > 0 && (!soloPersone || p.giorniSenzaTimbratura > 0)).sort((a, b) => b.giorniSenzaTimbratura - a.giorniSenzaTimbratura || a.nome.localeCompare(b.nome)).map((p) => (
                    <tr key={p.cf}>
                      <td className="whitespace-nowrap font-medium">{p.nome}</td><td>{p.tipo}</td>
                      <td className="text-right tabular-nums">{p.giorniLavorati}</td><td className="text-right tabular-nums">{p.giorniTimbrati}</td>
                      <td className={`text-right tabular-nums ${p.giorniSenzaTimbratura ? "font-semibold text-red-700" : ""}`}>{p.giorniSenzaTimbratura || "—"}</td>
                      <td className="text-right tabular-nums">{n1(p.oreFile)}</td><td className="text-right tabular-nums">{p.giorniTimbrati ? n1(p.oreTimbrate) : "—"}</td>
                      <td className={`text-right tabular-nums ${p.giorniTimbrati && p.oreTimbrate < p.oreFile - 1 ? "text-red-700" : ""}`}>{p.giorniTimbrati ? n1(p.oreTimbrate - p.oreFile) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
      {!esito && <p className="card p-4 text-sm text-ink-muted">Carica almeno il file presenze del mese.</p>}
    </div>
  );
}
