"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { indirizzoConFile } from "@/components/Dropzone";
import { usePagineApribili } from "@/components/FontiVisibili";
import { archivia } from "@/lib/archivioFile";
import { perChi, type Destinazione } from "@/domain/riconosciFile";
import type { Esito } from "@/lib/riconosciFile";
import { chiLoCarica, scelteAMano } from "./sintesi";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const periodo = (p: string | null) => (!p ? "—" : p.length === 7 ? `${MESI[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}` : `${p.slice(8, 10)}/${p.slice(5, 7)}/${p.slice(0, 4)}`);

/**
 * «Trascina qui qualsiasi file» (prompt «sito intelligente», fase 5): il sito dice che file è, periodo e station che legge
 * nel nome, e lo porta nella pagina giusta, dove si carica da solo (anteprima e conferma restano quelle della pagina).
 * Un file non riconosciuto non si indovina: si sceglie a mano dove va. Il file si legge nel browser e non lascia il PC.
 * Porta solo in pagine che la persona apre (`perChi`, come fanno le zone di caricamento): le altre dicono chi lo carica.
 */
export function CaricaQualsiasi({ titolare }: { titolare: boolean }) {
  const router = useRouter();
  const apribili = usePagineApribili();
  const [esiti, setEsiti] = useState<Esito[]>([]);
  const [scelta, setScelta] = useState<Record<string, string>>({});
  const [lavoro, setLavoro] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const scelte = scelteAMano(apribili);
  const apre = (href: string) => !apribili || apribili.includes(href);
  const leggi = async (files: File[]) => {
    if (!files.length) return;
    setLavoro(true);
    try {
      const { riconosciFile } = await import("@/lib/riconosciFile");
      setEsiti(await Promise.all(files.map(riconosciFile)));
      setScelta({});
    } finally { setLavoro(false); }
  };
  const vai = async (f: File, d: Destinazione) => {
    if (!d.zona) { router.push(d.href); return; }
    const [h] = await archivia([f], d.zona);
    router.push(h ? indirizzoConFile(d.href, h, d.zona) : d.href);
  };
  const chiave = (f: File) => `${f.name}|${f.size}`;
  // la pagina si chiama «Carica un file» (24/12/2026): il riquadro è la prima cosa che si vede, sempre intero
  return (
    <section id="qualsiasi"
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void leggi([...e.dataTransfer.files]); }}
      className={`card flex scroll-mt-28 flex-col items-center gap-3 border-2 border-dashed px-4 py-8 text-center transition-colors md:px-8 md:py-12 ${drag ? "border-brand bg-brand-light" : "border-[#c4ccd6]"}`}>
      <input ref={input} type="file" multiple className="hidden" onChange={(e) => { void leggi([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <h2 className="text-[21px] font-semibold leading-tight md:text-[26px]">Trascina qui il file<Guida
        cosa="Una casella sola per tutti i file: il sito dice che file è, il periodo e la station che legge nel nome, e dove va caricato. Con «Portalo lì» apre la pagina giusta e il file si carica da solo."
        da="Il file che trascini, letto nel browser: non lascia il PC finché non lo carichi nella sua pagina."
        come="Si riconosce dal contenuto, con le stesse regole delle pagine (fogli, intestazioni delle colonne, testo del PDF); il nome serve solo per periodo e station. Un file non riconosciuto non si indovina: scegli tu dove va."
        perche="Per non dover ricordare in che pagina va ogni file dei fornitori." /></h2>
      <p className="max-w-xl text-[15px] text-ink-muted">Il sito capisce che file è e ti porta nella pagina dove si carica. Lì vedi l&apos;anteprima e confermi, come sempre.</p>
      <button type="button" className="btn-primary px-6 text-base" disabled={lavoro} onClick={() => input.current?.click()}>{lavoro ? "Riconosco i file…" : "Oppure scegli i file"}</button>
      <p className="text-xs text-ink-muted">Excel, CSV, testo, PDF o JSON, anche più file insieme.</p>
      {esiti.length > 0 && (
        <ul className="mt-1 flex w-full max-w-3xl flex-col gap-2 text-left text-sm" aria-live="polite">
          {esiti.map((e) => {
            const k = chiave(e.file), aMano = scelte.find((d) => d.id === scelta[k]) ?? null, r = e.r && perChi(e.r, apribili);
            return (
              <li key={k} className={`rounded-control px-3 py-2 ${r ? (r.chiusa ? "bg-surface-sunken" : "bg-ok-soft") : e.nonServe ? "bg-surface-sunken" : "bg-warn-soft"}`}>
                <b className="break-all">{e.file.name}</b>
                {r ? (
                  <>
                    <span className="block">È il file <b>{r.nome}</b>: {r.perche}.</span>
                    {r.chiusa
                      ? <span className="block font-semibold">{chiLoCarica(r.href)}</span>
                      : <span className="block text-xs text-ink-muted">Dal nome: periodo {periodo(r.periodo)} · station {r.station ?? "—"} (la pagina lo controlla di nuovo sul contenuto). Va in {r.pagina}.</span>}
                    {r.anche && !r.anche.chiusa && <span className="block">Portalo {r.chiusa ? "" : "anche "}in <b>{r.anche.pagina}</b>, {r.anche.quando}.</span>}
                    <span className="mt-1.5 flex flex-wrap gap-2">
                      {!r.chiusa && <button type="button" className="btn-primary px-3 py-1 text-sm" onClick={() => void vai(e.file, r)}>{r.zona ? "Portalo lì e caricalo" : "Apri la pagina (trascinalo lì)"}</button>}
                      {r.anche && !r.anche.chiusa && <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => void vai(e.file, r.anche!)}>{r.anche.zona ? "Portalo in" : "Apri"} {r.anche.pagina}</button>}
                    </span>
                  </>
                ) : e.nonServe ? (
                  <span className="block">{e.nonServe.cosa}</span>
                ) : (
                  <>
                    <span className="block">Non lo riconosco{e.errore ? `: ${e.errore}` : ""}. Se sai dov&apos;è il suo posto, sceglilo:</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-2">
                      <select className="input w-auto max-w-full" value={scelta[k] ?? ""} onChange={(x) => setScelta({ ...scelta, [k]: x.target.value })} aria-label={`Dove va ${e.file.name}`}>
                        <option value="">Scegli il tipo di file…</option>
                        {scelte.map((d) => <option key={d.id} value={d.id}>{d.nome} ({d.pagina})</option>)}
                      </select>
                      {aMano && <button type="button" className="btn-primary px-3 py-1 text-sm" onClick={() => void vai(e.file, aMano)}>{aMano.zona ? "Portalo lì e caricalo" : "Apri la pagina"}</button>}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <details className="w-full max-w-3xl text-left text-sm text-ink-muted">
        <summary className="cursor-pointer text-center font-semibold text-brand">I file che non passano da qui</summary>
        <p className="mt-2">
          {titolare && <>Le buste paga (PDF dei LUL) non si caricano qui: le legge la sessione di lavoro del mese. </>}
          {apre("/gls/file") && <>I file di GLS del giorno (consegne, ritiri, log, report) si trascinano in <Link className="underline" href="/gls/file#carica">Carica i file GLS</Link>, anche tutti insieme. </>}
          {apre("/carburante-telepass/telepass") && <>Il file ZTL non lo riconosco: si carica in <Link className="underline" href="/carburante-telepass/telepass">Telepass del mese</Link>. </>}
          L&apos;elenco dei file, ognuno con la sua pagina, è più sotto, in <a className="underline" href="#file">File, uno per uno</a>.
        </p>
      </details>
    </section>
  );
}
