"use client";

import { useEffect, useRef, useState } from "react";
import { useAvvisoUscita } from "./Percorso";
import { quandoLibero } from "./quandoLibero";
import { proponiNotifiche, segnalaPronto } from "@/lib/avvisi";
import Link from "next/link";
import { Aiuto, DoveFinisce } from "./Aiuto";
import { AIUTO } from "@/content/aiuto";
import { accetta, archivia, riprendi, tuttiMeta } from "@/lib/archivioFile";
import { usePathname } from "next/navigation";
import { condividi as mandaAlSito, scaricaCondiviso } from "@/lib/fileCondivisi";
import { elencoFileCondivisi, type FileSulSito } from "@/lib/fileCondivisiServer";

/** Una riga di "Dall'archivio": file di questo PC, del sito, o di tutti e due. */
type Voce = { hash: string; nome: string; sezione: string; quando: string; dimensione: number; locale: boolean; sito: FileSulSito | null };

const quando = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" });
const ora = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toLocaleString("it-IT", { maximumFractionDigits: 1 })} MB` : `${Math.ceil(n / 1024)} KB`);

/**
 * Zona di trascinamento file, condivisa dai moduli. Ogni file trascinato resta nell'archivio di questo PC
 * (src/lib/archivioFile.ts) e va anche sul sito per 90 giorni (src/lib/fileCondivisi.ts): gli altri vedono chi ha
 * caricato cosa e lo riprendono con "Dall'archivio". riservato = lo vedono solo il super admin e chi sceglie lui.
 * archivio={false} = il file non resta da nessuna parte (per esempio fogli con password).
 */
export function Dropzone({ titolo, testo, accept, multiple = false, lavoro, onFiles, aiuto, archivio = true, riservato = false, condividi = true }: {
  titolo: string; testo: React.ReactNode; accept: string; multiple?: boolean; lavoro: boolean; onFiles: (f: File[]) => void;
  /** chiave di src/content/aiuto.ts: mostra "?" e dove finisce il dato */
  aiuto?: string;
  archivio?: boolean;
  /** file con dati personali o di stipendio: sul sito li vedono solo il super admin e gli utenti scelti da lui */
  riservato?: boolean;
  /** false = resta solo su questo PC (per esempio i tracking, che hanno già il loro archivio condiviso) */
  condividi?: boolean;
}) {
  const pagina = usePathname();
  const sulSito = archivio && condividi;
  const [drag, setDrag] = useState(false);
  useAvvisoUscita(lavoro);
  const eraInLavoro = useRef(false);
  useEffect(() => { if (eraInLavoro.current && !lavoro) segnalaPronto(); eraInLavoro.current = lavoro; }, [lavoro]);
  // lettura che dura più di 4 secondi: una volta sola si propone l'avviso del computer a fine lavoro
  useEffect(() => { if (!lavoro) return; const t = setTimeout(proponiNotifiche, 4000); return () => clearTimeout(t); }, [lavoro]);
  const [elenco, setElenco] = useState<Voce[] | null>(null);
  const [scelti, setScelti] = useState<string[]>([]);
  const [recenti, setRecenti] = useState<FileSulSito[]>([]);
  const [errore, setErrore] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // chi ha caricato cosa in questa pagina, così l'altro lo sa senza chiedere
  const aggiornaRecenti = () => { if (sulSito) elencoFileCondivisi(pagina).then((x) => setRecenti(x.filter((f) => f.sezione === titolo).slice(0, 3))).catch(() => setRecenti([])); };
  // chiesto al sito dopo che la pagina è pronta: sul telefono lento non allunga l'apertura
  useEffect(() => quandoLibero(aggiornaRecenti, 1500), [pagina, titolo, sulSito]); // eslint-disable-line react-hooks/exhaustive-deps
  const usa = (files: File[]) => {
    if (archivio && files.length) void archivia(files, titolo);
    if (sulSito && files.length) void mandaAlSito(files, { sezione: titolo, pagina, riservato }).then((n) => { if (n) aggiornaRecenti(); });
    onFiles(files);
  };
  const apri = async () => {
    setErrore("");
    const [loc, sito] = await Promise.all([tuttiMeta().catch(() => []), sulSito ? elencoFileCondivisi().catch(() => []) : Promise.resolve([] as FileSulSito[])]);
    const voci = new Map<string, Voce>();
    for (const x of loc) voci.set(x.hash, { hash: x.hash, nome: x.nome, sezione: x.sezione, quando: x.usatoIl, dimensione: x.dimensione, locale: true, sito: null });
    for (const f of sito) { const v = voci.get(f.hash); if (v) v.sito = f; else voci.set(f.hash, { hash: f.hash, nome: f.nome, sezione: f.sezione, quando: f.caricatoIl, dimensione: f.dimensione, locale: false, sito: f }); }
    setElenco([...voci.values()].filter((x) => accetta(accept, x.nome)).sort((a, b) => b.quando.localeCompare(a.quando)));
    setScelti([]);
  };
  const prendi = async (hashes: string[]) => {
    const voci = elenco ?? [];
    const locali = hashes.filter((h) => voci.find((v) => v.hash === h)?.locale);
    const out = await riprendi(locali, titolo);
    try {
      for (const h of hashes.filter((x) => !locali.includes(x))) {
        const v = voci.find((x) => x.hash === h);
        if (!v?.sito) continue;
        const f = await scaricaCondiviso(v.sito);
        void archivia([f], titolo); // la prossima volta lo trova già su questo PC
        out.push(f);
      }
    } catch (e) { setErrore(`Non riesco a scaricare il file dal sito: ${e instanceof Error ? e.message : "riprova"}`); return; }
    setElenco(null); onFiles(out);
  };
  return (
    <section
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); usa([...e.dataTransfer.files]); }}
      className={`card flex flex-col items-center gap-3 border-2 border-dashed p-8 text-center transition-colors ${drag ? "border-brand bg-brand-light" : "border-[#c4ccd6]"}`}
    >
      <p className="flex flex-wrap items-center justify-center gap-2 text-lg font-semibold">{titolo}{aiuto && <Aiuto k={aiuto} />}</p>
      {aiuto && AIUTO[aiuto] && <DoveFinisce tipo={AIUTO[aiuto].dove} />}
      <p className="max-w-xl text-sm text-ink-muted">{testo}</p>
      <input ref={input} type="file" multiple={multiple} accept={accept} className="hidden" onChange={(e) => { usa([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="btn-primary" disabled={lavoro} onClick={() => input.current?.click()}>
          {lavoro ? "Lettura in corso…" : multiple ? "Oppure scegli i file" : "Oppure scegli il file"}
        </button>
        {archivio && <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => (elenco ? setElenco(null) : apri())} aria-expanded={!!elenco}>Dall&apos;archivio</button>}
      </div>
      {recenti.length > 0 && !elenco && (
        <ul className="flex max-w-2xl flex-col gap-0.5 text-xs text-ink-muted" aria-label="Caricati di recente qui">
          {recenti.map((f) => <li key={f.hash}>Caricato qui {f.mio ? "da te" : `da ${f.caricatoDa}`} il {ora(f.caricatoIl)}: <span className="break-all font-medium text-ink">{f.nome}</span></li>)}
        </ul>
      )}
      {elenco && (
        <div className="w-full max-w-2xl rounded-control border border-line bg-surface-raised p-3 text-left text-sm">
          {elenco.length === 0 ? <p className="text-ink-muted">Nessun file adatto nell&apos;archivio. I file che trascini restano su questo PC 120 giorni{sulSito ? " e sul sito 90" : ""}.</p> : (
            <>
              <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {elenco.map((x) => (
                  <li key={x.hash}>
                    <label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-control px-2 hover:bg-surface">
                      <input type={multiple ? "checkbox" : "radio"} name="archivio" className="h-4 w-4" checked={scelti.includes(x.hash)}
                        onChange={(e) => setScelti(multiple ? (e.target.checked ? [...scelti, x.hash] : scelti.filter((h) => h !== x.hash)) : [x.hash])} />
                      <span className="flex-1 break-all">{x.nome}</span>
                      <span className="whitespace-nowrap text-xs text-ink-muted">{x.sezione} · {quando(x.quando)} · {kb(x.dimensione)} · {x.locale ? (x.sito ? "qui e sul sito" : "solo qui") : `sul sito, da ${x.sito?.mio ? "te" : x.sito?.caricatoDa}`}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className="btn-primary" disabled={!scelti.length || lavoro} onClick={() => prendi(scelti)}>Usa {scelti.length > 1 ? `${scelti.length} file` : "il file"}</button>
                <Link href="/archivio" className="text-xs text-brand underline">Gestisci l&apos;archivio</Link>
              </div>
              {errore && <p className="mt-2 text-xs font-semibold text-danger">{errore}</p>}
            </>
          )}
        </div>
      )}
    </section>
  );
}
