"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { leggiLeogruppo, versioneDaNome, type SchedaHr } from "@/domain/personale/schedaHr";
import { salvaSchedeHr } from "./actions";

/** Carica il file HR "LeogruppoCompleto": il file non si salva, restano le schede. */
export function CaricaHr() {
  const router = useRouter();
  const [pronto, setPronto] = useState<{ nome: string; versione: string; schede: SchedaHr[]; colonne: number; scartate: number } | null>(null);
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; testo: string } | null>(null);
  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(null);
    try {
      const buf = await f.arrayBuffer();
      const fogli = await fogliDelFile(buf);
      const l = leggiLeogruppo((await matriceFoglio(buf, fogli[0])) as never);
      setPronto({ nome: f.name, versione: versioneDaNome(f.name) ?? "", schede: l.schede, colonne: l.colonne.length, scartate: l.scartate });
    } catch (e) { setMsg({ ok: false, testo: `${f.name}: ${(e as Error).message}` }); setPronto(null); } finally { setLavoro(false); }
  };
  const salva = async () => {
    if (!pronto) return;
    setLavoro(true);
    try {
      const r = await salvaSchedeHr({ versione: pronto.versione, nomeFile: pronto.nome, schede: pronto.schede });
      setMsg({ ok: true, testo: `Salvate ${r.persone} schede per ${pronto.versione}.` }); setPronto(null); router.refresh();
    } catch (e) { setMsg({ ok: false, testo: (e as Error).message }); } finally { setLavoro(false); }
  };
  const okVersione = /^20\d\d-(0[1-9]|1[0-2])$/.test(pronto?.versione ?? "");
  return (
    <div className="flex flex-col gap-3 print:hidden">
      <Dropzone archivio={false} riservato titolo="File HR dell'organico" accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={carica}
        testo={<>Trascina <b>LeogruppoCompleto_MMAAAA_….xlsx</b>. Il file non si salva: il sito tiene le schede, che vedi solo tu.</>} />
      {msg && <p className={`rounded-control px-4 py-3 text-sm ${msg.ok ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>{msg.testo}</p>}
      {pronto && (
        <div className="card flex flex-wrap items-end gap-3 p-4 text-sm">
          <span>{pronto.nome}: <b>{pronto.schede.length}</b> persone, {pronto.colonne} campi{pronto.scartate ? `, ${pronto.scartate} righe senza codice fiscale saltate` : ""}.</span>
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Mese del file (AAAA-MM)<input className="input h-10 w-32" value={pronto.versione} onChange={(e) => setPronto({ ...pronto, versione: e.target.value.trim() })} placeholder="2026-12" /></label>
          <button type="button" className="btn-primary h-10" disabled={lavoro || !okVersione} onClick={salva}>Salva le schede{okVersione ? ` di ${pronto.versione}` : ""}</button>
          {!okVersione && <span className="text-warn">Nel nome del file non c&apos;è il mese: scrivilo prima di salvare.</span>}
        </div>
      )}
    </div>
  );
}
