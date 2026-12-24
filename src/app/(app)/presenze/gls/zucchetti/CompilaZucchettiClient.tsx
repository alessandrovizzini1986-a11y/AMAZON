"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Guida } from "@/components/Guida";
import { Dropzone } from "@/components/Dropzone";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { archivia, riprendi } from "@/lib/archivioFile";
import { condividi, scaricaCondiviso } from "@/lib/fileCondivisi";
import { elencoFileCondivisi } from "@/lib/fileCondivisiServer";
import { isZucchetti, leggiZucchetti, mappaZucchetti, type MappaZucchetti, type Zucchetti } from "@/domain/gls/verifica";
import {
  celleDaScrivere, DA_CHIEDERE, erroreFascia, fasciaScritta, frasePiano, GIORNI_SETTIMANA, hhmm, minutiDaTesto, ORDINE_GIORNI, oreSettimana, pianoZucchetti, pulita, STATO_SCRITTO,
  type Fascia, type NeiFestivi, type PersonaPiano, type Scelta, type Settimana,
} from "@/domain/gls/compilaZucchetti";
import { etichettaMese } from "@/lib/mesi";
import { registraZucchettiGls } from "../actions";

/** La stessa zona della Verifica GLS: lo Zucchetti compilato va lì, così la verifica lo trova da sola. */
const ZONA = "File GLS del mese", PAGINA_GLS = "/presenze/gls";
const n1 = (x: number) => (Math.round(x * 100) / 100).toLocaleString("it-IT");
const ggmm = (iso: string) => `${Number(iso.slice(8))}/${iso.slice(5, 7)}`;
const elenco = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);
const pct = (p: number | null) => (p === null ? "—" : `${n1(p * 100)}%`);
const conOrari = (z: Zucchetti) => z.persone.filter((p) => Object.keys(p.giorni).length).length;

type Letto = { nome: string; buffer: ArrayBuffer; dati: Zucchetti; mappa: MappaZucchetti; chi?: string };

/** L'orario della settimana in una riga: i giorni con lo stesso orario insieme («lun–ven 08:30–12:30 e 13:30–17:30; sab 08:00–12:00»). */
function settimanaScritta(s: Settimana): string {
  const gruppi: { giorni: number[]; testo: string }[] = [];
  for (const g of ORDINE_GIORNI) {
    if (!s[g]) continue;
    const testo = fasciaScritta(s[g]), ultimo = gruppi[gruppi.length - 1];
    if (ultimo && ultimo.testo === testo) ultimo.giorni.push(g); else gruppi.push({ giorni: [g], testo });
  }
  const corto = (g: number) => GIORNI_SETTIMANA[g].slice(0, 3);
  return gruppi.length ? gruppi.map((x) => `${x.giorni.length > 2 ? `${corto(x.giorni[0])}–${corto(x.giorni[x.giorni.length - 1])}` : x.giorni.map(corto).join(", ")} ${x.testo}`).join("; ") : "nessun giorno di lavoro";
}

