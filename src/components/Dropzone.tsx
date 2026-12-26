"use client";

import { useEffect, useRef, useState } from "react";
import { useAvvisoUscita } from "./Percorso";
import { quandoLibero } from "./quandoLibero";
import { apriSezioni } from "./InVista";
import { proponiNotifiche, segnalaPronto } from "@/lib/avvisi";
import Link from "next/link";
import { Aiuto, DoveFinisce } from "./Aiuto";
import { AIUTO } from "@/content/aiuto";
import { accetta, archivia, LIMITI, riprendi, tuttiMeta } from "@/lib/archivioFile";
import { doveRestaIlFile } from "@/domain/archivio/doveResta";
import { GIORNI_CONDIVISI } from "@/domain/archivio/condivisi";
import { usePathname, useRouter } from "next/navigation";
import { usePagineApribili } from "./FontiVisibili";
import { daFermare, perChi, stessaPagina, type DaNonCaricare, type Destinazione, type PerLei, type Riconosciuto } from "@/domain/riconosciFile";
import { condividi as mandaAlSito, MAX_CONDIVISO, scaricaCondiviso } from "@/lib/fileCondivisi";
import { elencoFileCondivisi, type FileSulSito } from "@/lib/fileCondivisiServer";

/** Una riga di "Dall'archivio": file di questo PC, del sito, o di tutti e due. */
type Voce = { hash: string; nome: string; sezione: string; quando: string; dimensione: number; locale: boolean; sito: FileSulSito | null };

