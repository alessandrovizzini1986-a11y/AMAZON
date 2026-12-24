"use client";

import { Guida } from "@/components/Guida";
import { useState } from "react";
import Link from "next/link";
import { Dropzone } from "@/components/Dropzone";
import { Aiuto } from "@/components/Aiuto";
import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { annoDaNome, leggiConsuntivo, totaliMeseVoce, type RigaConsuntivo } from "@/domain/fatture/consuntivo";
import { MESI_NOMI } from "@/lib/mesi";
import { ETICHETTA_GRUPPO, FOGLI_CONSUNTIVO, GRUPPI, leggiConsuntivoCompleto, totaliMeseGruppo, type LetturaCons } from "@/domain/consuntivo/completo";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { consuntivoEsistente, salvaConsuntivo, salvaConsuntivoCompleto } from "./actions";

const VOCI = ["CARBURANTE", "PEDAGGI", "PARCHEGGI"] as const;
const eur = (v: number | undefined) => (v === undefined ? "—" : v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/** Dove si vedono i numeri appena salvati, in fila. `{mese}` = l'ultimo mese del file. */
export type DoveSiVede = { href: string; nome: string };

export function ConsuntivoClient({ dopo }: { /** le pagine che usano questo file, solo quelle che chi carica può aprire */ dopo: DoveSiVede[] }) {
  const [file, setFile] = useState<{ nome: string; m: unknown[][] } | null>(null);
  const [anno, setAnno] = useState<number>(new Date().getFullYear() - 1);
  const [righe, setRighe] = useState<RigaConsuntivo[]>([]);
  const [scartate, setScartate] = useState(0);
  const [completo, setCompleto] = useState<LetturaCons | null>(null);
  // l'anno non era nel nome del file: va confermato a mano prima di salvare
  const [annoIncerto, setAnnoIncerto] = useState(false);
  const [esist, setEsist] = useState<Awaited<ReturnType<typeof consuntivoEsistente>> | null>(null);
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [fatto, setFatto] = useState<{ testo: string; mese: string | null } | null>(null);
  // un file senza importi di Amazon e senza voci di GLS si vede lo stesso, ma non c'è niente da salvare e niente da perdere
  const salvabile = righe.length > 0 || !!completo?.righe.length;
  const daConfermare = useDaConfermare<HTMLElement>(!!file && salvabile, !!file);

  const calcola = async (m: unknown[][], a: number) => {
    const r = leggiConsuntivo(m as never, a);
    setRighe(r.righe); setScartate(r.scartate);
    setCompleto(leggiConsuntivoCompleto(m as never, a));
    setEsist(await consuntivoEsistente(a));
  };
  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(null); setFatto(null); setFile(null);
    try {
      const buf = await f.arrayBuffer();
      const fogli = await fogliDelFile(buf);
      const nome = FOGLI_CONSUNTIVO.map((n) => fogli.find((s) => s.trim().toUpperCase() === n)).find(Boolean);
      if (!nome) throw new Error(`manca il foglio SOLITO o Outsourcing (fogli: ${fogli.join(", ")})`);
      const m = await matriceFoglio(buf, nome);
      const letto = annoDaNome(f.name);
      const a = letto ?? anno;
      setAnnoIncerto(letto === null);
      setAnno(a);
      await calcola(m, a);
      setFile({ nome: f.name, m });
    } catch (e) { setMsg(`${f.name}: ${(e as Error).message}`); setRighe([]); setCompleto(null); } finally { setLavoro(false); }
  };
  const cambiaAnno = async (a: number) => { setAnno(a); setAnnoIncerto(false); if (file && a > 2019 && a < 2101) { setLavoro(true); try { await calcola(file.m, a); } finally { setLavoro(false); } } };
  const salva = async () => {
    if (!file) return;
    setLavoro(true);
    try {
      const tutto = completo?.righe.length ? await salvaConsuntivoCompleto({ anno, nomeFile: file.nome, righe: completo.righe }) : null;
      const r = righe.length ? await salvaConsuntivo({ anno, nomeFile: file.nome, righe }) : null;
      const ultimo = Math.max(0, ...(completo?.mesi ?? []), ...righe.map((x) => x.mese));
      setFatto({ mese: ultimo ? `${anno}-${String(ultimo).padStart(2, "0")}` : null, testo: `Salvati i mesi del ${anno}: ${tutto ? `${tutto.righe} voci di costo e ricavo su ${tutto.mesi} mesi (Amazon e GLS) per il Conto economico e il Cruscotto` : "nessuna voce completa"}${r ? `; ${r.righe} importi di carburante, pedaggi e parcheggi per i Rimborsi` : ""}.` });
      setFile(null); setRighe([]); setEsist(null); setCompleto(null);
    } catch (e) { setMsg((e as Error).message); } finally { setLavoro(false); }
  };

  const nuovi = totaliMeseVoce(righe);
  const mesi = [...new Set(righe.map((r) => r.mese))].sort((a, b) => a - b);
  return (
    <div className="flex flex-col gap-5">
      <Dropzone riservato titolo="Consuntivo contabile" tipi={["consuntivo"]} aiuto="consuntivo.file" accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={carica}
        testo={<>Trascina il file della contabilità: <b>Outsourcing SOLITO del mese di …</b> (foglio SOLITO) o <b>MM_AA_FO_PER_VALERIO</b> (foglio Outsourcing). Il file non si salva: il sito tiene le somme per mese, DS, tipo di costo e fornitore, senza note e senza nomi di dipendenti.</>} />
      {msg && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{msg}</p>}
      {fatto && (
        <div role="status" className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">
          <p>✓ {fatto.testo}</p>
          {dopo.length > 0 && <p className="mt-1.5">Adesso guarda: {dopo.map((d, i) => <span key={d.nome}>{i > 0 && " · "}<Link className="underline" href={d.href.replace("{mese}", fatto.mese ?? "")}>{d.nome}</Link></span>)}</p>}
        </div>
      )}
      {file && (
        <section ref={daConfermare} tabIndex={-1} className={`card scroll-mt-24 p-4 outline-none md:p-5 ${salvabile ? "border-2 border-warn" : ""}`}>
          {salvabile ? <NonAncoraSalvato bottone={`Salva il consuntivo ${anno}`} />
            : <p className="text-sm font-semibold text-warn">In questo file non c&apos;è niente da salvare: non ci sono importi di Amazon (CDC 5569) né voci di GLS (CDC 5565).</p>}
          <h2 className="mb-2 mt-1 text-[19px] font-semibold">Anteprima<Guida cosa={"Le somme lette dal file, mese per mese: carburante, pedaggi e parcheggi di Amazon, a fianco di quelle oggi sul sito."} da={"il consuntivo contabile appena trascinato (non è ancora salvato)"} come={"Somma degli importi di Amazon (CDC 5569) per mese e voce. In giallo i valori del sito che si scostano di più di 1 € da quelli del file."} perche={"Per controllare prima di salvare: salvando, i mesi del file sostituiscono quelli del sito."} /></h2>
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">Anno del file <input type="number" className="input w-24" value={anno} onChange={(e) => cambiaAnno(Number(e.target.value))} /></label>
            <span className="text-ink-muted">{file.nome} · {righe.length} importi (CDC 5569) · {scartate} righe senza DS o importo escluse</span>
          </div>
          {annoIncerto && salvabile && (
            <p role="alert" className="mb-3 rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">
              Nel nome del file non c&apos;è l&apos;anno. Sto proponendo il <b>{anno}</b>: se non è giusto correggilo qui sopra, altrimenti <button type="button" className="font-semibold underline" onClick={() => setAnnoIncerto(false)}>conferma il {anno}</button>. Salvando si sostituiscono i mesi di quell&apos;anno.
            </p>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary" disabled={lavoro || annoIncerto || !salvabile} onClick={salva}>Salva il consuntivo {anno}</button><Aiuto k="consuntivo.salva" />
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => { setFile(null); setRighe([]); setEsist(null); setCompleto(null); }}>Annulla</button>
          </div>
          <p className="mb-3 text-sm text-ink-muted">Per ogni mese del file i costi del sito vengono sostituiti con questi. I mesi che non sono nel file restano come sono. {esist?.fonte.length ? `Oggi sul sito: ${esist.fonte.join(", ")}.` : "Oggi sul sito non c'è un consuntivo per quest'anno."}</p>
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Mese</th>{VOCI.map((v) => <th key={v} className="text-right">{v.toLowerCase()} file €</th>)}{VOCI.map((v) => <th key={`s${v}`} className="text-right">{v.toLowerCase()} sito €</th>)}</tr></thead>
            <tbody>{mesi.map((m) => (
              <tr key={m}><td>{MESI_NOMI[m - 1]}</td>
                {VOCI.map((v) => <td key={v} className="text-right font-mono">{eur(nuovi[`${m}|${v}`])}</td>)}
                {VOCI.map((v) => { const s = esist?.totali[`${m}|${v}`], n = nuovi[`${m}|${v}`] ?? 0; return <td key={`s${v}`} className={`text-right font-mono ${s !== undefined && Math.abs(s - n) > 1 ? "text-warn" : "text-ink-muted"}`}>{eur(s)}</td>; })}
              </tr>
            ))}</tbody>
          </table></div>
          {completo && (["5569", "5565"] as const).map((cdc) => { const tot = totaliMeseGruppo(completo.righe, cdc); const gruppi = GRUPPI.filter((g) => completo.mesi.some((m) => tot[`${m}|${g}`])); return gruppi.length ? (
            <div key={cdc} className="mt-5">
              <h3 className="mb-1 font-semibold">Tutte le voci — {cdc === "5569" ? "Amazon (CDC 5569)" : "GLS (CDC 5565)"}<Guida cosa={"Per ogni mese del file il costo di ogni gruppo di voci (personale, furgoni, carburante e così via)."} da={"il consuntivo contabile appena trascinato"} come={"Costo = accantonato + effettivo, sommato per mese e gruppo."} perche={"Sono i costi che il Cruscotto usa per il costo per rotta."} /></h3>
              <div className="overflow-x-auto"><table className="table-base text-sm">
                <thead><tr><th>Mese</th>{gruppi.map((g) => <th key={g} className="text-right">{ETICHETTA_GRUPPO[g]}</th>)}</tr></thead>
                <tbody>{completo.mesi.map((m) => <tr key={m}><td>{MESI_NOMI[m - 1]}</td>{gruppi.map((g) => <td key={g} className="text-right font-mono">{tot[`${m}|${g}`] === undefined ? "—" : Math.round(tot[`${m}|${g}`]).toLocaleString("it-IT")}</td>)}</tr>)}</tbody>
              </table></div>
            </div>
          ) : null; })}
          {completo && <p className="mt-2 text-xs text-ink-muted">Costo = accantonato + effettivo. Queste voci servono al Cruscotto (costi per rotta) e sostituiscono, per i mesi del file, quelle già salvate per il {anno}.{completo.altriCdc ? ` ${completo.altriCdc} righe di altri centri di costo ignorate.` : ""}</p>}
        </section>
      )}
    </div>
  );
}
