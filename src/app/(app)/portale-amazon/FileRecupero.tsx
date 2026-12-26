"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Lotto } from "@/lib/portale-sync/lotto";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { erroreSalvando } from "@/lib/erroreClient";
import { nomeDato } from "@/domain/giroSecondo";
import { chiudiGiro, salvaLottoGiro } from "./actions";

type FileGiro = { formato: string; giroId: string; dsp: string; creatoIl: string; lotti: Lotto[] };

async function leggi(f: File): Promise<FileGiro> {
  const head = new Uint8Array(await f.slice(0, 2).arrayBuffer());
  const gz = head[0] === 0x1f && head[1] === 0x8b;
  const testo = gz ? await new Response(f.stream().pipeThrough(new DecompressionStream("gzip"))).text() : await f.text();
  const x = JSON.parse(testo) as FileGiro;
  if (x.formato !== "fleetdsp-giro-file/v1" || !Array.isArray(x.lotti) || !/^[0-9a-f-]{36}$/.test(x.giroId)) throw new Error("Questo file non è del giro di recupero: serve recupero_portale_….json.gz.");
  return x;
}

/** Caricamento del file del giro di recupero: stessi lotti e stesso salvataggio del giro normale, uno alla volta. */
export function FileRecupero() {
  const router = useRouter();
  const [file, setFile] = useState<FileGiro | null>(null);
  const [stato, setStato] = useState("");
  const [lavoro, setLavoro] = useState(false);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!file);
  const riepilogo = file ? Object.entries(file.lotti.reduce<Record<string, { lotti: number; righe: number; errori: number }>>((m, l) => {
    const x = (m[l.fonte] ??= { lotti: 0, righe: 0, errori: 0 }); x.lotti++; x.righe += l.righe.length; if (l.esito === "errore") x.errori++; return m;
  }, {})) : [];
  const carica = async () => {
    if (!file) return;
    setLavoro(true);
    const esito = { chiamate: file.lotti.length, salvate: 0, errori: 0, righeStazione: 0, righeDriver: 0, righeRotte: 0, periodoDa: "", periodoA: "", fermato: null as string | null };
    try {
      for (const [i, l] of file.lotti.entries()) {
        setStato(`Salvo ${i + 1} di ${file.lotti.length}: non chiudere la pagina…`);
        const r = await salvaLottoGiro(l);
        esito.salvate += r.salvate;
        if (l.esito === "errore") esito.errori++;
        if (l.fonte === "stazione_giorno") esito.righeStazione += r.salvate;
        if (l.fonte === "driver_giorno") esito.righeDriver += r.salvate;
        if (l.fonte === "rotte_giorno") esito.righeRotte += r.salvate;
        for (const p of l.periodi) if (/^\d{4}-\d{2}-\d{2}$/.test(p)) { if (!esito.periodoDa || p < esito.periodoDa) esito.periodoDa = p; if (p > esito.periodoA) esito.periodoA = p; }
      }
      const oggi = new Date().toISOString().slice(0, 10);
      await chiudiGiro(file.giroId, { ...esito, periodoDa: esito.periodoDa || oggi, periodoA: esito.periodoA || oggi });
      setStato(`Salvato ✓ ${esito.salvate.toLocaleString("it-IT", { useGrouping: "always" })} righe.`);
      setFile(null);
      router.refresh();
    } catch (e) {
      setStato(`${erroreSalvando(e)} Se ricarichi lo stesso file non si creano doppioni.`);
    } finally {
      setLavoro(false);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <input type="file" accept=".gz,.json,application/json,application/gzip" disabled={lavoro} onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; // così lo stesso file si può riscegliere
        try { setFile(await leggi(f)); setStato(""); } catch (x) { setFile(null); setStato(x instanceof Error && !(x instanceof SyntaxError) ? x.message : "Il file non si apre: serve recupero_portale_….json.gz."); }
      }} />
      {file && (
        <div ref={daConfermare} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-2 rounded-control border-2 border-warn p-3 outline-none">
          <NonAncoraSalvato bottone="Carica nel sito" />
          <p>Giro del {new Date(file.creatoIl).toLocaleString("it-IT", { timeZone: "Europe/Rome" })}:</p>
          <ul className="list-disc pl-5">{riepilogo.map(([f, x]) => <li key={f}>{nomeDato(f)}: {x.righe.toLocaleString("it-IT", { useGrouping: "always" })} righe{x.errori ? `, ${x.errori} ${x.errori === 1 ? "lettura non riuscita" : "letture non riuscite"}` : ""}</li>)}</ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={lavoro} onClick={carica}>Carica nel sito</button>
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => { setFile(null); setStato(""); }}>Annulla</button>
          </div>
        </div>
      )}
      {stato && <p className="text-ink-muted" role="status">{stato}</p>}
    </div>
  );
}
