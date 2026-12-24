"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Dropzone } from "@/components/Dropzone";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { fogliDiFile } from "@/lib/telepass/ztl";
import { controlliMandato, decodificaMandato, leggiMandato, valoriControllo, type Mandato } from "@/domain/gls/mandato";
import { eRotta, leggiLogMezzi, type MezzoGiorno } from "@/domain/gls/rotte";
import type { AnteprimaMandato } from "@/lib/gls/mandati";
import { anteprimaDelMandato, salvaLog, salvaMandato } from "./actions";

const it = (d: string | null | undefined) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const corto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const elenco = (g: string[]) => (g.length <= 8 ? g.map(corto).join(", ") : `dal ${corto(g[0])} al ${corto(g[g.length - 1])}`);

type Attesa = { file: File; valori: ReturnType<typeof valoriControllo>; rotte: number; ant: AnteprimaMandato };

/**
 * Carica un mandato GLS. Il file si legge e si controlla nel browser per l'anteprima (stesse regole del sito); salvando, il
 * sito lo rilegge e lo ricontrolla da capo. Un file che non passa i controlli non entra: resta scritto perché.
 */
export function CaricaMandato({ puoCaricare, puoFile }: { puoCaricare: boolean; /** può aprire File GLS (chi carica i file del giorno) */ puoFile: boolean }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false), [msg, setMsg] = useState(""), [errori, setErrori] = useState<string[]>([]);
  const [attesa, setAttesa] = useState<Attesa | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!attesa);

  const manda = (f: File) => { const fd = new FormData(); fd.append("file", f); return salvaMandato(fd); };

  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(""); setErrori([]); setAttesa(null);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
      let o: Mandato | null = null, sbagli: string[] = [];
      try { o = leggiMandato(decodificaMandato(bytes).testo, f.name); sbagli = controlliMandato(o).errori; }
      catch (e) { sbagli = [`C0: ${e instanceof Error ? e.message : "il file non si legge"}`]; }
      if (!o || sbagli.length) {
        // il sito registra che questo file non è entrato e perché (non scrive nessun dato)
        const r = await manda(f).catch(() => null);
        setErrori([`«${f.name}» non è entrato: nel sito resta tutto com'era.`, ...(r?.esito === "ERRORE" ? r.errori : sbagli)]);
        return;
      }
      const giorni = [...new Set([...o.righe.map((r) => r.data), ...o.sanzioni.map((r) => r.data), ...o.magazzino.righe.map((r) => r.data)])].sort();
      const ant = await anteprimaDelMandato(sha, giorni, o.periodo_al!);
      if (ant.giaCaricato) { setMsg(`«${f.name}» è già stato caricato: è lo stesso identico file, non c'è niente da fare.`); return; }
      setAttesa({ file: f, valori: valoriControllo(o), rotte: o.righe.filter((r) => eRotta(r)).length, ant });
    } catch { setErrori([`Non riesco a leggere «${f.name}».`]); } finally { setLavoro(false); }
  };

  const salva = async () => {
    if (!attesa || lavoro) return;
    setLavoro(true); setErrori([]);
    try {
      const r = await manda(attesa.file);
      if (r.esito === "ERRORE") { setErrori([`«${attesa.file.name}» non è entrato: nel sito resta tutto com'era.`, ...r.errori]); setAttesa(null); return; }
      if (r.esito === "GIA_CARICATO") { setMsg(`«${attesa.file.name}» era già stato caricato.`); setAttesa(null); return; }
      setMsg(`Salvato «${attesa.file.name}»: ${n(r.righe)} righe dal ${it(r.periodoDal)} al ${it(r.periodoAl)}. Giorni nuovi ${r.nuovi.length}, sostituiti ${r.sostituiti.length}${r.saltati.length ? `, non toccati ${r.saltati.length} (c'erano già da un file con il periodo più lungo)` : ""}.`);
      setAttesa(null); router.refresh();
    } catch { setErrori(["Non sono riuscito a salvare: riprova."]); } finally { setLavoro(false); }
  };

  if (!puoCaricare) return <p className="text-sm text-ink-muted">Per caricare un mandato serve il permesso di eseguire i costi.</p>;
  const v = attesa?.valori, a = attesa?.ant;
  return (
    <div className="flex flex-col gap-3">
      <Dropzone titolo="Trascina qui il mandato GLS del mese" tipi={["mandato-gls"]} nonApribili={puoFile ? [] : ["file-gls"]} accept=".txt" lavoro={lavoro} onFiles={carica}
        testo={<>Il file di testo «E3_AL_ggmmaa.txt» che GLS emette per il mese (e riemette durante il mese con più giorni). Il sito lo controlla riga per riga prima di salvarlo: se un totale non torna, non entra. Un file più recente sostituisce i giorni di quello di prima.</>} />
      {msg && <p className="rounded-control border border-ok/40 bg-ok-soft px-3 py-2 text-sm">{msg}</p>}
      {errori.length > 0 && (
        <div className="rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
          <p className="font-semibold">{errori[0]}</p>
          {errori.length > 1 && <ul className="mt-1 list-disc pl-5">{errori.slice(1).map((e) => <li key={e}>{e}</li>)}</ul>}
        </div>
      )}
      {attesa && v && a && (
        <div ref={daConfermare} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-2 rounded-control border-2 border-warn bg-surface p-3 outline-none">
          <NonAncoraSalvato bottone="Conferma e salva" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>{lavoro ? "Salvo…" : "Conferma e salva"}</button>
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setAttesa(null)}>Annulla</button>
          </div>
          <p className="text-sm"><b>{attesa.file.name}</b>: mandato dal <b>{it(v.dal)}</b> al <b>{it(v.al)}</b>. Tutti i controlli sono passati: i totali di ogni blocco, della società, delle sanzioni e del magazzino tornano con le righe.</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm sm:grid-cols-3">
            <li><b>{n(attesa.rotte)}</b> rotte</li><li><b>{n(v.cons_affid)}</b> spedizioni affidate</li><li><b>{n(v.cons_fatte + v.cons_shop)}</b> consegnate</li>
            <li><b>{n(v.rit_fatti)}</b> ritiri fatti</li><li><b>{v.n_sanzioni}</b> sanzioni ({n(v.tot_sanzioni)} €)</li><li><b>{n(v.righe)}</b> righe, {v.giorni} giorni</li>
          </ul>
          <p className="text-sm">
            {a.nuovi.length > 0 && <>Giorni nuovi: <b>{a.nuovi.length}</b> ({elenco(a.nuovi)}). </>}
            {a.sostituiti.length > 0 && <>Giorni che <b>sostituiscono</b> quelli già caricati: <b>{a.sostituiti.length}</b> ({elenco(a.sostituiti)}). </>}
            {a.saltati.length > 0 && <>Giorni che <b>non tocco</b>, perché li ho già da un file con il periodo più lungo: <b>{a.saltati.length}</b> ({elenco(a.saltati)}). </>}
            {a.nuovi.length + a.sostituiti.length === 0 && <b>Non c&apos;è niente di nuovo: salvando si registra solo che il file è stato caricato.</b>}
          </p>
        </div>
      )}
    </div>
  );
}

