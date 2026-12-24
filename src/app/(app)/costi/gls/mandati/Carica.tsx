"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { fogliDiFile } from "@/lib/telepass/ztl";
import { leggiLogMezzi, type MezzoGiorno } from "@/domain/gls/rotte";
import { sintesiMandato, type SintesiMandato } from "@/domain/gls/anteprimaMandati";
import { QUANDO_MANDATO } from "@/domain/gls/fileGls";
import { RiepilogoMandato } from "../../../gls/file/AnteprimaMandato";
import type { AnteprimaMandato } from "@/lib/gls/mandati";
import { anteprimaDelMandato, salvaLog, salvaMandato } from "./actions";

const it = (d: string | null | undefined) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);

type Attesa = { file: File; sintesi: SintesiMandato; ant: AnteprimaMandato };

/**
 * Carica un mandato GLS: la zona di riserva, per chi segue i costi ma non può aprire File GLS, che è la casa di questi file
 * (titolare 24/12/2026). Il file si legge e si controlla nel browser per l'anteprima (stesse regole del sito); salvando, il
 * sito lo rilegge e lo ricontrolla da capo. Un file che non passa i controlli non entra: resta scritto perché.
 */
export function CaricaMandato() {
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
      const letto = sintesiMandato(bytes, f.name);
      if ("errori" in letto) {
        // il sito registra che questo file non è entrato e perché (non scrive nessun dato)
        const r = await manda(f).catch(() => null);
        setErrori([`«${f.name}» non è entrato: nel sito resta tutto com'era.`, ...(r?.esito === "ERRORE" ? r.errori : letto.errori)]);
        return;
      }
      const ant = await anteprimaDelMandato(sha, letto.sintesi.giorni, letto.sintesi.periodoAl);
      if (ant.giaCaricato) { setMsg(`«${f.name}» è già stato caricato: è lo stesso identico file, non c'è niente da fare.`); return; }
      setAttesa({ file: f, sintesi: letto.sintesi, ant });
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

  return (
    <div className="flex flex-col gap-3">
      <Dropzone titolo="Trascina qui il mandato GLS del mese" tipi={["mandato-gls"]} nonApribili={["file-gls"]} accept=".txt" lavoro={lavoro} onFiles={carica}
        testo={<>Il file di testo «E3_AL_ggmmaa.txt»: {QUANDO_MANDATO}. Il sito lo controlla riga per riga prima di salvarlo: se un totale non torna, non entra. Un file più recente sostituisce i giorni di quello di prima.</>} />
      {msg && <p className="rounded-control border border-ok/40 bg-ok-soft px-3 py-2 text-sm">{msg}</p>}
      {errori.length > 0 && (
        <div className="rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
          <p className="font-semibold">{errori[0]}</p>
          {errori.length > 1 && <ul className="mt-1 list-disc pl-5">{errori.slice(1).map((e) => <li key={e}>{e}</li>)}</ul>}
        </div>
      )}
      {attesa && (
        <div ref={daConfermare} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-2 rounded-control border-2 border-warn bg-surface p-3 outline-none">
          <NonAncoraSalvato bottone="Conferma e salva" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>{lavoro ? "Salvo…" : "Conferma e salva"}</button>
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setAttesa(null)}>Annulla</button>
          </div>
          <RiepilogoMandato nome={attesa.file.name} sintesi={attesa.sintesi} effetto={attesa.ant} />
        </div>
      )}
    </div>
  );
}

type AttesaLog = { nome: string; righe: MezzoGiorno[]; scartate: number; giorni: number; dal: string; al: string };

/**
 * Carica il «GLS Log Giornaliero»: si legge nel browser e al sito vanno solo giorno, PDA e targa (i nomi restano nel file).
 * La casa del log è File GLS, che salva anche giri e orari: questa zona è solo per chi quella pagina non la può aprire.
 */
export function CaricaLog({ finoAl }: { finoAl: string | null }) {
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

  return (
    <div className="flex flex-col gap-3">
      <Dropzone compatta riservato archivio={false} condividi={false} titolo="Trascina qui il GLS Log Giornaliero" tipi={["gls-verifica"]} nonApribili={["file-gls"]} accept=".xlsx" lavoro={lavoro} onFiles={carica}
        testo={<>Il file «GLS_Log_Giornaliero.xlsx» del deposito (foglio LOG_GIORNALIERO). Dice con che furgone è uscito ogni palmare ogni giorno: serve a sapere quali rotte sono fatte con un furgone elettrico. Al sito vanno solo giorno, codice del palmare e targa: i nomi restano nel file.{finoAl ? ` Oggi il sito arriva al ${it(finoAl)}.` : ""}</>} />
      <p className="text-sm text-ink-muted">Qui il log aggiorna solo quali rotte sono elettriche e quali normali. Per il controllo giornaliero e la giornata tipo lo deve caricare in File GLS chi segue quella pagina: aggiorna anche questa, e allora qui non serve.</p>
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
