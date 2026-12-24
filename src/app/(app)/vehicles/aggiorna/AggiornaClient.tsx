"use client";

import Link from "next/link";
import { useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { leggiFattureAld, leggiFattureArval, leggiFattureAvis, leggiFattureEuropcar, leggiFattureHertz, leggiFattureNoleggiare, leggiListaAttivi, leggiListaCessati, type Matrice } from "@/lib/flotta/leggi";
import type { CessatoRiga, FatturaRiga, ListaRiga } from "@/domain/flotta/riconcilia";
import { leggiFatturaEuropcar, meseDaNome } from "@/domain/flotta/fattureNoleggio";
import { useAvvisoUscita } from "@/components/Percorso";
import { NonAncoraSalvato, useInVista } from "@/components/InVista";
import { avvisoCostoMese, costoDellaFattura, improntaFile, puntoFatture, puntoLista, restaDaSalvare, type CostoSalvato, type Punto } from "./sintesi";
import { anteprimaFlotta, applicaFlotta, fatturaNoleggioPrima, salvaCanoniStimati, type AnteprimaFlotta } from "./actions";

type Esito = Awaited<ReturnType<typeof applicaFlotta>>;
const eur = (v: number | null) => (v === null ? "—" : v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const LETTORI: [FatturaRiga["fornitore"], (m: Matrice) => FatturaRiga[]][] = [["ALD", leggiFattureAld], ["ARVAL", leggiFattureArval], ["AVIS", leggiFattureAvis], ["EUROPCAR", leggiFattureEuropcar], ["HERTZ", leggiFattureHertz], ["NOLEGGIARE", leggiFattureNoleggiare]];

function Tabella({ id, titolo, col, righe, vuoto }: { id?: string; titolo: string; col: string[]; righe: (string | number | null)[][]; vuoto?: string }) {
  return (
    <details id={id} className="card scroll-mt-4 p-4" open={righe.length > 0 && righe.length <= 20}>
      <summary className="cursor-pointer font-semibold">{titolo} ({righe.length})</summary>
      {righe.length ? (
        <div className="mt-2 max-h-96 overflow-auto"><table className="table-base text-sm">
          <thead><tr>{col.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{righe.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === "number" ? "text-right font-mono" : ""}>{typeof v === "number" ? eur(v) : v ?? "—"}</td>)}</tr>)}</tbody>
        </table></div>
      ) : <p className="mt-1 text-sm text-ink-muted">{vuoto ?? "Nessuna."}</p>}
    </details>
  );
}

/** Il sito ha già il costo del mese di questa fattura? null = non si sa (mese non scritto nel nome, o il sito non ha risposto). */
async function costoGiaNelSito(mese: string | null): Promise<boolean | null> {
  if (!mese) return null;
  try { return (await fatturaNoleggioPrima({ mese }))?.stesso ?? false; } catch { return null; }
}

/** dal numero della tessera alla tabella con lo stesso nome: la apre (se chiusa) e ci porta */
const apriTabella = (id: string) => {
  const el = document.getElementById(id);
  if (el instanceof HTMLDetailsElement) el.open = true;
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
};

const COLORE: Record<Punto["stato"], string> = { "da-caricare": "", letto: "font-semibold text-warn", fatto: "text-ok" };