type AttesaLog = { nome: string; righe: MezzoGiorno[]; scartate: number; giorni: number; dal: string; al: string };

/**
 * Carica il «GLS Log Giornaliero»: si legge nel browser e al sito vanno solo giorno, PDA e targa (i nomi restano nel file).
 * La casa del log è File GLS, che salva anche giri e orari: qui si dice, con il collegamento a chi può aprirla (`puoFile`).
 */
export function CaricaLog({ puoCaricare, finoAl, puoFile }: { puoCaricare: boolean; finoAl: string | null; puoFile: boolean }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false), [msg, setMsg] = useState(""), [errore, setErrore] = useState("");
  const [attesa, setAttesa] = useState<AttesaLog | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!attesa);

  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(""); setErrore(""); setAttesa(null);
    try {
      const fogli = await fogliDiFile(f);
      const foglio = fogli.find((x) => x.name.trim().toUpperCase() === "LOG_GIORNALIERO");
      const letto = foglio ? leggiLogMezzi(foglio.rows as never) : null;
      if (!letto || !letto.righe.length) { setErrore(`In «${f.name}» non trovo il foglio LOG_GIORNALIERO con le colonne DATA, COD e TARGA.`); return; }
      const giorni = [...new Set(letto.righe.map((r) => r.giorno))].sort();
      setAttesa({ nome: f.name, righe: letto.righe, scartate: letto.scartate, giorni: giorni.length, dal: giorni[0], al: giorni[giorni.length - 1] });
    } catch { setErrore(`Non riesco a leggere «${f.name}».`); } finally { setLavoro(false); }
  };
  const salva = async () => {
    if (!attesa || lavoro) return;
    setLavoro(true); setErrore("");
    try {
      const r = await salvaLog(attesa.righe, attesa.nome);
      if (!r.ok) { setErrore(r.errore); return; }
      setMsg(`Salvato «${attesa.nome}»: il furgone di ${n(r.righe)} uscite, ${r.giorni} giorni.`); setAttesa(null); router.refresh();
    } catch { setErrore("Non sono riuscito a salvare: riprova."); } finally { setLavoro(false); }
  };

  if (!puoCaricare) return null;
  return (
    <div className="flex flex-col gap-3">
      <Dropzone compatta riservato archivio={false} condividi={false} titolo="Trascina qui il GLS Log Giornaliero" tipi={["gls-verifica"]} nonApribili={puoFile ? [] : ["file-gls"]} accept=".xlsx" lavoro={lavoro} onFiles={carica}
        testo={<>Il file «GLS_Log_Giornaliero.xlsx» del deposito (foglio LOG_GIORNALIERO). Dice con che furgone è uscito ogni palmare ogni giorno: serve a sapere quali rotte sono fatte con un furgone elettrico. Al sito vanno solo giorno, codice del palmare e targa: i nomi restano nel file.{finoAl ? ` Oggi il sito arriva al ${it(finoAl)}.` : ""}</>} />
      <p className="text-sm text-ink-muted">Qui il log aggiorna solo quali rotte sono elettriche e quali normali. Per il controllo giornaliero e la giornata tipo va caricato anche in {puoFile ? <Link className="text-brand underline" href="/gls/file#carica">File GLS</Link> : "File GLS"}, che aggiorna anche questa pagina: se lo carichi lì, qui non serve.</p>
      {msg && <p className="rounded-control border border-ok/40 bg-ok-soft px-3 py-2 text-sm">{msg}</p>}
      {errore && <p className="rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{errore}</p>}
      {attesa && (
        <div ref={daConfermare} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-2 rounded-control border-2 border-warn bg-surface p-3 outline-none">
          <NonAncoraSalvato bottone="Conferma e salva" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>{lavoro ? "Salvo…" : "Conferma e salva"}</button>
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setAttesa(null)}>Annulla</button>
          </div>
          <p className="text-sm"><b>{attesa.nome}</b>: {n(attesa.righe.length)} uscite con la targa, {attesa.giorni} giorni dal {it(attesa.dal)} al {it(attesa.al)}. I giorni del file sostituiscono quelli già salvati; gli altri restano.{attesa.scartate > 0 && ` ${attesa.scartate} righe senza una targa leggibile non si caricano.`}</p>
        </div>
      )}
    </div>
  );
}
