"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { fogliDiFile } from "@/lib/telepass/ztl";
import { leggiRegistro, type Certificato } from "@/domain/personale/certificati";
import { PassoDopo } from "@/components/PassoDopo";
import { PASSO } from "@/domain/percorsi/percorso";
import { certificatiGiaSalvati, salvaCertificati } from "./actions";

const it = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
type Attesa = { nomeFile: string; righe: Certificato[]; altri: number; scartate: number; nuovi: number; da: string | null; a: string | null; perStation: [string, number, number][] };

/**
 * Carica un file del registro dei certificati. Si legge nel browser: al sito vanno **solo le righe delle nostre
 * station**, quelle degli altri clienti si contano e restano sul computer. Prima di salvare, l'anteprima dice quanti
 * certificati sono nuovi (i file sono cumulativi: molti ci sono già).
 */
export function CaricaRegistro({ finoAl }: { finoAl: string | null }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false), [msg, setMsg] = useState(""), [errore, setErrore] = useState("");
  const [attesa, setAttesa] = useState<Attesa | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!attesa);

  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(""); setErrore(""); setAttesa(null);
    try {
      const letto = (await fogliDiFile(f)).map((x) => leggiRegistro(x.rows)).find((x) => x !== null);
      if (!letto) { setErrore(`«${f.name}» non è il registro dei certificati: mancano le colonne «Num. Cert.», «Codice Fiscale», «APPALTO» e «Iniz./Cont./Ricad./Ricovero».`); return; }
      if (!letto.nostri.length) { setErrore(`In «${f.name}» non c'è nessuna riga delle nostre station (${letto.altri} righe di altri clienti).`); return; }
      const gia = new Set(await certificatiGiaSalvati(letto.nostri.map((c) => c.numero)));
      const st = [...new Set(letto.nostri.map((c) => c.station))].sort((a, b) => Number(a === "GLS") - Number(b === "GLS") || a.localeCompare(b));
      setAttesa({ nomeFile: f.name, righe: letto.nostri, altri: letto.altri, scartate: letto.scartate, nuovi: letto.nostri.filter((c) => !gia.has(c.numero)).length, da: letto.rilascioDa, a: letto.rilascioA,
        perStation: st.map((s) => [s, letto.nostri.filter((c) => c.station === s).length, letto.nostri.filter((c) => c.station === s && !gia.has(c.numero)).length]) });
    } catch { setErrore(`Non riesco a leggere «${f.name}».`); } finally { setLavoro(false); }
  };

  const salva = async () => {
    if (!attesa || lavoro) return;
    setLavoro(true); setErrore("");
    try {
      const r = await salvaCertificati(attesa.righe, attesa.nomeFile);
      if (!r.ok) { setErrore(r.errore); return; }
      setMsg(`Salvato «${attesa.nomeFile}»: ${r.nuovi} certificati nuovi, ${r.gia} c'erano già.`); setAttesa(null); router.refresh();
    } catch { setErrore("Non sono riuscito a salvare: riprova."); } finally { setLavoro(false); }
  };

  return (
    <div className="flex flex-col gap-3">
      <Dropzone compatta riservato archivio={false} condividi={false} titolo="Trascina qui il registro dei certificati di malattia" tipi={["certificati-malattia"]} accept=".xlsx" lavoro={lavoro} onFiles={carica}
        testo={<>Il file «Malattie …» dell&apos;azienda (basta l&apos;ultima versione del mese: ogni file contiene anche le precedenti). Si salvano solo le righe delle nostre station; le altre non lasciano questo computer.{finoAl ? ` Oggi il registro arriva ai certificati rilasciati il ${it(finoAl)}.` : ""}</>} />
      {msg && <p className="rounded-control border border-ok/40 bg-ok-soft px-3 py-2 text-sm">{msg}</p>}
      {msg && <PassoDopo quando="Adesso rifai il controllo dei tracking con i certificati nuovi" passo={PASSO.verifica()} />}
      {errore && <p className="rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{errore}</p>}
      {attesa && (
        <div ref={daConfermare} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-2 rounded-control border-2 border-warn bg-surface p-3 outline-none">
          <NonAncoraSalvato bottone="Conferma e salva" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>{lavoro ? "Salvo…" : "Conferma e salva"}</button>
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setAttesa(null)}>Annulla</button>
          </div>
          <p className="text-sm"><b>{attesa.nomeFile}</b>: {attesa.righe.length} certificati delle nostre station, rilasciati dal {it(attesa.da)} al {it(attesa.a)}. <b>{attesa.nuovi} sono nuovi</b>, {attesa.righe.length - attesa.nuovi} il sito li ha già. {attesa.altri} righe di altri clienti non vengono caricate{attesa.scartate ? `; ${attesa.scartate} righe nostre senza numero o senza data sono scartate` : ""}.</p>
          {attesa.nuovi === 0 && <p className="text-sm font-medium">Non c&apos;è niente di nuovo: salvando si registra solo che il file è stato caricato.</p>}
          <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm sm:grid-cols-4">
            {attesa.perStation.map(([s, n, nu]) => <li key={s}><b>{s}</b> {n} <span className="text-ink-muted">({nu} nuovi)</span></li>)}
            <li className="font-bold">Totale {attesa.righe.length} <span className="font-normal text-ink-muted">({attesa.nuovi} nuovi)</span></li>
          </ul>
        </div>
      )}
    </div>
  );
}