/** `riconsegne` e `costi`: le pagine del passo dopo che chi guarda può aprire. `costiSalvati`: le fatture salvate come costo del mese da quando la pagina è aperta. */
export function AggiornaClient({ riconsegne, costi, costiSalvati, onCostoMese }: { riconsegne: boolean; costi: boolean; costiSalvati: CostoSalvato[]; onCostoMese: (f: File) => void }) {
  const [lista, setLista] = useState<{ nome: string; attivi: ListaRiga[]; cessati: CessatoRiga[]; /** già applicata al sito con questa pagina aperta */ applicata: boolean } | null>(null);
  const [fatture, setFatture] = useState<{ nome: string; fornitore: string; righe: FatturaRiga[]; file: File; costoMese: boolean; mese: string | null; nelSito: boolean | null; applicata: boolean }[]>([]);
  const [preferisciSito, setPreferisciSito] = useState(true);
  const [ante, setAnte] = useState<AnteprimaFlotta | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);
  const [scelte, setScelte] = useState<Set<string>>(new Set());
  const [manuali, setManuali] = useState<Record<string, string>>({});
  const [lavoro, setLavoro] = useState(false);
  const [stato, setStato] = useState("");
  const [msg, setMsg] = useState<string[]>([]);
  const [errore, setErrore] = useState<string | null>(null);

  const lette = fatture.map((f) => ({ nome: f.nome, fornitore: f.fornitore, righe: f.righe.length, mese: f.mese, applicata: f.applicata, costo: costoDellaFattura(f, improntaFile(f.file), costiSalvati) }));
  const listaApplicata = !!lista?.applicata;
  const passoLista = puntoLista(lista?.nome ?? null, listaApplicata), passoFatture = puntoFatture(lette, listaApplicata);
  const tuttoApplicato = listaApplicata && lette.every((f) => f.applicata);
  const daCostoMese = fatture.map((f, i) => ({ file: f.file, lettura: lette[i] })).filter((x) => x.lettura.costo !== "no" && x.lettura.costo !== "salvato");
  const stimeScelte = esito ? esito.stime.filter((s) => scelte.has(s.targa)).length : 0;
  // un avviso solo per tutta la parte: file letti e non applicati, poi canoni stimati scelti e non salvati
  useAvvisoUscita(restaDaSalvare({ lista: !!lista, listaApplicata, fatture: lette, stimeScelte }));
  const anteprimaInVista = useInVista<HTMLElement>(!!ante);

  const carica = async (files: File[]) => {
    setLavoro(true); setErrore(null); setAnte(null); setEsito(null);
    const out: string[] = [];
    for (const f of files) {
      try {
        setStato(`Lettura di ${f.name}…`);
        const buf = await f.arrayBuffer();
        const fogli = await fogliDelFile(buf);
        const trova = (n: string) => fogli.find((x) => x.trim().toLowerCase() === n);
        if (trova("attivi") && trova("cessati")) {
          const attivi = leggiListaAttivi(await matriceFoglio(buf, trova("attivi")!));
          const cessati = leggiListaCessati(await matriceFoglio(buf, trova("cessati")!));
          setLista({ nome: f.name, attivi, cessati, applicata: false });
          out.push(`${f.name}: Lista Targhe, ${attivi.length} attivi, ${cessati.length} righe nei Cessati`);
          continue;
        }
        let best: { fornitore: FatturaRiga["fornitore"]; righe: FatturaRiga[] } | null = null, costoMese = false;
        for (const nome of fogli.slice(0, 6)) {
          const m = await matriceFoglio(buf, nome);
          try { costoMese ||= leggiFatturaEuropcar(m).length > 0; } catch { /* non è la fattura del mese di Europcar */ }
          for (const [fornitore, leggi] of LETTORI) {
            try { const r = leggi(m); if (r.length && (!best || r.length > best.righe.length)) best = { fornitore, righe: r }; } catch { /* non è questo fornitore */ }
          }
        }
        if (!best) throw new Error("non è una Lista Targhe né una fattura ALD, Arval, Avis o Europcar riconosciuta");
        const perIlMese = costoMese && best.fornitore === "EUROPCAR", mese = perIlMese ? meseDaNome(f.name) : null;
        const nuova = { nome: f.name, fornitore: best.fornitore, righe: best.righe, file: f, costoMese: perIlMese, mese, nelSito: perIlMese ? await costoGiaNelSito(mese) : null, applicata: false };
        setFatture((x) => [...x.filter((y) => y.nome !== f.name), nuova]);
        out.push(`${f.name}: fatture ${best.fornitore}, ${best.righe.length} righe`);
      } catch (e) { out.push(`${f.name}: ${(e as Error).message}`); }
    }
    setStato(""); setMsg(out); setLavoro(false);
  };

  const payload = () => ({
    lista: lista!.attivi, cessati: lista!.cessati, fatture: fatture.flatMap((f) => f.righe), preferisciSito,
    fonte: [lista!.nome, ...fatture.map((f) => f.nome)].join(", "),
  });
  const anteprima = async () => {
    setLavoro(true); setErrore(null); setEsito(null); setStato("Confronto con il sito…");
    try { setAnte(await anteprimaFlotta(payload())); } catch (e) { setErrore((e as Error).message); } finally { setLavoro(false); setStato(""); }
  };
  const applica = async () => {
    if (!ante || !confirm(`Applico sul sito: ${ante.conteggi.crea} nuove, ${ante.conteggi.riattiva} riattivate, ${ante.conteggi.aggiorna} aggiornate, ${ante.conteggi.dismetti} dismesse. Procedo?`)) return;
    setLavoro(true); setErrore(null); setStato("Scrittura sul sito in una transazione…");
    try {
      const r = await applicaFlotta(payload(), ante.firma);
      setLista((l) => l && { ...l, applicata: true }); setFatture((x) => x.map((f) => ({ ...f, applicata: true })));
      setEsito(r); setScelte(new Set(r.stime.filter((s) => s.canone !== null).map((s) => s.targa))); setAnte(null);
    } catch (e) { setErrore((e as Error).message); } finally { setLavoro(false); setStato(""); }
  };
  const salvaStime = async () => {
    if (!esito) return;
    const num = (t: string) => Number((manuali[t] ?? "").replace(/\./g, "").replace(",", "."));
    const s = esito.stime.filter((x) => scelte.has(x.targa)).map((x) => (x.canone !== null ? { targa: x.targa, canone: x.canone, base: x.base } : { targa: x.targa, canone: num(x.targa), base: "canone inserito a mano" })).filter((x) => x.canone > 0);
    setLavoro(true);
    try { await salvaCanoniStimati(s); setEsito({ ...esito, stime: esito.stime.filter((x) => !scelte.has(x.targa)) }); setMsg([`${s.length} canoni stimati salvati: nella nota del mezzo c'è da dove vengono.`]); }
    catch (e) { setErrore((e as Error).message); } finally { setLavoro(false); }
  };

  const c = ante?.conteggi;
  return (
    <div className="flex flex-col gap-5">
      <section className="card p-4 md:p-5">
        <ol className="flex flex-col gap-1 text-sm">
          <li className={COLORE[passoLista.stato]}>{passoLista.stato === "fatto" ? "✓" : "1."} Lista Targhe (fogli Attivi e Cessati){passoLista.testo && ` — ${passoLista.testo}`}</li>
          <li className={COLORE[passoFatture.stato] || "text-ink-muted"}>{passoFatture.stato === "fatto" ? "✓" : "2."} Fatture dei noleggiatori (facoltative: ALD YTD, Arval mese, Avis YTD, Europcar mese, Hertz mese, Noleggiare YTD){passoFatture.testo && ` — ${passoFatture.testo}`}</li>
        </ol>
        <label className="mt-3 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={preferisciSito} onChange={(e) => setPreferisciSito(e.target.checked)} />
          <span>Se una targa non ha fattura, <b>tieni il canone già sul sito</b> invece della tariffa della Lista (consigliato: spesso viene da una fattura di prima)</span>
        </label>
      </section>

      <Dropzone titolo="File della flotta" tipi={["lista-targhe", "fattura-europcar"]} aiuto="flotta.aggiorna.file" multiple accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={carica}
        testo={<>Trascina la <b>Lista Targhe</b> e, se le hai, le <b>fatture dei noleggiatori</b>. Il tipo si riconosce dal contenuto; i file non si salvano.</>} />
      {stato && <p className="text-sm text-ink-muted">{stato}</p>}
      {msg.length > 0 && <ul className="text-sm text-ink-muted">{msg.map((m) => <li key={m}>{m}</li>)}</ul>}
      {errore && <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}

      {daCostoMese.map(({ file, lettura }) => { const giaSalvato = lettura.costo === "nel-sito"; return (
        <div key={improntaFile(file)} role="status" className={`flex flex-wrap items-center gap-3 rounded-control px-4 py-3 text-sm ${giaSalvato ? "border border-line" : "bg-warn-soft text-warn"}`}>
          <span className="min-w-0 flex-1 basis-64"><b className="break-all">{lettura.nome}</b>: {avvisoCostoMese(lettura, listaApplicata)}</span>
          <button type="button" className={giaSalvato ? "btn-secondary" : "btn-primary"} disabled={lavoro} onClick={() => onCostoMese(file)}>{giaSalvato ? "Salvalo di nuovo" : "Salvalo come costo del mese"}</button>
        </div>
      ); })}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary" disabled={!lista || lavoro} onClick={anteprima}>Anteprima delle modifiche</button><Aiuto k="flotta.aggiorna.anteprima" />
        {(lista || fatture.length > 0) && !esito && <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => { setLista(null); setFatture([]); setAnte(null); setMsg([]); setErrore(null); }}>Togli i file letti</button>}
      </div>

      {ante && c && (
        <section ref={anteprimaInVista} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-3 outline-none">
          <div className={`card flex flex-wrap items-center gap-2 p-4 ${tuttoApplicato ? "" : "border-2 border-warn"}`}>
            {tuttoApplicato ? <p className="w-full text-sm">Questi file li hai già applicati al sito: premi di nuovo «Applica sul sito» solo se qui sotto vedi una modifica che vuoi.</p>
              : <NonAncoraSalvato bottone="Applica sul sito" piu={fatture.length > 0} />}
            <button type="button" className="btn-primary" disabled={lavoro || ante.senzaStation.length > 0} onClick={applica}>Applica sul sito</button><Aiuto k="flotta.aggiorna.applica" />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {([
              ["Nuove", c.crea, "Targhe della Lista Attivi che sul sito non ci sono: verranno create.", "agg-nuove", ante.crea],
              ["Riattivate", c.riattiva, "Targhe della Lista Attivi che sul sito sono dismesse: tornano attive, con i dati della Lista.", "agg-riattivate", ante.riattiva],
              ["Aggiornate", c.aggiorna, "Targhe della Lista Attivi già sul sito con almeno un dato diverso (station, stato, contratto, canone…): si aggiornano.", "agg-aggiornate", ante.aggiorna],
              ["Da dismettere", c.dismetti, "Targhe non dismesse sul sito che non sono nella Lista Attivi ma sono nei Cessati: verranno dismesse.", "agg-dismettere", ante.dismetti],
              ["Da verificare", c.daVerificare, "Targhe non dismesse sul sito che non sono né nella Lista Attivi né nei Cessati: restano come sono, vanno controllate a mano.", "agg-verificare", ante.daVerificare],
            ] as [string, number, string, string, { targa: string; station: string | null }[]][]).map(([l, n, come, id, xs]) => (
              <div key={l} className="group card relative p-3"><div className="text-xs text-ink-muted">{l}<Guida cosa={`Quante targhe sono «${l.toLowerCase()}» in questa anteprima. L'elenco è nella tabella con lo stesso nome qui sotto.`} da="La Lista Targhe del noleggiatore (fogli Attivi e Cessati) e le fatture caricate qui sopra, confrontate con l'anagrafica dei veicoli del sito." come={`${come} Tocca il numero per aprire la tabella «${l}» qui sotto.`} perche="Per vedere cosa cambierà sul sito prima di premere «Applica sul sito»." /></div>
                <button type="button" className="text-2xl font-bold tabular-nums hover:text-brand hover:underline" aria-label={`${l}: ${n}. Apri la tabella`} onClick={() => apriTabella(id)}>{n}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
                {xs.length > 0 && xs.length <= 12 && <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(280px,80vw)] rounded-control border border-line bg-surface-raised p-2 text-sm shadow-lg group-focus-within:block group-hover:block">{xs.map((x) => <span key={x.targa} className="flex justify-between gap-4"><span className="font-mono">{x.targa}</span><span className="text-ink-muted">{x.station ?? "—"}</span></span>)}</div>}
              </div>
            ))}
          </div>
          {ante.senzaStation.length > 0 && <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">Station non presenti sul sito: {ante.senzaStation.join(", ")}. Aggiungile in Configurazione prima di applicare.</p>}
          <Tabella id="agg-nuove" titolo="Nuove" col={["Targa", "Station", "Stato", "Società", "Modello", "Inizio", "Canone €/mese", "Da dove"]} righe={ante.crea.map((x) => [x.targa, x.station, x.stato, x.societa, x.modello, x.inizio, x.canone, x.fonte])} />
          <Tabella id="agg-riattivate" titolo="Riattivate" col={["Targa", "Station", "Cambi"]} righe={ante.riattiva.map((x) => [x.targa, x.station, x.cambi])} />
          <Tabella id="agg-aggiornate" titolo="Aggiornate" col={["Targa", "Station", "Cambi"]} righe={ante.aggiorna.map((x) => [x.targa, x.station, x.cambi])} />
          <Tabella id="agg-dismettere" titolo="Da dismettere (sono nei Cessati)" col={["Targa", "Station", "Stato", "Società", "Cessata il"]} righe={ante.dismetti.map((x) => [x.targa, x.station, x.stato, x.societa, x.fine])} />
          <Tabella id="agg-verificare" titolo="Da verificare (attive sul sito, né in Attivi né in Cessati: restano come sono)" col={["Targa", "Station", "Stato", "Motivo"]} righe={ante.daVerificare.map((x) => [x.targa, x.station, x.stato, x.motivo])} />
          <Tabella titolo="Anomalie da contestare o controllare (non cambiano il sito)" col={["Tipo", "Targa", "Fornitore", "Mese", "Importo", "Dettaglio"]} righe={ante.dettaglioAnomalie.map((a) => [a.tipo, a.targa, a.fornitore, a.mese, a.importo, a.dettaglio])} />
        </section>
      )}

      {esito && (
        <section className="flex flex-col gap-3">
          <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">✓ Flotta aggiornata. Nomi uniformati su {esito.nomi} veicoli.</p>
          <div className="card p-4 text-sm">
            <h2 className="mb-2 text-[19px] font-semibold">Controllo dopo la scrittura</h2>
            <ul className="flex flex-col gap-1">
              <li className={esito.controlli.listaNonSulSito.length ? "text-danger" : "text-ok"}>Targhe della Lista non attive sul sito: {esito.controlli.listaNonSulSito.length || "nessuna"} {esito.controlli.listaNonSulSito.join(", ")}</li>
              <li className={esito.controlli.sitoNonInLista.length ? "text-warn" : "text-ok"}>Attive sul sito ma non in Lista: {esito.controlli.sitoNonInLista.length || "nessuna"} {esito.controlli.sitoNonInLista.join(", ")}</li>
              <li className={esito.controlli.doppie.length ? "text-danger" : "text-ok"}>Targhe doppie: {esito.controlli.doppie.length || "nessuna"} {esito.controlli.doppie.join(", ")}</li>
              <li className={esito.controlli.sostitutiviConCanone.length ? "text-danger" : "text-ok"}>Sostitutivi con canone (non si pagano): {esito.controlli.sostitutiviConCanone.length || "nessuno"}</li>
              <li className={esito.controlli.attiviSenzaCanone.length ? "text-warn" : "text-ok"}>Attivi senza canone: {esito.controlli.attiviSenzaCanone.length || "nessuno"}</li>
            </ul>
          </div>
          {esito.stime.length > 0 && (
            <div className={`card p-4 text-sm ${stimeScelte ? "border-2 border-warn" : ""}`}>
              <h2 className="mb-1 text-[19px] font-semibold">Canoni stimati per gli attivi senza canone</h2>
              {stimeScelte > 0 && <p className="mb-1 font-semibold text-warn">{stimeScelte === 1 ? "Un canone scelto, non ancora salvato" : `${stimeScelte} canoni scelti, non ancora salvati`}: premi il pulsante qui sotto, o togli la spunta a quelli che non vuoi.</p>}
              <p className="mb-2 text-ink-muted">Mediana dei mezzi uguali (stessa società, modello e contratto). Scegli quali salvare: la prima fattura li sostituisce.</p>
              <div className="max-h-96 overflow-auto"><table className="table-base">
                <thead><tr><th /><th>Targa</th><th>Società</th><th>Modello</th><th>Tipo</th><th className="text-right">€/mese</th><th>Base</th></tr></thead>
                <tbody>{esito.stime.map((s) => (
                  <tr key={s.targa}><td><input type="checkbox" className="h-4 w-4" disabled={s.canone === null && !(Number((manuali[s.targa] ?? "").replace(",", ".")) > 0)} checked={scelte.has(s.targa)} aria-label={`Salva il canone di ${s.targa}`}
                    onChange={(e) => { const n = new Set(scelte); if (e.target.checked) n.add(s.targa); else n.delete(s.targa); setScelte(n); }} /></td>
                    <td>{s.targa}</td><td>{s.societa}</td><td>{s.modello}</td><td>{s.tipo}</td><td className="text-right font-mono">{s.canone !== null ? eur(s.canone) : (
                      <input className="input h-9 w-24 text-right" inputMode="decimal" placeholder="€/mese" aria-label={`Canone di ${s.targa}`} value={manuali[s.targa] ?? ""}
                        onChange={(e) => { setManuali({ ...manuali, [s.targa]: e.target.value }); const n = new Set(scelte); if (Number(e.target.value.replace(",", ".")) > 0) n.add(s.targa); else n.delete(s.targa); setScelte(n); }} />
                    )}</td><td className="text-xs">{s.canone === null ? "nessun mezzo simile: scrivilo a mano (es. dal preventivo)" : s.base}</td></tr>
                ))}</tbody>
              </table></div>
              <button type="button" className="btn-primary mt-3" disabled={lavoro || stimeScelte === 0} onClick={salvaStime}>{stimeScelte === 1 ? "Salva 1 canone stimato" : `Salva ${stimeScelte} canoni stimati`}</button>
            </div>
          )}
          {(riconsegne || costi) && (
            <div className="card flex flex-wrap items-center gap-2 p-4 text-sm">
              <span className="mr-auto font-semibold">{esito.stime.length > 0 ? "Salvati i canoni che ti servono, il passo dopo:" : "Il passo dopo:"}</span>
              {riconsegne && <Link href="/vehicles/riconsegne" className="btn-secondary">Guarda le riconsegne</Link>}
              {costi && <Link href="/vehicles/costi" className="btn-secondary">Guarda il costo del mese</Link>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
