"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { indirizzoConFile } from "@/components/Dropzone";
import { archivia } from "@/lib/archivioFile";
import { DESTINAZIONI, type Destinazione } from "@/domain/riconosciFile";
import type { Esito } from "@/lib/riconosciFile";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const periodo = (p: string | null) => (!p ? "—" : p.length === 7 ? `${MESI[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}` : `${p.slice(8, 10)}/${p.slice(5, 7)}/${p.slice(0, 4)}`);
/** Le destinazioni da scegliere a mano per un file non riconosciuto (una per pagina e zona). */
const SCELTE = Object.values(DESTINAZIONI);

/**
 * «Trascina qui qualsiasi file» (prompt «sito intelligente», fase 5): il sito dice che file è, periodo e station che legge
 * nel nome, e lo porta nella pagina giusta, dove si carica da solo (anteprima e conferma restano quelle della pagina).
 * Un file non riconosciuto non si indovina: si sceglie a mano dove va. Il file si legge nel browser e non lascia il PC.
 */
export function CaricaQualsiasi() {
  const router = useRouter();
  const [esiti, setEsiti] = useState<Esito[]>([]);
  const [scelta, setScelta] = useState<Record<string, string>>({});
  const [lavoro, setLavoro] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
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
  return (
    <section className="card p-4 md:p-5" id="qualsiasi">
      <h2 className="mb-1 text-[19px] font-semibold">Non sai dove va un file? Trascinalo qui<Guida
        cosa="Una casella sola per tutti i file: il sito dice che file è, il periodo e la station che legge nel nome, e dove va caricato. Con «Portalo lì» apre la pagina giusta e il file si carica da solo."
        da="Il file che trascini, letto nel browser: non lascia il PC finché non lo carichi nella sua pagina."
        come="Si riconosce dal contenuto, con le stesse regole delle pagine (fogli, intestazioni delle colonne, testo del PDF); il nome serve solo per periodo e station. Un file non riconosciuto non si indovina: scegli tu dove va."
        perche="Per non dover ricordare in che pagina va ogni file dei fornitori." /></h2>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void leggi([...e.dataTransfer.files]); }}
        className={`mt-2 flex flex-col items-center gap-2 rounded-control border-2 border-dashed p-5 text-center text-sm ${drag ? "border-brand bg-brand-light" : "border-[#c4ccd6]"}`}>
        <p className="text-ink-muted">Excel, CSV, PDF o JSON: anche più file insieme.</p>
        <input ref={input} type="file" multiple className="hidden" onChange={(e) => { void leggi([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <button type="button" className="btn-primary" disabled={lavoro} onClick={() => input.current?.click()}>{lavoro ? "Riconosco i file…" : "Scegli i file"}</button>
      </div>
      {esiti.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {esiti.map((e) => {
            const k = chiave(e.file), aMano = scelta[k] ? DESTINAZIONI[scelta[k]] : null;
            return (
              <li key={k} className={`rounded-control px-3 py-2 ${e.r ? "bg-ok-soft" : e.nonServe ? "bg-surface-sunken" : "bg-warn-soft"}`}>
                <b className="break-all">{e.file.name}</b>
                {e.r ? (
                  <>
                    <span className="block">È il file <b>{e.r.nome}</b>: {e.r.perche}.</span>
                    <span className="block text-xs text-ink-muted">Dal nome: periodo {periodo(e.r.periodo)} · station {e.r.station ?? "—"} (la pagina lo controlla di nuovo sul contenuto). Va in {e.r.pagina}.</span>
                    <span className="mt-1.5 flex flex-wrap gap-2">
                      <button type="button" className="btn-primary px-3 py-1 text-sm" onClick={() => void vai(e.file, e.r!)}>{e.r.zona ? "Portalo lì e caricalo" : "Apri la pagina (trascinalo lì)"}</button>
                    </span>
                  </>
                ) : e.nonServe ? (
                  <span className="block">{e.nonServe.cosa}</span>
                ) : (
                  <>
                    <span className="block">Non lo riconosco{e.errore ? `: ${e.errore}` : ""}. Se sai dov&apos;è il suo posto, sceglilo:</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-2">
                      <select className="input w-auto" value={scelta[k] ?? ""} onChange={(x) => setScelta({ ...scelta, [k]: x.target.value })} aria-label={`Dove va ${e.file.name}`}>
                        <option value="">Scegli il tipo di file…</option>
                        {SCELTE.map((d) => <option key={d.id} value={d.id}>{d.nome} ({d.pagina})</option>)}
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
      <p className="mt-2 text-xs text-ink-muted">Le buste paga (PDF dei LUL) non si caricano qui: le legge la sessione di lavoro del mese. Elenco completo dei file e delle loro pagine nella scheda «File, uno per uno»; per GLS e i file facoltativi (ZTL, RMPP) vai direttamente alla pagina: <Link className="underline" href="/costi/gls">Costi GLS</Link>, <Link className="underline" href="/carburante-telepass/telepass">Telepass</Link>.</p>
    </section>
  );
}