const quando = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" });
const ora = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} MB` : `${Math.ceil(n / 1024)} KB`);

/**
 * Zona di trascinamento file, condivisa dai moduli. Ogni file trascinato resta nell'archivio di questo PC
 * (src/lib/archivioFile.ts) e va anche sul sito per 90 giorni (src/lib/fileCondivisi.ts): gli altri vedono chi ha
 * caricato cosa e lo riprendono con "Dall'archivio". riservato = lo vedono solo il super admin e chi sceglie lui.
 * archivio={false} = il file non resta da nessuna parte (per esempio fogli con password).
 * Dove resta il file lo scrive la zona da sola (src/domain/archivio/doveResta.ts): nel testo e nell'aiuto non si ripete.
 */
/** Indirizzo della pagina di destinazione con il file da caricare all'arrivo (?file=impronta&zona=titolo della zona). */
export function indirizzoConFile(href: string, hash: string, zona: string) {
  const [prima, ancora] = href.split("#");
  const [path, qs] = prima.split("?");
  const p = new URLSearchParams(qs ?? "");
  p.set("file", hash); p.set("zona", zona);
  return `${path}?${p}${ancora ? `#${ancora}` : ""}`;
}

export function Dropzone({ titolo, scritta = titolo, testo, accept, multiple = false, lavoro, onFiles, aiuto, archivio = true, riservato = false, condividi = true, tipi, compatta = false }: {
  titolo: string; /** il titolo che si legge, se è diverso da `titolo` (che è la chiave dell'archivio e di «Portalo lì» e non si cambia) */ scritta?: string; testo: React.ReactNode; accept: string; multiple?: boolean; lavoro: boolean; onFiles: (f: File[]) => void;
  /** chiave di src/content/aiuto.ts: mostra "?" e dove finisce il dato */
  aiuto?: string;
  archivio?: boolean;
  /** file con dati personali o di stipendio: sul sito li vedono solo il super admin e gli utenti scelti da lui */
  riservato?: boolean;
  /**
   * false = resta solo su questo PC (per esempio i tracking, che hanno già il loro archivio condiviso). "a-parte" = la zona
   * mostra l'archivio del sito, ma quali file mandarci lo decide la pagina (riceve file di due tipi e solo uno va lì).
   */
  condividi?: boolean | "a-parte";
  /**
   * I tipi di file che questa zona prende (id di src/domain/riconosciFile.ts). Se c'è, ogni file trascinato si riconosce
   * prima di leggerlo: uno che va in un'altra pagina si ferma con «Portalo lì» o «Caricalo qui lo stesso». Se quella pagina
   * chi carica non la può aprire, il pulsante porta alla zona di riserva o non c'è (`perChi`): lo sa la zona da sola.
   */
  tipi?: string[];
  /**
   * Una riga sola con «Scegli il file», da usare dove il caricamento non è il motivo per cui si apre la pagina (titolare
   * 18/12/2026): si allarga da sola quando ci si trascina sopra un file, mentre legge, o toccando «Come si carica».
   */
  compatta?: boolean;
}) {
  const pagina = usePathname(), apribili = usePagineApribili();
  const sulSito = archivio && !!condividi;
  const voceAiuto = aiuto ? AIUTO[aiuto] : undefined;
  const [pesante, setPesante] = useState(false); // un file oltre il limite del sito resta solo su questo PC: lì la frase va detta intera
  const resta = { archivio, condividi, riservato, suoArchivio: voceAiuto?.dove === "CONDIVISO", giorniPc: LIMITI.giorni, mbPc: LIMITI.maxByte / 1024 / 1024, mbSito: MAX_CONDIVISO / 1024 / 1024 };
  const ilFile = doveRestaIlFile(resta), ilFileCorto = doveRestaIlFile(resta, !!voceAiuto && !pesante);
  const [drag, setDrag] = useState(false);
  const [larga, setLarga] = useState(false);
  useAvvisoUscita(lavoro);
  const eraInLavoro = useRef(false);
  // lettura che dura più di 4 secondi: una volta sola si propone l'avviso del computer a fine lavoro
  useEffect(() => { if (!lavoro) return; const t = setTimeout(proponiNotifiche, 4000); return () => clearTimeout(t); }, [lavoro]);
  const [elenco, setElenco] = useState<Voce[] | null>(null);
  const [scelti, setScelti] = useState<string[]>([]);
  const [recenti, setRecenti] = useState<FileSulSito[]>([]);
  const [errore, setErrore] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // chi ha trascinato cosa in questa pagina, così l'altro lo sa senza chiedere. «Trascinato», non «caricato»: dove c'è
  // un'anteprima da confermare il file può essere stato letto e mai salvato (richiesta #8 del sito, 18/12/2026)
  const aggiornaRecenti = () => { if (sulSito) elencoFileCondivisi(pagina).then((x) => setRecenti(x.filter((f) => f.sezione === titolo).slice(0, 3))).catch(() => setRecenti([])); };
  useEffect(() => {
    if (eraInLavoro.current && !lavoro) { segnalaPronto(); if (condividi === "a-parte") aggiornaRecenti(); }
    eraInLavoro.current = lavoro;
  }, [lavoro]); // eslint-disable-line react-hooks/exhaustive-deps
  // chiesto al sito dopo che la pagina è pronta: sul telefono lento non allunga l'apertura
  useEffect(() => quandoLibero(aggiornaRecenti, 1500), [pagina, titolo, sulSito]); // eslint-disable-line react-hooks/exhaustive-deps
  const router = useRouter();
  const [fermi, setFermi] = useState<{ file: File; r: PerLei<Riconosciuto> | null; nonServe: DaNonCaricare | null }[]>([]);
  const [controllo, setControllo] = useState(false);
  const procedi = (files: File[], giaArchiviati = false) => {
    if (archivio && files.length && !giaArchiviati) void archivia(files, titolo);
    if (sulSito && condividi !== "a-parte" && files.length) void mandaAlSito(files, { sezione: titolo, pagina, riservato }).then((n) => { if (n) aggiornaRecenti(); });
    if (files.length) { setPesante(files.some((f) => f.size > MAX_CONDIVISO)); onFiles(files); }
  };
  const usa = async (files: File[]) => {
    if (!tipi || !files.length) return procedi(files);
    setControllo(true);
    try {
      const { riconosciFile } = await import("@/lib/riconosciFile");
      // i PDF delle fatture si leggono già pagina per pagina: rileggerli tutti per riconoscerli raddoppierebbe l'attesa
      const daControllare = files.filter((f) => !(tipi.includes("fatture") && /\.(pdf|zip)$/i.test(f.name)));
      const esiti = await Promise.all(daControllare.map(riconosciFile));
      // si ferma solo quello che il sito riconosce con certezza come un file di un'altra pagina, o da non caricare
      const altrove = esiti.map((e) => ({ ...e, r: e.r && perChi(e.r, apribili) })).filter((e) => e.nonServe || (e.r && daFermare(e.r, tipi, pagina)));
      setFermi(altrove);
      procedi(files.filter((f) => !altrove.some((e) => e.file === f)));
    } catch { procedi(files); } finally { setControllo(false); }
  };
  const portaLi = async (f: File, r: Destinazione) => {
    if (!r.zona) {
      const ancora = r.href.split("#")[1];
      if (!ancora || !stessaPagina(r, pagina)) return router.push(r.href);
      // stessa pagina: il punto giusto si apre con l'evento dell'ancora (TabelleMobile), che il router non manda
      if (window.location.hash === `#${ancora}`) window.dispatchEvent(new Event("hashchange")); else window.location.hash = ancora;
      return;
    }
    const [h] = await archivia([f], r.zona);
    router.push(h ? indirizzoConFile(r.href, h, r.zona) : r.href);
  };
  // arrivato dal riconoscimento di un'altra pagina (?file=…&zona=titolo): il file si carica da solo, una volta
  const arrivato = useRef(false);
  useEffect(() => {
    if (arrivato.current) return;
    const sp = new URLSearchParams(window.location.search);
    const h = sp.get("file");
    if (!h || sp.get("zona") !== titolo) return;
    arrivato.current = true;
    apriSezioni(input.current); // la zona può stare in una sezione chiusa (lo ZIP di Harmony in Dati Amazon): così si vede cosa succede
    sp.delete("file"); sp.delete("zona");
    window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}${window.location.hash}`);
    riprendi([h], titolo).then(async (out) => {
      if (out.length) return procedi(out, true);
      // non è su questo PC: se un altro l'ha trascinato in questa pagina, si prende dall'archivio del sito
      const sito = sulSito ? (await elencoFileCondivisi(pagina).catch(() => [])).find((f) => f.hash === h) : undefined;
      if (!sito) return setErrore("Il file non è più nell'archivio: trascinalo qui.");
      const f = await scaricaCondiviso(sito);
      void archivia([f], titolo);
      onFiles([f]);
    }).catch(() => setErrore("Non riesco a riprendere il file dall'archivio: trascinalo qui."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titolo]);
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
    } catch { setErrore("Non riesco a prendere il file dal sito. Riprova, o trascinalo di nuovo."); return; }
    setElenco(null); onFiles(out);
  };
  // compatta finché non serve: un file sopra, una lettura in corso, un file da portare altrove o l'archivio aperto la allargano
  const stretta = compatta && !larga && !drag && !lavoro && !controllo && fermi.length === 0 && !elenco;
  return (
    <section
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void usa([...e.dataTransfer.files]); }}
      className={`card flex flex-col items-center gap-3 border-2 border-dashed text-center transition-colors ${stretta ? "p-3" : "p-4 sm:p-8"} ${drag ? "border-brand bg-brand-light" : "border-[#c4ccd6]"}`}
    >
      {stretta ? (
        <p className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left text-sm">
          <span className="font-semibold">{scritta}</span>
          <button type="button" className="text-brand underline" onClick={() => setLarga(true)} aria-expanded={false}>Come si carica</button>
        </p>
      ) : (
        <p className="flex flex-wrap items-center justify-center gap-2 text-lg font-semibold">{scritta}{aiuto && <Aiuto k={aiuto} file={ilFile} />}</p>
      )}
      <input ref={input} type="file" multiple={multiple} accept={accept} className="hidden" onChange={(e) => { void usa([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <div className={`flex flex-wrap gap-2 ${stretta ? "w-full" : "justify-center"}`}>
        <button type="button" className="btn-primary" disabled={lavoro || controllo} onClick={() => input.current?.click()}>
          {lavoro ? "Leggo il file…" : multiple ? "Scegli i file" : "Scegli il file"}
        </button>
        {archivio && <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => (elenco ? setElenco(null) : apri())} aria-expanded={!!elenco}>Dall&apos;archivio</button>}
      </div>
      {/* il pulsante viene prima della spiegazione: sul telefono restava fuori dallo schermo (26/12/2026) */}
      {!stretta && (
        <>
          <p className="max-w-xl text-sm text-ink-muted">{testo}</p>
          {voceAiuto && <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-ink-muted">{voceAiuto.dove === "CONDIVISO" ? "Il file:" : "I dati letti:"} <DoveFinisce tipo={voceAiuto.dove} /></p>}
          {ilFileCorto && <p className="max-w-xl text-xs text-ink-muted">Il file {ilFileCorto}</p>}
        </>
      )}
      {controllo && <p className="text-sm text-ink-muted" role="status">Controllo che file è…</p>}
      {fermi.length > 0 && (
        <ul className="flex w-full max-w-2xl flex-col gap-2 text-left text-sm" aria-label="File da caricare altrove">
          {fermi.map((e) => (
            <li key={`${e.file.name}${e.file.size}`} role="alert" className="rounded-control bg-warn-soft px-3 py-2 text-warn">
              <b className="break-all">{e.file.name}</b>{" "}
              {e.nonServe ? e.nonServe.cosa : <>sembra il file <b>{e.r!.nome}</b> ({e.r!.perche}): va caricato in <b>{e.r!.pagina}</b>{e.r!.chiusa ? ": lo carica chi segue quella pagina, che tu non puoi aprire" : stessaPagina(e.r!, pagina) ? ", in un altro punto di questa pagina" : ""}.{e.r!.anche && !e.r!.anche.chiusa && <> Va anche in <b>{e.r!.anche.pagina}</b>, {e.r!.anche.quando}.</>}</>}
              <span className="mt-1.5 flex flex-wrap gap-2">
                {e.r && !e.r.chiusa && <button type="button" className="btn-primary px-3 py-1 text-sm" onClick={() => void portaLi(e.file, e.r!)}>{e.r.zona ? "Portalo lì e caricalo" : stessaPagina(e.r, pagina) ? "Apri il punto giusto" : "Apri la pagina giusta"}</button>}
                {e.r?.anche && !e.r.anche.chiusa && <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => void portaLi(e.file, e.r!.anche!)}>{e.r.anche.zona ? "Portalo in" : "Apri"} {e.r.anche.pagina}</button>}
                <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => { setFermi(fermi.filter((x) => x !== e)); procedi([e.file]); }}>Caricalo qui lo stesso</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {errore && !elenco && <p className="text-xs font-semibold text-danger">{errore}</p>}
      {recenti.length > 0 && !elenco && (
        <ul className="flex max-w-2xl flex-col gap-0.5 text-xs text-ink-muted" aria-label="Trascinati di recente qui">
          {recenti.map((f) => <li key={f.hash}>Trascinato qui {f.mio ? "da te" : `da ${f.caricatoDa}`} il {ora(f.caricatoIl)}: <span className="break-all font-medium text-ink">{f.nome}</span></li>)}
        </ul>
      )}
      {elenco && (
        <div className="w-full max-w-2xl rounded-control border border-line bg-surface-raised p-3 text-left text-sm">
          {elenco.length === 0 ? <p className="text-ink-muted">Nessun file adatto nell&apos;archivio. I file che trascini restano su questo PC {LIMITI.giorni} giorni{sulSito ? ` e sul sito ${GIORNI_CONDIVISI}` : ""}.</p> : (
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
