"use client";

import { Guida } from "@/components/Guida";
import { useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import { Aiuto } from "@/components/Aiuto";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { cosaSiPerde, meseDaNome, perStationRun, storicoQ8, storicoTelepass, type TotaliRun } from "@/domain/telepass/storico";
import { etichettaMese } from "@/lib/mesi";
import { useAvvisoUscita } from "@/components/Percorso";
import { NonAncoraSalvato, useInVista } from "@/components/InVista";
import { runEsistenti, salvaStorico } from "./actions";
import { erroreSalvando } from "@/lib/erroreClient";

type Voce = { tipo: "Q8" | "TELEPASS"; anno: number; mese: number; nomeFile: string; hash: string; righe: number; totale: number; totali: TotaliRun; perStation: Record<string, number>; salva: boolean };
type Esistenti = Awaited<ReturnType<typeof runEsistenti>>;
const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const chiave = (v: Pick<Voce, "tipo" | "anno" | "mese">) => `${v.tipo}|${v.anno}-${v.mese}`;
const mm = (v: Pick<Voce, "anno" | "mese">) => `${v.anno}-${String(v.mese).padStart(2, "0")}`;

async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function StoricoClient() {
  const [voci, setVoci] = useState<Voce[]>([]);
  const [esistenti, setEsistenti] = useState<Esistenti>({});
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState<string[]>([]);
  const [fatto, setFatto] = useState<string | null>(null);
  // l'anteprima viene in vista comunque; l'avviso di uscita solo se c'è almeno un mese scelto da salvare
  const daSalvare = voci.some((v) => v.salva);
  useAvvisoUscita(daSalvare);
  const anteprima = useInVista<HTMLElement>(voci.length > 0);

  const carica = async (files: File[]) => {
    setLavoro(true); setFatto(null);
    const out: string[] = [], nuove: Voce[] = [];
    for (const f of files) {
      try {
        const buf = await f.arrayBuffer();
        const fogli = await fogliDelFile(buf);
        const hash = await sha256(buf);
        if (fogli.includes("PVT") && /telepass/i.test(f.name + fogli.join(" "))) {
          const r = storicoTelepass(await matriceFoglio(buf, "PVT"));
          const m = meseDaNome(f.name) ?? meseDaNome(fogli[0] + ".x");
          if (!m) throw new Error("Non capisco il mese dal nome. Chiamalo per esempio 11_Telepass_Novembre_2026.xlsx e trascinalo di nuovo.");
          nuove.push({ tipo: "TELEPASS", ...m, nomeFile: f.name, hash, righe: 0, totale: r.totale, totali: r.totali, perStation: perStationRun(r.totali), salva: true });
          out.push(`${f.name}: Telepass di ${etichettaMese(mm(m))}`);
          continue;
        }
        const ordine = [...fogli].sort((a, b) => Number(/transazioni/i.test(b)) - Number(/transazioni/i.test(a)));
        let ok = false;
        for (const nome of ordine) {
          try {
            const r = storicoQ8(await matriceFoglio(buf, nome));
            nuove.push({ tipo: "Q8", anno: r.anno, mese: r.mese, nomeFile: f.name, hash, righe: r.righe, totale: r.totale, totali: r.totali, perStation: perStationRun(r.totali), salva: true });
            out.push(`${f.name}: Q8 di ${etichettaMese(mm(r))}, ${r.righe} rifornimenti${r.senzaStation ? `, ${r.senzaStation} senza station non contati` : ""}`);
            ok = true; break;
          } catch { /* foglio successivo */ }
        }
        if (!ok) throw new Error("Non sembra un file già pronto: per Q8 serve la colonna STATION, per Telepass il foglio PVT.");
      } catch (e) { out.push(`${f.name}: ${(e as Error).message}`); }
    }
    const tutte = [...voci.filter((v) => !nuove.some((n) => chiave(n) === chiave(v))), ...nuove].sort((a, b) => a.tipo.localeCompare(b.tipo) || mm(a).localeCompare(mm(b)));
    const es = tutte.length ? await runEsistenti(tutte.map(({ tipo, anno, mese }) => ({ tipo, anno, mese }))) : {};
    setEsistenti(es);
    setVoci(tutte.map((v) => ({ ...v, salva: nuove.some((n) => chiave(n) === chiave(v)) ? !es[chiave(v)] : v.salva })));
    setMsg(out); setLavoro(false);
  };

  const salva = async () => {
    const s = voci.filter((v) => v.salva);
    if (!s.length) return;
    setLavoro(true);
    try {
      await salvaStorico(s.map(({ tipo, anno, mese, nomeFile, hash, righe, totale, totali }) => ({ tipo, anno, mese, nomeFile, hash, righe, totale, totali })));
      setFatto(`${s.length === 1 ? "1 mese salvato: da ora vale" : `${s.length} mesi salvati: da ora valgono`} in tutto il sito.`);
      setVoci([]); setEsistenti({});
    } catch (e) { setMsg([erroreSalvando(e)]); } finally { setLavoro(false); }
  };

  const scelti = voci.filter((v) => v.salva).length;
  const bottone = scelti === 1 ? "Salva 1 mese" : `Salva ${scelti} mesi`;

  return (
    <div className="flex flex-col gap-5">
      <Dropzone titolo="File elaborati Q8 e Telepass" aiuto="telepass.storico.file" multiple accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={carica}
        testo={<>Per esempio <code>11_Transazioni_Novembre_26_Q8.xlsx</code> e <code>11_Telepass_Novembre_2026.xlsx</code>. Anche tanti mesi insieme.</>} />
      {msg.length > 0 && <ul className="text-sm text-ink-muted">{msg.map((m) => <li key={m}>{m}</li>)}</ul>}
      {fatto && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">✓ {fatto}</p>}
      {voci.length > 0 && (
        <section ref={anteprima} tabIndex={-1} className={`card scroll-mt-24 p-4 outline-none md:p-5 ${daSalvare ? "border-2 border-warn" : ""}`}>
          {daSalvare && <NonAncoraSalvato piu bottone={bottone} />}
          <h2 className="mb-2 mt-1 text-[19px] font-semibold">Cosa ho letto<Guida cosa={"Per ogni mese trovato nei file il totale del file, quello già sul sito e la differenza."} da={"i file Q8 e Telepass che hai appena trascinato"} come={"Totale file = somma dei totali per station. Differenza = totale file − totale sul sito; in giallo se supera 1 €."} perche={"Per decidere quali mesi salvare: quello che salvi diventa il dato che vale nel resto del sito."} /></h2>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary" disabled={lavoro || !daSalvare} onClick={salva}>{bottone}</button><Aiuto k="telepass.storico.salva" />
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => { setVoci([]); setEsistenti({}); setMsg([]); }}>Annulla</button>
          </div>
          <p className="mb-3 text-sm text-ink-muted">Un mese che sul sito c&apos;è già non è scelto: sceglilo solo se vuoi che valga il file.</p>
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Salva</th><th>Tipo</th><th>Mese</th><th>File</th><th className="text-right">Totale file €</th><th className="text-right">Sul sito €</th><th className="text-right">Differenza</th><th>Station per station</th></tr></thead>
            <tbody>{voci.map((v) => {
              const e = esistenti[chiave(v)];
              const perso = cosaSiPerde(v.tipo, e);
              const fileTot = Object.values(v.perStation).reduce((a, x) => a + x, 0);
              return (
                <tr key={chiave(v)}>
                  <td><input type="checkbox" className="h-4 w-4" checked={v.salva} aria-label={`Salva ${v.tipo} ${mm(v)}`} onChange={(ev) => setVoci(voci.map((x) => (chiave(x) === chiave(v) ? { ...x, salva: ev.target.checked } : x)))} /></td>
                  <td>{v.tipo === "Q8" ? "Carburante Q8" : "Telepass"}</td><td>{etichettaMese(mm(v))}{perso && <span className="block text-xs text-warn">{perso}</span>}</td><td className="text-xs">{v.nomeFile}</td>
                  <td className="text-right font-mono">{eur(fileTot)}</td>
                  <td className="text-right font-mono">{e ? eur(e.totale) : <span className="text-ink-muted">non c&apos;è</span>}</td>
                  <td className={`text-right font-mono ${e && Math.abs(fileTot - e.totale) > 1 ? "text-warn" : ""}`}>{e ? eur(fileTot - e.totale) : "—"}</td>
                  <td className="text-xs">{Object.entries(v.perStation).map(([s, x]) => `${s} ${eur(x)}`).join(" · ")}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        </section>
      )}
    </div>
  );
}