export function CompilaZucchettiClient({ festivi }: { festivi: string[] }) {
  const [nuovo, setNuovo] = useState<Letto | null>(null);
  const [prima, setPrima] = useState<Letto | null>(null);
  const [lavoro, setLavoro] = useState(false);
  const [errori, setErrori] = useState<string[]>([]);
  const [apertura, setApertura] = useState<"" | "cerco" | "fatto" | "niente">("");
  const [scelte, setScelte] = useState<Record<string, Scelta>>({});
  const [neiFestivi, setNeiFestivi] = useState<NeiFestivi | null>(null);
  const [aperta, setAperta] = useState<string | null>(null);
  const [fatto, setFatto] = useState<{ nome: string; celle: number; sulSito: boolean } | null>(null);
  const toccato = useRef(false);
  const router = useRouter();

  const leggi = async (file: File, chi?: string): Promise<Letto | null> => {
    const buffer = await file.arrayBuffer();
    const g = await workbookToGrids(buffer);
    return isZucchetti(g) ? { nome: file.name, buffer, dati: leggiZucchetti(g), mappa: mappaZucchetti(g), chi } : null;
  };
  /** Tra i file letti: da compilare è quello del mese più avanti; gli orari si prendono da quello del mese prima, se ne ha. */
  const sistema = (letti: Letto[]) => {
    const perMese = new Map<string, Letto>();
    for (const l of letti) if (!perMese.has(l.dati.mese)) perMese.set(l.dati.mese, l); // il primo letto è il più recente
    const mesi = [...perMese.keys()].sort();
    const ultimo = mesi[mesi.length - 1];
    if (!ultimo) return;
    const candidati = mesi.slice(0, -1).reverse().map((m) => perMese.get(m)!).filter((l) => conOrari(l.dati) > 0);
    setNuovo(perMese.get(ultimo)!); setPrima(candidati[0] ?? null); setScelte({}); setNeiFestivi(null); setAperta(null); setFatto(null);
  };

  // all'apertura prende da solo gli Zucchetti già caricati tra i file GLS, da chiunque (prima da questo PC, poi dal sito)
  useEffect(() => {
    let vivo = true;
    (async () => {
      setApertura("cerco");
      try {
        const sito = (await elencoFileCondivisi(PAGINA_GLS)).filter((x) => x.sezione === ZONA && /\.xlsm$/i.test(x.nome)).slice(0, 6);
        const letti: Letto[] = [];
        for (const x of sito) {
          if (!vivo || toccato.current) return;
          try {
            let file = (await riprendi([x.hash], ZONA))[0];
            if (!file) { file = await scaricaCondiviso(x); void archivia([file], ZONA); }
            const l = await leggi(file, `${x.mio ? "da te" : `da ${x.caricatoDa}`} il ${new Date(x.caricatoIl).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" })}`);
            if (l) letti.push(l);
          } catch { /* un file che non si legge più: si passa al prossimo */ }
        }
        if (!vivo || toccato.current) return;
        if (letti.length) { sistema(letti); setApertura("fatto"); } else setApertura("niente");
      } catch { if (vivo) setApertura("niente"); }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const aggiungi = async (files: File[]) => {
    setLavoro(true); toccato.current = true;
    const err: string[] = [], letti: Letto[] = [];
    for (const file of files) {
      try {
        const l = await leggi(file);
        if (l) { letti.push(l); void archivia([file], ZONA); void condividi([file], { sezione: ZONA, pagina: PAGINA_GLS, riservato: true }); }
        else err.push(`${file.name}: non è uno Zucchetti (manca il foglio con le colonne MATR e VERSO).`);
      } catch (e) { err.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    if (letti.length) sistema([...letti, ...[nuovo, prima].filter((x): x is Letto => !!x)]);
    setErrori(err); setLavoro(false);
  };

  const piano = useMemo(() => (nuovo ? pianoZucchetti({ prima: prima?.dati ?? null, nuovo: nuovo.dati, festiviPrima: festivi, festivi, neiFestivi, scelte }) : null), [nuovo, prima, festivi, neiFestivi, scelte]);
  const daChiedere = piano?.persone.filter((p) => DA_CHIEDERE.includes(p.stato) || scelte[p.cf]) ?? [];
  const copiate = piano?.persone.filter((p) => !DA_CHIEDERE.includes(p.stato) && !scelte[p.cf]) ?? [];
  const giaTutto = !!piano && piano.persone.length > 0 && piano.persone.every((p) => p.stato === "GIA");

  const cambia = (p: PersonaPiano, g: number, campo: keyof Fascia, testo: string) => {
    const m = minutiDaTesto(testo);
    if (m === undefined) return;
    const settimana = p.settimana.map((f, i) => (i === g ? pulita({ ...(f ?? { e1: null, u1: null, e2: null, u2: null }), [campo]: m }) : f));
    setScelte((s) => ({ ...s, [p.cf]: { settimana, ok: false } })); setFatto(null);
  };
  const copiaLunedi = (p: PersonaPiano) => { setScelte((s) => ({ ...s, [p.cf]: { settimana: p.settimana.map((f, i) => (i >= 2 && i <= 5 ? p.settimana[1] : f)), ok: false } })); setFatto(null); };
  const conferma = (p: PersonaPiano) => { setScelte((s) => ({ ...s, [p.cf]: { settimana: p.settimana, ok: true } })); setAperta(null); setFatto(null); };
  const riapri = (p: PersonaPiano) => { setScelte((s) => ({ ...s, [p.cf]: { settimana: p.settimana, ok: false } })); setAperta(p.cf); setFatto(null); };

  const scarica = async () => {
    if (!piano || !nuovo || !piano.pronto) return;
    setLavoro(true); setErrori([]);
    try {
      const { orari, totali, senzaRiga } = celleDaScrivere(piano, nuovo.mappa);
      if (senzaRiga.length) throw new Error(`nel file mancano le righe dell'orario di ${senzaRiga.length === 1 ? "una persona" : `${senzaRiga.length} persone`}: non l'ho compilato`);
      const { scriviOrariZucchetti } = await import("@/lib/gls/zucchettiFile");
      const esito = await scriviOrariZucchetti(nuovo.buffer, nuovo.mappa.foglio, orari, totali);
      // prova del nove prima di consegnarlo: il file riletto deve avere le ore del piano
      const riletto = leggiZucchetti(await workbookToGrids(esito.file));
      const attese = Math.round(piano.persone.reduce((a, p) => a + p.oreMese, 0) * 100), lette = Math.round(riletto.persone.reduce((a, p) => a + Object.values(p.giorni).reduce((b, x) => b + x.ore, 0), 0) * 100);
      if (attese !== lette) throw new Error(`il file compilato non torna con il piano (${n1(lette / 100)} ore scritte contro ${n1(attese / 100)} attese): non l'ho consegnato`);
      const file = new File([esito.file as BlobPart], nuovo.nome, { type: "application/vnd.ms-excel.sheet.macroEnabled.12" });
      const url = URL.createObjectURL(file), a = document.createElement("a");
      a.href = url; a.download = nuovo.nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      // va anche tra i file GLS del sito: la Verifica GLS userà questo, e il mese prossimo gli orari si prendono da qui
      void archivia([file], ZONA);
      const sulSito = (await condividi([file], { sezione: ZONA, pagina: PAGINA_GLS, riservato: true }).catch(() => 0)) > 0;
      setFatto({ nome: nuovo.nome, celle: esito.scritte, sulSito });
      // resta scritto che lo Zucchetti del mese è compilato (solo conteggi): se non riesce, il file vale lo stesso
      void registraZucchettiGls({ mese: piano.mese, persone: piano.persone.length, orari: esito.scritte }).then(() => router.refresh()).catch(() => undefined);
    } catch (e) { setErrori([e instanceof Error ? e.message : String(e)]); }
    setLavoro(false);
  };

  const editor = (p: PersonaPiano) => (
    <div className="mt-2 flex flex-col gap-2">
      <div className="grid gap-1.5">
        {ORDINE_GIORNI.map((g) => {
          const f = p.settimana[g], err = p.errori[g];
          const campo = (k: keyof Fascia, et: string) => <label className="flex min-w-0 flex-col text-[11px] font-semibold text-ink-muted">{et}<input type="time" className="input h-10 w-full min-w-0" aria-label={`${GIORNI_SETTIMANA[g]}: ${et}`} defaultValue={hhmm(f?.[k] ?? null)} key={`${p.cf}-${g}-${k}-${f?.[k] ?? ""}`} onBlur={(e) => e.target.value !== hhmm(f?.[k] ?? null) && cambia(p, g, k, e.target.value)} /></label>;
          return (
            <div key={g} className={`rounded-control border px-3 py-2 ${err ? "border-danger bg-danger-soft" : "border-line"}`}>
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm"><span className="font-semibold capitalize">{GIORNI_SETTIMANA[g]}</span><span className="text-[13px] text-ink-muted">{f ? `${n1(oreSettimana(p.settimana.map((x, i) => (i === g ? x : null))))} ore` : "riposo"}{p.seguiti && p.seguiti[g][1] > 0 && p.stato !== "NUOVA" ? ` · nel mese prima ${p.seguiti[g][0]} volte su ${p.seguiti[g][1]}` : ""}</span></p>
              <div className="mt-1 grid grid-cols-2 gap-2 sm:max-w-xl sm:grid-cols-4">
                {campo("e1", "Entrata")}{campo("u1", "Uscita")}{campo("e2", "Entrata 2")}{campo("u2", "Uscita 2")}
              </div>
              {err && <p className="mt-1 text-[13px] font-semibold text-danger">{err}</p>}
            </div>
          );
        })}
      </div>
      <p className="text-sm">In una settimana: <b>{n1(oreSettimana(p.settimana))} ore</b>{p.pct !== null ? ` (part-time ${pct(p.pct)})` : ""}. Un giorno lasciato vuoto è riposo.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary h-10" disabled={p.errori.some(Boolean) || !p.settimana.some(Boolean)} onClick={() => conferma(p)}>Va bene così</button>
        <button type="button" className="btn-secondary h-10" disabled={!p.settimana[1]} onClick={() => copiaLunedi(p)}>Copia il lunedì da martedì a venerdì</button>
      </div>
      {!p.settimana.some(Boolean) && <p className="text-[13px] text-warn">Scrivi almeno un giorno di lavoro: uno Zucchetti senza orario per questa persona resterebbe vuoto.</p>}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {apertura === "cerco" && !toccato.current && <p className="text-sm text-ink-muted" role="status">Cerco gli Zucchetti già caricati tra i file GLS…</p>}

      <section className="card p-4 md:p-5" aria-live="polite">
        <h2 className="text-[19px] font-semibold">I due file<Guida
          cosa="Lo Zucchetti da compilare (il mese più avanti tra quelli caricati) e quello del mese prima, da cui si prendono gli orari."
          da="Gli Zucchetti caricati tra i «File GLS del mese», da chiunque, e quelli che trascini qui sotto."
          come="Tra i file letti vale il mese più avanti come «da compilare»; gli orari si prendono dallo Zucchetti del mese più vicino prima di quello, purché abbia degli orari scritti."
          perche="Per vedere subito se manca uno dei due: senza il mese prima, gli orari vanno scritti a mano persona per persona." /></h2>
        <ul className="mt-2 grid gap-3 md:grid-cols-2">
          <li className={`rounded-control border p-3 text-sm ${nuovo ? "border-line" : "border-warn bg-warn-soft"}`}>
            <p className="font-semibold">1. Da compilare</p>
            {nuovo ? <><p className="mt-0.5 text-[15px] font-semibold capitalize">{etichettaMese(nuovo.dati.mese)}</p><p className="break-words text-[13px] text-ink-muted">{nuovo.nome}{nuovo.chi ? ` · caricato ${nuovo.chi}` : ""}<span className="block">{nuovo.dati.persone.length} persone, {conOrari(nuovo.dati) ? `${conOrari(nuovo.dati)} hanno già degli orari` : "nessun orario scritto"}.</span></p></> : <p className="mt-0.5">Trascina qui sotto lo Zucchetti vuoto del mese nuovo.</p>}
          </li>
          <li className={`rounded-control border p-3 text-sm ${prima || giaTutto ? "border-line" : "border-warn bg-warn-soft"}`}>
            <p className="font-semibold">2. Gli orari li prendo da</p>
            {prima ? <><p className="mt-0.5 text-[15px] font-semibold capitalize">{etichettaMese(prima.dati.mese)}</p><p className="break-words text-[13px] text-ink-muted">{prima.nome}{prima.chi ? ` · caricato ${prima.chi}` : ""}<span className="block">{conOrari(prima.dati)} persone con l&apos;orario.</span></p>{piano && !piano.consecutivi && <p className="mt-1 font-semibold text-warn">Attenzione: non è il mese subito prima di {etichettaMese(nuovo!.dati.mese).toLowerCase()}.</p>}</>
              : <p className="mt-0.5">{nuovo ? <>Manca lo Zucchetti <b>compilato</b> del mese prima di {etichettaMese(nuovo.dati.mese).toLowerCase()}: trascinalo qui sotto. Senza, l&apos;orario di ogni persona va scritto a mano.</> : "Lo Zucchetti compilato del mese prima."}</p>}
          </li>
        </ul>
      </section>

      {errori.map((e) => <p key={e} role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger [overflow-wrap:anywhere]">{e}</p>)}

      {piano && nuovo && !giaTutto && (
        <>
          <section className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">Cosa scriverò in {etichettaMese(piano.mese).toLowerCase()}<Guida
              cosa="Quante persone prendono l'orario dal mese prima e per quante il sito si ferma e chiede."
              da="Lo Zucchetti da compilare e quello del mese prima."
              come="Per ogni persona e per ogni giorno della settimana vale l'orario che nel mese prima ha avuto più spesso in quel giorno. Ogni data del mese nuovo prende l'orario del suo giorno della settimana. Il sito si ferma per chi è nuovo, per chi nel mese prima non ha un orario regolare e per chi ha cambiato part-time."
              perche="Per sapere a colpo d'occhio quanto c'è da decidere prima di scaricare il file." /></h2>
            <p className="mt-1 text-[15px]">{frasePiano(piano)}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ["Persone", String(piano.persone.length), "nel file da compilare"],
                ["Dal mese prima", String(piano.persone.filter((p) => p.stato === "COPIATA").length), "orario regolare, copiato"],
                ["Da decidere", String(piano.daDecidere), piano.daDecidere ? "il sito si è fermato" : "niente da decidere"],
                ["Ore del mese", n1(piano.persone.reduce((a, p) => a + p.oreMese, 0)), "in tutto, con l'orario scelto"],
              ].map(([t, v, s], i) => (
                <div key={t} className={`rounded-control border p-3 ${i === 2 && piano.daDecidere ? "border-danger bg-danger-soft" : "border-line"}`}><div className="text-xs font-semibold text-ink-muted">{t}</div><div className={`text-2xl font-bold ${i === 2 && piano.daDecidere ? "text-danger" : ""}`}>{v}</div><div className="text-[12px] text-ink-muted">{s}</div></div>
              ))}
            </div>
            {piano.uscite.length > 0 && <p className="mt-3 text-sm text-ink-muted">{piano.uscite.length === 1 ? "Una persona del mese prima non è più" : `${piano.uscite.length} persone del mese prima non sono più`} nel file nuovo: {elenco(piano.uscite.map((u) => u.nome))}. Non c&apos;è niente da fare.</p>}
          </section>

          {piano.festivi.length > 0 && (
            <section id="festivi" className={`card scroll-mt-28 p-4 md:p-5 ${piano.serveSceltaFestivi ? "border-danger" : ""}`}>
              <h2 className="text-[19px] font-semibold">Nei festivi cosa scrivo?<Guida
                cosa="I festivi del mese che cadono in un giorno in cui, con l'orario della settimana, qualcuno lavorerebbe."
                da="Le festività nazionali e il patrono di GLS (30 novembre). Il 24 e il 31 dicembre non sono festivi."
                come="«Vuoti» lascia senza orario quei giorni per tutti; «orario normale» scrive l'orario del giorno della settimana anche lì."
                perche="Il sito non lo decide da solo: dipende da come va compilato lo Zucchetti." /></h2>
              <p className="mt-1 text-sm">In {etichettaMese(piano.mese).toLowerCase()} {piano.festivi.length === 1 ? "c'è un festivo" : `ci sono ${piano.festivi.length} festivi`} in un giorno di lavoro: <b>{elenco(piano.festivi.map((d) => `${GIORNI_SETTIMANA[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${ggmm(d)}`))}</b>.</p>
              <div className="mt-2 flex flex-col gap-2 text-sm">
                {([["VUOTO", "Lasciali vuoti: nei festivi nessun orario."], ["NORMALE", "Scrivi l'orario normale anche nei festivi."]] as const).map(([v, t]) => (
                  <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-control border px-3 py-2 ${neiFestivi === v ? "border-brand bg-brand-light" : "border-line"}`}><input type="radio" name="festivi" checked={neiFestivi === v} onChange={() => { setNeiFestivi(v); setFatto(null); }} />{t}</label>
                ))}
              </div>
            </section>
          )}

          {daChiedere.length > 0 && (
            <section id="da-decidere" className="card scroll-mt-28 p-4 md:p-5">
              <h2 className="text-[19px] font-semibold">Persone da decidere ({daChiedere.filter((p) => !p.risolta).length} su {daChiedere.length})<Guida
                cosa="Le persone per cui il sito si è fermato: nuove, con un orario non regolare nel mese prima, o con il part-time cambiato."
                da="Il confronto tra lo Zucchetti da compilare e quello del mese prima."
                come="Per ognuna scrivi o controlla l'orario di ogni giorno della settimana e premi «Va bene così». Per chi ha già un orario nel mese prima il sito propone il più frequente, e dice quante volte l'ha trovato."
                perche="Finché ne resta una senza «Va bene così» il file non si scarica: così nessuno resta con un orario sbagliato o vuoto senza che tu lo sappia." /></h2>
              <ul className="mt-3 flex flex-col gap-3">
                {daChiedere.map((p) => {
                  const apri = !p.risolta || aperta === p.cf;
                  return (
                    <li key={p.cf} className={`rounded-control border p-3 ${p.risolta ? "border-line" : "border-danger"}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="min-w-0 text-[15px] font-semibold [overflow-wrap:anywhere]">{p.nome} <span className="font-normal text-ink-muted">· matricola {p.matricola || "—"} · part-time {pct(p.pct)}</span></p>
                        {p.risolta ? <span className="badge-ok">deciso</span> : <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">da decidere</span>}
                      </div>
                      <p className="mt-0.5 text-sm"><b className="font-semibold">{STATO_SCRITTO[p.stato].charAt(0).toUpperCase() + STATO_SCRITTO[p.stato].slice(1)}</b>: {p.perche}.</p>
                      {!apri && <p className="mt-1 text-sm">{settimanaScritta(p.settimana)} · {n1(oreSettimana(p.settimana))} ore a settimana · {n1(p.oreMese)} nel mese. <button type="button" className="font-semibold text-brand underline" onClick={() => riapri(p)}>Cambia</button></p>}
                      {apri && editor(p)}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <Esplodi id="copiate" titolo={`Con l'orario del mese prima (${copiate.length})`} riassunto={copiate.length ? `${n1(copiate.reduce((a, p) => a + p.oreMese, 0))} ore nel mese. Aprila per controllare o cambiare l'orario di una persona.` : "Nessuna."}>
            <div className="overflow-x-auto">
              <table className="table-base text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="La persona, come è scritta nello Zucchetti.">Persona</ThSpiegato>
                  <ThSpiegato cosa="La percentuale di part-time scritta nel file nuovo (100 = tempo pieno).">Part-time</ThSpiegato>
                  <ThSpiegato cosa="L'orario di ogni giorno della settimana che verrà scritto." come="Per ogni giorno della settimana, l'orario che nel mese prima la persona ha avuto più spesso in quel giorno." da="Lo Zucchetti del mese prima.">Orario della settimana</ThSpiegato>
                  <ThSpiegato cosa="Le ore di una settimana con questo orario.">Ore a settimana</ThSpiegato>
                  <ThSpiegato cosa="Le ore che verranno scritte nel mese nuovo." come="L'orario di ogni giorno della settimana, sulle date del mese; i festivi contano solo se hai scelto di scriverli.">Ore nel mese</ThSpiegato>
                  <th></th>
                </tr></thead>
                <tbody>
                  {copiate.map((p) => (
                    <tr key={p.cf}><td className="font-semibold">{p.nome}</td><td>{pct(p.pct)}</td><td>{p.stato === "GIA" ? "già compilata nel file: non la tocco" : settimanaScritta(p.settimana)}</td><td>{p.stato === "GIA" ? "—" : n1(oreSettimana(p.settimana))}</td><td>{n1(p.oreMese)}</td><td>{p.stato !== "GIA" && <button type="button" className="font-semibold text-brand underline" onClick={() => riapri(p)}>Cambia</button>}</td></tr>
                  ))}
                </tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td><td>{copiate.length} persone</td><td></td><td>{n1(copiate.reduce((a, p) => a + (p.stato === "GIA" ? 0 : oreSettimana(p.settimana)), 0))}</td><td>{n1(copiate.reduce((a, p) => a + p.oreMese, 0))}</td><td></td></tr></tfoot>
              </table>
            </div>
          </Esplodi>

          <section id="scarica" className="card scroll-mt-28 p-4 md:p-5" aria-live="polite">
            <h2 className="text-[19px] font-semibold">Scarica lo Zucchetti compilato<Guida
              cosa="Il file di partenza con dentro gli orari, pronto da mandare."
              da="Il file che hai caricato: il sito ci scrive solo le celle dell'orario."
              come="Macro, formati, formule e tutto il resto restano come sono. Prima di consegnarlo il sito rilegge il file e controlla che le ore scritte siano quelle del piano."
              perche="È il file da usare: lo stesso nome, così chi lo riceve lo riconosce." /></h2>
            {piano.pronto ? <p className="mt-1 text-sm text-ok">È tutto deciso: {n1(piano.persone.reduce((a, p) => a + p.oreMese, 0))} ore per {piano.persone.length} persone.</p>
              : <ul className="mt-1 text-sm text-danger">{piano.manca.filter((m) => !m.startsWith("manca lo Zucchetti") || piano.daDecidere > 0).map((m) => <li key={m}>• Prima di scaricare: {m}.</li>)}</ul>}
            <p className="mt-3"><button type="button" className="btn-primary h-11" disabled={!piano.pronto || lavoro} onClick={scarica}>{lavoro ? "Sto scrivendo il file…" : "Scarica lo Zucchetti compilato"}</button></p>
            {fatto && <p className="mt-3 rounded-control bg-ok-soft px-3 py-2 text-sm text-ok">✓ Scaricato «{fatto.nome}»: {fatto.celle.toLocaleString("it-IT")} orari scritti, riletto e controllato. {fatto.sulSito ? "L'ho messo anche tra i file GLS del sito: la pagina Presenze GLS userà questo, e il mese prossimo gli orari si prendono da qui." : "Non sono riuscito a metterlo tra i file GLS del sito: caricalo tu in Presenze GLS."}</p>}
          </section>
        </>
      )}

      {giaTutto && nuovo && <p className="card p-5 text-sm text-ok">Lo Zucchetti di {etichettaMese(nuovo.dati.mese).toLowerCase()} è già compilato: tutte le {nuovo.dati.persone.length} persone hanno un orario. Quando arriva quello vuoto del mese dopo, trascinalo qui sotto: gli orari li prendo da questo.</p>}

      <Dropzone
        titolo="Zucchetti GLS da compilare" multiple accept=".xlsm,.xlsx" lavoro={lavoro} onFiles={aggiungi} riservato archivio={false} condividi={false} compatta={!!nuovo}
        testo={<>Lo Zucchetti <b>vuoto</b> del mese nuovo e, se non c&apos;è già, quello <b>compilato</b> del mese prima (<code className="break-all">GLS_AAAA_MM_Castelmaggiore__Autisti.xlsm</code>). Li riconosco dal contenuto: quale dei due è quale lo capisco dal mese.</>}
      />
    </div>
  );
}
