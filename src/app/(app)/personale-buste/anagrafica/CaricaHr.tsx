"use client";

import { useEffect, useState } from "react";
import { ConfrontoPrima } from "@/components/ConfrontoPrima";
import { NonAncoraSalvato, useDaConfermare, useInVista } from "@/components/InVista";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { leggiLeogruppo, versioneDaNome, type SchedaHr } from "@/domain/personale/schedaHr";
import { salvaSchedeHr, schedeHrPrima } from "./actions";
import { SelettoreMese } from "@/components/SelettoreMese";
import { erroreSalvando } from "@/lib/erroreClient";
import { etichettaMese, meseScritto, meseSpostato, mesiTra } from "@/lib/mesi";

/** Carica il file HR "LeogruppoCompleto": il file non si salva, restano le schede. `vuota` = non c'è ancora nessuna scheda: la zona è grande. */
export function CaricaHr({ vuota = false }: { vuota?: boolean }) {
  const router = useRouter();
  const [pronto, setPronto] = useState<{ nome: string; versione: string; schede: SchedaHr[]; colonne: number; scartate: number } | null>(null);
  const [lavoro, setLavoro] = useState(false);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!pronto);
  const [msg, setMsg] = useState<{ ok: boolean; testo: string } | null>(null);
  // la zona sta in fondo alla pagina: errore ed esito vengono in vista come l'anteprima
  const esito = useInVista<HTMLParagraphElement>(!!msg);
  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(null);
    try {
      const buf = await f.arrayBuffer();
      const fogli = await fogliDelFile(buf);
      const l = leggiLeogruppo((await matriceFoglio(buf, fogli[0])) as never);
      setPronto({ nome: f.name, versione: versioneDaNome(f.name) ?? "", schede: l.schede, colonne: l.colonne.length, scartate: l.scartate });
    } catch { setMsg({ ok: false, testo: `Non riesco a leggere ${f.name}. Serve il file Excel di HR, «LeogruppoCompleto_MMAAAA…», con le colonne «Codice Fiscale» e «Cognome».` }); setPronto(null); } finally { setLavoro(false); }
  };
  const salva = async () => {
    if (!pronto) return;
    setLavoro(true);
    try {
      const r = await salvaSchedeHr({ versione: pronto.versione, nomeFile: pronto.nome, schede: pronto.schede });
      setMsg({ ok: true, testo: `Salvato ✓ ${r.persone} schede di ${meseScritto(pronto.versione)}.` }); setPronto(null); router.refresh();
    } catch (e) { setMsg({ ok: false, testo: erroreSalvando(e) }); } finally { setLavoro(false); }
  };
  const okVersione = /^20\d\d-(0[1-9]|1[0-2])$/.test(pronto?.versione ?? "");
  // confronto con l'anagrafica di prima (stesso mese se già salvata, se no l'ultima): persone per station, chi entra e chi esce
  const [prima, setPrima] = useState<Awaited<ReturnType<typeof schedeHrPrima>> | undefined>(undefined);
  useEffect(() => {
    setPrima(undefined);
    if (!pronto || !okVersione) return;
    schedeHrPrima({ versione: pronto.versione }).then(setPrima).catch(() => setPrima(null));
  }, [pronto, okVersione]);
  const adesso: Record<string, number> = {};
  for (const x of pronto?.schede ?? []) adesso[x.station || "(senza station)"] = (adesso[x.station || "(senza station)"] ?? 0) + 1;
  const questo = new Date().toISOString().slice(0, 7);
  return (
    <div id="carica" className="flex scroll-mt-28 flex-col gap-3 print:hidden">
      <Dropzone compatta={!vuota} archivio={false} riservato titolo="Anagrafica HR completa (LeogruppoCompleto)" tipi={["leogruppo"]} accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={carica}
        testo={<>Trascina <b>LeogruppoCompleto_MMAAAA_….xlsx</b>. Qui si aggiornano le schede; quante persone ci sono in Buste paga lo aggiorna Claude.</>} />
      {msg && <p ref={esito} tabIndex={-1} role={msg.ok ? "status" : "alert"} className={`scroll-mt-24 rounded-control outline-none px-4 py-3 text-sm ${msg.ok ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>{msg.testo}</p>}
      {pronto && (
        <div ref={daConfermare} tabIndex={-1} className="card flex scroll-mt-24 flex-wrap items-end gap-3 border-2 border-warn p-4 text-sm outline-none">
          <NonAncoraSalvato bottone="Salva le schede" />
          <span>{pronto.nome}: <b>{pronto.schede.length}</b> persone, {pronto.colonne} campi{pronto.scartate ? `, ${pronto.scartate} righe senza codice fiscale saltate` : ""}.</span>
          {okVersione ? <SelettoreMese etichetta="Mese del file" value={pronto.versione} mesiAvanti={1} ricorda={false} onChange={(m) => setPronto({ ...pronto, versione: m })} />
            : <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Mese del file<select className="input h-11 w-48" value="" onChange={(e) => setPronto({ ...pronto, versione: e.target.value })}><option value="">Scegli il mese…</option>{mesiTra(meseSpostato(questo, -12), meseSpostato(questo, 1)).reverse().map((m) => <option key={m} value={m}>{etichettaMese(m)}</option>)}</select></label>}
          <button type="button" className="btn-primary h-11" disabled={lavoro || !okVersione} onClick={salva}>Salva le schede{okVersione ? ` di ${meseScritto(pronto.versione)}` : ""}</button>
          {!okVersione && <span className="text-warn">Nel nome del file non c&apos;è il mese: sceglilo prima di salvare.</span>}
        </div>
      )}
      {pronto && prima && (() => {
        const vecchi = new Set(prima.cf), nuovi = new Set(pronto.schede.map((x) => x.cf));
        const entrano = [...nuovi].filter((c) => !vecchi.has(c)).length, escono = [...vecchi].filter((c) => !nuovi.has(c)).length;
        return <ConfrontoPrima titolo="Persone per station: prima e adesso" prima={prima.stesso ? `${meseScritto(prima.versione)}, già salvato` : meseScritto(prima.versione)} adesso={`file di ${meseScritto(pronto.versione)}`}
          righe={[...new Set([...Object.keys(prima.perStation), ...Object.keys(adesso)])].sort().map((st) => ({ voce: st, prima: prima.perStation[st] ?? null, adesso: adesso[st] ?? null }))}
          nota={`${entrano} persone nuove, ${escono} che non ci sono più.${prima.stesso ? " Il mese è già salvato: se salvi lo sostituisci." : ""}`} />;
      })()}
    </div>
  );
}
