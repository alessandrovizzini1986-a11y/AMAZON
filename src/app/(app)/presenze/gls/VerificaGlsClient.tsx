"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Guida } from "@/components/Guida";
import { Dropzone } from "@/components/Dropzone";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { isPresenzeGls, leggiPresenzeGls, mesePresenzeGls, type PresenzeGls } from "@/domain/gls/presenze";
import { controlloBadgebox, isBadgebox, leggiBadgebox, NOME_BADGEBOX } from "@/domain/gls/badgebox";
import { ControlloBadgebox } from "@/components/gls/ControlloBadgebox";
import { giorniGls, type EsitoMalattiaGls } from "@/domain/gls/malattia";
import { fraseCertificato } from "@/domain/personale/malattiaTracking";
import { useInVista } from "@/components/InVista";
import { elencoFileCondivisi } from "@/lib/fileCondivisiServer";
import { prendiFile, quandoChi } from "@/lib/gls/ultimiFile";
import { apriPerVerifica, daAprireInVerifica, PAGINE_PRESENZE_GLS, type TipoFileGls } from "@/domain/gls/ultimiFile";
import { malattieGls, registraVerificaGls } from "./actions";
import { coperturaLog, notaLog, rispostaVerificaGls, tracciaVerificaGls } from "./sintesi";
import {
  AREA, TITOLO, ultimoGiornoCompilatoGls, csvVerificaGls, isGiornalieroGls, isLogGls, isTimbrature, isZucchetti, leggiGiornalieroGls, leggiLogGls, leggiTimbrature, leggiZucchetti, riepilogoVerificaGls, verificaGls,
  type AreaGls, type CodiceGls, type GiornalieroGls, type LogGls, type Timbrature, type Zucchetti,
} from "@/domain/gls/verifica";
import type { SheetGrid } from "@/domain/presenze/grid";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const it = (m: string) => `${MESI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const giorno = (iso: string) => `${["dom", "lun", "mar", "mer", "gio", "ven", "sab"][new Date(iso + "T12:00:00Z").getUTCDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const AREE: { id: AreaGls; titolo: string; cosa: string; guida: { cosa: string; da: string; come?: string; perche?: string } }[] = [
  { id: "LOG", titolo: "Chi era in giro: log giornaliero e file presenze", cosa: "Chi nel log è uscito in giro ma nel file presenze quel giorno non ha ore. Il driver si riconosce dal nome.", guida: { cosa: "Chi è uscito in giro senza ore nel file presenze, e chi ha ore senza essere uscito.", da: "Il log giornaliero GLS e il file presenze del mese, trascinati in questa pagina. Il driver si riconosce dal nome.", perche: "Per trovare giornate lavorate e non segnate, o segnate e non lavorate." } },
  { id: "MALATTIA", titolo: "Malattia e certificati", cosa: "La malattia scritta nel file presenze dei dipendenti, confrontata giorno per giorno con i certificati arrivati all'azienda.", guida: { cosa: "I giorni in cui il file presenze e i certificati di malattia non vanno d'accordo: ore di lavoro o ferie in un giorno coperto da un certificato, oppure malattia senza certificato.", da: "Il file presenze GLS del mese (il controllo si fa in questo browser: al confronto vanno solo le lettere dei giorni) e il registro dei certificati di malattia caricato dal titolare.", come: "Stesso confronto di Amazon. «Malattia senza certificato» compare solo per i giorni di cui i certificati sono già arrivati. Il giorno in cui una malattia comincia non si segnala se ci sono ore di lavoro. Vale per i dipendenti, non per i somministrati.", perche: "Per correggere il file presenze prima di mandarlo, e per chiedere i certificati che mancano. La pagina non mostra mai il certificato." } },
  { id: "TIMBRATURE", titolo: NOME_BADGEBOX, cosa: "Chi non timbra, e dove le ore del file non corrispondono al tempo tra entrata e uscita.", guida: { cosa: "Chi ha giorni lavorati senza timbratura, e dove le ore del file non tornano con quelle timbrate.", da: "L'export Badgebox (timbrature) e il file presenze del mese, trascinati in questa pagina.", come: "Le ore timbrate sono il tempo tra entrata e uscita, pausa compresa.", perche: "Per sapere chi non timbra e in quali giorni." } },
  { id: "PRESENZE", titolo: "Presenze e orario di contratto", cosa: "Le ore scritte nel file presenze, confrontate con l'orario standard dello Zucchetti.", guida: { cosa: "I giorni in cui le ore scritte nel file presenze non tornano con l'orario di contratto.", da: "Il file presenze GLS del mese e lo Zucchetti con gli orari standard, trascinati in questa pagina.", perche: "Per trovare le ore da correggere prima di chiudere il mese." } },
  { id: "ZUCCHETTI", titolo: "Zucchetti", cosa: "Chi manca da una parte o dall'altra e chi ha un part-time diverso tra i due file.", guida: { cosa: "Le persone che sono in un file e non nell'altro, e quelle con un part-time diverso tra i due.", da: "Il file presenze GLS e lo Zucchetti del mese, trascinati in questa pagina.", perche: "Se i due file non parlano delle stesse persone, i controlli sulle ore non valgono per tutti." } },
];
/** Cosa fare per ogni tipo di riga, in una frase. */
const FARE: Record<CodiceGls, string> = {
  VUOTO: "Chiedi il giustificativo (ferie, malattia, permesso) oppure fai scrivere le ore.",
  MANCANO: "Manca un giustificativo per le ore che non tornano, oppure le ore lavorate sono incomplete.",
  TROPPE: "Nello stesso giorno c'è un giustificativo intero e anche lavoro: uno dei due è sbagliato.",
  FUORI_CONTRATTO: "Il part-time ha lavorato in un giorno che non è suo: quelle ore sono supplementari, non ordinarie.",
  ORARIO: "Controlla entrate e uscite scritte nel file.",
  RIPOSO: "Lo segnala il file stesso: troppi giorni di lavoro di fila.",
  NON_IN_ZUCCHETTI: "Va aggiunto allo Zucchetti con il suo orario standard.",
  NON_IN_PRESENZE: "È nello Zucchetti ma non nel file presenze: è cessato o manca dal file?",
  PT_DIVERSO: "Uno dei due file ha la percentuale sbagliata: vale il contratto.",
  LOG_SENZA_ORE: "Il log dice che quel giorno era in giro, ma nel file presenze non ha ore: se c'è un giustificativo, uno dei due è sbagliato.",
  ORE_SENZA_LOG: "Nel file ha ore lavorate, ma nel log di quel giorno non compare: ha lavorato davvero, o manca la riga nel log?",
  LOG_ORE_SOPRA: "Nel file ci sono più ore di quanto è durato il giro, dalla prima entrata all'ultima uscita.",
  LOG_ORE_SOTTO: "Il giro è durato molto più delle ore scritte: straordinario non imputato?",
  LOG_SENZA_NOME: "Nel log c'è un driver che nel file presenze non riconosco dal nome: controlla come è scritto.",
  MAI_TIMBRA: "Ha ore nel file ma in tutto il mese non ha mai timbrato.",
  NON_TIMBRA: "Quel giorno ha ore nel file ma nessuna timbratura.",
  TIMBRA_SENZA_ORE: "Ha timbrato, ma nel file quel giorno non ha ore lavorate.",
  DISPARI: "Manca un'entrata o un'uscita: le ore timbrate non si possono calcolare.",
  ORE_SOPRA: "Nel file ci sono più ore di quelle passate tra entrata e uscita.",
  ORE_SOTTO: "È rimasto timbrato molto più a lungo delle ore scritte: straordinario non imputato, o uscita timbrata tardi.",
  MAL_GIRO: "Da verificare subito: o non era malato e il file presenze è sbagliato, o qualcun altro ha fatto il giro al suo posto.",
  LAV_MAL: "Controlla se ha lavorato davvero: se no, nel file presenze va messa la malattia.",
  ASS_MAL: "Di regola va messa la malattia. Se resta così, serve sapere perché.",
  MAL_CERT: "Se era un'altra assenza va corretto il file presenze; se era malattia serve il certificato.",
};

/** Il titolo della zona di caricamento: è anche il nome con cui i file stanno nell'archivio del sito. */
const ZONA = "File GLS del mese";
/** Quanti degli ultimi file dell'archivio si provano ad aprire da soli (i quattro del mese, più qualche versione vecchia). */
const ULTIMI = 8;
const oggiIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const ultimoDelMese = (mese: string) => { const [y, m] = mese.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const gma = (iso: string) => iso.split("-").reverse().join("/");

type Caricati = { presenze?: { nome: string; dati: GiornalieroGls; /** la griglia del mese dello stesso file, per il controllo Badgebox; null = quel foglio non c'è o non si legge */ mese: PresenzeGls | null; chi?: string }; zucchetti?: { nome: string; dati: Zucchetti; chi?: string }; timbrature?: { nome: string; grids: SheetGrid[]; chi?: string }; log?: { nome: string; grids: SheetGrid[]; chi?: string } };

export function VerificaGlsClient({ puoCompilare = false, puoFile = false }: { /** può aprire «Compila lo Zucchetti» (chi fa i controlli delle presenze) */ puoCompilare?: boolean; /** può aprire File GLS (chi carica i file del giorno) */ puoFile?: boolean }) {
  const [f, setF] = useState<Caricati>({});
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState<string[]>([]);
  const [errori, setErrori] = useState<string[]>([]);
  // file più recenti di quelli aperti da soli che non si sono aperti: si dicono, perché la risposta è su quelli di prima
  const [nonAperti, setNonAperti] = useState<{ nome: string; chi: string; presenze: boolean }[]>([]);
  const [aperti, setAperti] = useState<Set<CodiceGls>>(new Set());
  const [soloPersone, setSoloPersone] = useState(false);

  /** Legge un file e dice che cos'è; `chi` = chi l'ha caricato sul sito (quando arriva dall'archivio). */
  const leggi = async (file: File, chi?: string): Promise<{ pezzo: Caricati; detto: string } | null> => {
    const g = await workbookToGrids(await file.arrayBuffer());
    if (isGiornalieroGls(g)) {
      const m = mesePresenzeGls(g);
      if (!m) throw new Error("non riconosco il mese del file presenze (manca il foglio col nome del mese)");
      const dati = leggiGiornalieroGls(g, m);
      let griglia: PresenzeGls | null = null;
      try { if (isPresenzeGls(g)) griglia = leggiPresenzeGls(g, m); } catch { /* senza il foglio del mese il controllo Badgebox non si fa, e la pagina lo dice */ }
      return { pezzo: { presenze: { nome: file.name, dati, mese: griglia, chi } }, detto: `${file.name}: presenze di ${it(m)}, ${new Set(dati.giorni.map((x) => x.cf)).size} persone` };
    }
    if (isZucchetti(g)) {
      const dati = leggiZucchetti(g);
      return { pezzo: { zucchetti: { nome: file.name, dati, chi } }, detto: `${file.name}: Zucchetti di ${it(dati.mese)}, ${dati.persone.length} dipendenti${dati.persone.every((p) => !Object.keys(p.giorni).length) ? " (ancora vuoto: nessun orario scritto)" : ""}` };
    }
    if (isTimbrature(g)) return { pezzo: { timbrature: { nome: file.name, grids: g, chi } }, detto: `${file.name}: ${NOME_BADGEBOX}` };
    if (isLogGls(g)) return { pezzo: { log: { nome: file.name, grids: g, chi } }, detto: `${file.name}: log giornaliero` };
    return null;
  };
  const aggiungi = async (files: File[]) => {
    setLavoro(true); setErrori([]); toccato.current = true;
    const out: string[] = [], err: string[] = [];
    let nuovo: Caricati = { ...f };
    for (const file of files) {
      try {
        const x = await leggi(file);
        if (x) { nuovo = { ...nuovo, ...x.pezzo }; out.push(x.detto); }
        else err.push(`${file.name}: non lo riconosco. Servono il file presenze GLS, lo Zucchetti (foglio ORARI), il log giornaliero e l'export ${NOME_BADGEBOX}.`);
      } catch (e) { err.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    setF(nuovo); setMsg(out); setErrori(err); setNonAperti((v) => (nuovo.presenze !== f.presenze ? v.filter((x) => !x.presenze) : v)); setLavoro(false); setFinoA(null); setApertura("");
  };

  // All'apertura la pagina prende da sola gli ultimi file caricati in questa zona, da chiunque (titolare 22/12/2026: «come
  // mai Sara ha caricato i file GLS e io non li vedo?»). Prima li cerca su questo PC, poi sul sito; quelli scaricati restano
  // sul PC, così la volta dopo non si riscaricano. Per ogni tipo vale il più recente; chi trascina un file lo sostituisce.
  // Il file presenze vale anche se è stato trascinato in Costi GLS o in Metà mese; quale vale lo decide il contenuto
  // (`apriPerVerifica`).
  const toccato = useRef(false);
  const [apertura, setApertura] = useState<"" | "cerco" | "fatto" | "niente">("cerco");
  useEffect(() => {
    let vivo = true;
    (async () => {
      setApertura("cerco");
      try {
        const sito = daAprireInVerifica(await elencoFileCondivisi(PAGINE_PRESENZE_GLS), "/presenze/gls", ZONA, ULTIMI);
        const esito = await apriPerVerifica(sito, "/presenze/gls", async (x) => {
          const letto = await leggi(await prendiFile(x), quandoChi(x));
          return letto && { ...letto, tipo: Object.keys(letto.pezzo)[0] as TipoFileGls, mese: letto.pezzo.presenze?.dati.mese ?? letto.pezzo.zucchetti?.dati.mese ?? null };
        }, () => vivo && !toccato.current);
        if (!esito || !vivo || toccato.current) return;
        const nuovo = esito.presi.reduce<Caricati>((a, y) => ({ ...a, ...y.letto.pezzo }), {});
        const out = esito.presi.map(({ x, letto }) => `${letto.detto} (caricato ${quandoChi(x)})`);
        setNonAperti(esito.nonAperti.map(({ x, presenze }) => ({ nome: x.nome, chi: quandoChi(x), presenze })));
        if (Object.keys(nuovo).length) { setF(nuovo); setMsg(out); setApertura("fatto"); } else setApertura("niente");
      } catch { if (vivo) setApertura("niente"); }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mese = f.presenze?.dati.mese ?? null;
  // fino a che giorno controllare: di base l'ultimo giorno compilato nel file presenze (le presenze si scrivono qualche giorno dopo)
  const [finoA, setFinoA] = useState<string | null>(null);
  const [conOre, setConOre] = useState(false);
  const compilatoFinoA = useMemo(() => (f.presenze ? ultimoGiornoCompilatoGls(f.presenze.dati, oggiIso()) : null), [f.presenze]);
  const fino = mese ? (finoA && finoA.startsWith(mese) ? finoA : compilatoFinoA ?? ultimoDelMese(mese)) : null;
  // un export di un altro mese (la pagina apre da sola l'ultimo caricato) non ha timbrature di questo: senza, «non timbra mai» uscirebbe per tutti
  const letteTimbrature = useMemo<Timbrature | null>(() => { try { return mese && f.timbrature ? leggiTimbrature(f.timbrature.grids, mese) : null; } catch { return null; } }, [f.timbrature, mese]);
  const timbrature = letteTimbrature?.persone.length ? letteTimbrature : null;
  // chi timbra sul mese intero, per la sede: stesso conto che stava in Costi GLS. null = manca un file o un foglio
  const badgebox = useMemo(() => { try { const p = f.presenze?.mese; return p && f.timbrature && isBadgebox(f.timbrature.grids) ? controlloBadgebox(p.griglia, p.anagrafica, leggiBadgebox(f.timbrature.grids, p.mese)) : null; } catch { return null; } }, [f.presenze, f.timbrature]);
  const log = useMemo<LogGls | null>(() => { try { return mese && f.log ? leggiLogGls(f.log.grids, mese) : null; } catch { return null; } }, [f.log, mese]);
  const base = useMemo(() => (f.presenze && fino ? verificaGls({ giornaliero: f.presenze.dati, zucchetti: f.zucchetti?.dati, timbrature, log }, { finoA: fino, confrontaOre: conOre }) : null), [f.presenze, f.zucchetti, timbrature, log, fino, conOre]);
  // malattia: i giorni del file presenze vanno al sito, che li confronta con i certificati e rimanda solo le righe
  const [mal, setMal] = useState<{ stato: "" | "attesa" | "ok" | "negato" | "errore"; esito: EsitoMalattiaGls | null }>({ stato: "", esito: null });
  useEffect(() => {
    if (!f.presenze || !fino) { setMal({ stato: "", esito: null }); return; }
    let vivo = true;
    setMal((m) => ({ ...m, stato: "attesa" }));
    malattieGls({ mese: f.presenze.dati.mese, finoA: fino, persone: giorniGls(f.presenze.dati, fino), inGiro: (base?.richieste ?? []).filter((r) => r.codice === "MAL_GIRO" && r.data && /^[A-Z0-9]{16}$/.test(r.cf)).map((r) => ({ cf: r.cf, giorno: r.data! })) })
      .then((e) => { if (vivo) setMal({ stato: e ? "ok" : "negato", esito: e }); })
      .catch(() => { if (vivo) setMal({ stato: "errore", esito: null }); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.presenze, fino, base]);
  const esito = useMemo(() => {
    if (!base) return null;
    const ordine = Object.keys(AREA) as CodiceGls[];
    // «malattia nel file, ma era in giro»: il sito ci aggiunge se per quel giorno il certificato c'è
    const stato = new Map((mal.esito?.giro ?? []).map((x) => [`${x.cf}|${x.giorno}`, x.stato]));
    const mie = base.richieste.map((r) => (r.codice === "MAL_GIRO" && stato.has(`${r.cf}|${r.data}`) ? { ...r, breve: `${r.breve}${fraseCertificato(stato.get(`${r.cf}|${r.data}`)!)}` } : r));
    const richieste = [...mie, ...(mal.esito?.righe ?? [])].sort((a, b) => ordine.indexOf(a.codice) - ordine.indexOf(b.codice) || a.nome.localeCompare(b.nome) || (a.data ?? "").localeCompare(b.data ?? ""));
    return { ...base, richieste };
  }, [base, mal.esito]);
  const riepilogo = useMemo(() => (esito ? riepilogoVerificaGls(esito) : []), [esito]);
  const zAltroMese = !!f.zucchetti && !!mese && f.zucchetti.dati.mese !== mese;
  // quante uscite del log restano fuori perché sono dopo il giorno scelto (così si capisce perché non ci sono errori su oggi)
  const logDopo = useMemo(() => (log && fino ? new Set(log.giri.filter((g) => g.data > fino).map((g) => g.data)).size : 0), [log, fino]);

  const scarica = () => {
    if (!esito) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csvVerificaGls(esito)], { type: "text/csv;charset=utf-8" }));
    a.download = `Verifica_GLS_${esito.mese}_al_${(fino ?? "").slice(8)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  const apri = (c: CodiceGls) => setAperti((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; });

  const rifErrori = useInVista<HTMLDivElement>(errori.length > 0); // gli errori stanno in testa, la zona in fondo
  const inFondo = apertura === "cerco" || !!f.presenze;
  // fin dove si è potuto controllare davvero: i giorni con ore nel file presenze, il log e i certificati possono fermarsi prima
  const lavorati = useMemo(() => (f.presenze && fino ? [...new Set(f.presenze.dati.giorni.filter((g) => g.oreLavorate > 0 && g.data <= fino && g.data < oggiIso()).map((g) => g.data))].sort() : []), [f.presenze, fino]);
  const copLog = useMemo(() => (log?.giri.length && fino ? coperturaLog(lavorati, log.date, fino) : null), [log, lavorati, fino]);
  const nLog = copLog && fino ? notaLog(copLog, fino) : null;
  const letto = esito && fino ? {
    righe: esito.richieste.length, persone: new Set(esito.richieste.map((r) => r.cf)).size, fino, presenzeFinoAl: lavorati[lavorati.length - 1] ?? null, superato: nonAperti.some((x) => x.presenze),
    log: copLog, conTimbrature: esito.conTimbrature, badgebox: badgebox ? badgebox.length : "no" as const, conOrari: esito.conZucchetti && f.zucchetti!.dati.persone.some((p) => Object.keys(p.giorni).length > 0),
    malattia: mal.stato === "ok" && mal.esito ? mal.esito : mal.stato === "negato" || mal.stato === "errore" ? "no" as const : "attesa" as const,
  } : null;
  const risposta = letto && rispostaVerificaGls(letto);
  // resta scritto che la verifica del mese è fatta: solo il mese e dei conteggi, e solo per il controllo intero (non quello
  // fermato a un altro giorno o con le ore). Si aspetta un momento: cambiando file il confronto con i certificati si rifà
  const router = useRouter();
  const traccia = puoCompilare && letto && mese && !finoA && !conOre ? tracciaVerificaGls(mese, letto) : null, chiaveTraccia = traccia && JSON.stringify(traccia);
  useEffect(() => {
    if (!chiaveTraccia) return;
    const t = setTimeout(() => { registraVerificaGls(JSON.parse(chiaveTraccia)).then((r) => { if (r.nuova) router.refresh(); }).catch(() => undefined); }, 1500);
    return () => clearTimeout(t);
  }, [chiaveTraccia, router]);

  return (
    <div className="flex flex-col gap-6">
      {errori.length > 0 && <div ref={rifErrori} tabIndex={-1} className="flex scroll-mt-28 flex-col gap-2 outline-none">{errori.map((e) => <p key={e} role="alert" className="rounded-control bg-red-50 px-3 py-2 text-sm text-red-800 [overflow-wrap:anywhere]">{e}</p>)}</div>}
      {nonAperti.map((x) => <p key={`${x.nome}|${x.chi}`} role="alert" className="rounded-control bg-warn-soft px-3 py-2 text-sm text-warn [overflow-wrap:anywhere]">{x.presenze ? (f.presenze ? "C'è un file presenze più recente di quello che sto usando" : "C'è già un file presenze") : "C'è un altro file GLS tra gli ultimi caricati"}, «{x.nome}» (caricato {x.chi}), ma non sono riuscito ad aprirlo: {x.presenze ? "trascinalo" : "se serve, trascinalo"} nella <a href="#file" className="font-semibold underline">zona dei file</a>.</p>)}
      {apertura === "cerco" && !lavoro && <p className="card p-4 text-sm text-ink-muted" role="status">Cerco gli ultimi file GLS caricati sul sito e li apro…</p>}
      {f.zucchetti && f.zucchetti.dati.persone.every((p) => !Object.keys(p.giorni).length) && (
        <p className="rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Lo Zucchetti di {it(f.zucchetti.dati.mese)} è ancora vuoto: non ha nessun orario scritto, quindi i controlli sull&apos;orario di contratto non si possono fare.{puoCompilare && <> <a href="/presenze/gls/zucchetti" className="font-semibold underline">Compilalo dagli orari del mese prima</a>.</>}</p>
      )}
      {zAltroMese && <p role="alert" className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800">Lo Zucchetti è di {it(f.zucchetti!.dati.mese)}, il file presenze di {it(mese!)}: i controlli sull&apos;orario di contratto non partono finché i mesi non coincidono.</p>}
      {f.log && mese && (!log || !log.giri.length) && <p role="alert" className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800">Nel log giornaliero non trovo righe di {it(mese)}.</p>}
      {timbrature === null && f.timbrature && mese && <p role="alert" className="rounded-control bg-orange-50 px-3 py-2 text-sm text-orange-800">{letteTimbrature ? `Nel file ${NOME_BADGEBOX} non trovo nessuna timbratura di ${it(mese)}: è di un altro mese, e chi timbra non l'ho controllato.` : `Non riesco a leggere le timbrature di ${it(mese)} dal file ${NOME_BADGEBOX}.`}</p>}

      {esito && risposta && (
        <>
          {esito.richieste.some((r) => r.codice === "MAL_GIRO") && (
            <p role="alert" className="rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">Da verificare subito: {(() => { const n = new Set(esito.richieste.filter((r) => r.codice === "MAL_GIRO").map((r) => r.cf)).size; return n === 1 ? "una persona è segnata" : `${n} persone sono segnate`; })()} in malattia nel file presenze, ma quel giorno nel log {new Set(esito.richieste.filter((r) => r.codice === "MAL_GIRO").map((r) => r.cf)).size === 1 ? "era" : "erano"} in giro. Le trovi sotto, in «Malattia e certificati».</p>
          )}

          <section id="risposta" className="card flex scroll-mt-28 flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="min-w-0 text-[19px] font-semibold"><span className="block text-sm font-normal text-ink-muted">Le presenze di {it(esito.mese)} tornano, fino al {gma(fino ?? "").slice(0, 5)}?</span><span className={risposta.tono === "si" ? "text-ok" : ""}>{risposta.frase}.</span><Guida cosa="Se le presenze del mese tornano con gli altri file, e quante righe ci sono da guardare." da="Gli ultimi file GLS caricati, da chiunque, o quelli che trascini tu. Il controllo si fa in questo browser: al sito vanno solo le lettere dei giorni, per il confronto con i certificati, e quante righe e quante persone ci sono da guardare, senza nomi." come="È il totale delle righe dei controlli qui sotto. I controlli che dipendono da un file non caricato non partono." perche="Per capire subito quanto lavoro c'è; l'elenco intero si scarica in CSV." /></h2>
              <button type="button" className="btn-secondary text-sm" onClick={scarica} disabled={!esito.richieste.length}>Scarica l&apos;elenco (CSV)</button>
            </div>
            {risposta.nota && <p className="text-sm font-semibold text-warn">{risposta.nota}</p>}
            <p className="text-sm text-ink-muted [overflow-wrap:anywhere]">File presenze: {f.presenze!.nome}{f.presenze!.chi ? `, caricato ${f.presenze!.chi}` : ", trascinato adesso"}. <a href="#file" className="text-brand underline">Vedi i file o caricane uno nuovo</a></p>
            <div className="flex flex-wrap items-end gap-3 border-t border-line pt-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Controlla fino al
                <input type="date" className="input h-11 w-44" min={`${esito.mese}-01`} max={ultimoDelMese(esito.mese)} value={fino ?? ""} onChange={(e) => e.target.value.startsWith(esito.mese) && setFinoA(e.target.value)} />
              </label>
              <p className="w-full text-sm text-ink-muted sm:w-auto sm:min-w-0 sm:flex-1">
                {compilatoFinoA ? <>Nel file le presenze arrivano al <b className="text-ink">{gma(compilatoFinoA)}</b>: oltre quel giorno non c&apos;è niente da confrontare.</> : "Nel file presenze non ci sono ancora ore lavorate."}
                {finoA && compilatoFinoA && fino !== compilatoFinoA && <> <button type="button" className="underline" onClick={() => setFinoA(null)}>Torna al {gma(compilatoFinoA).slice(0, 5)}</button></>}
                {logDopo > 0 && <> Nel log ci sono uscite di {logDopo === 1 ? "un giorno" : `${logDopo} giorni`} dopo: non le guardo.</>}
              </p>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={conOre} onChange={(e) => setConOre(e.target.checked)} /> confronta anche le ore</label>
            </div>
            <p className="text-sm text-ink-muted">
              {esito.persone.length} persone nel file presenze.
              {esito.conLog && ` Log giornaliero: ${esito.persone.filter((p) => p.giorniLog > 0).length} driver riconosciuti.`}
              {esito.conTimbrature && " Timbrature confrontate giorno per giorno."}
              {esito.conZucchetti && ` Orario di contratto dallo Zucchetti per ${esito.persone.filter((p) => p.inZucchetti).length} dipendenti.`}
              {" "}{conOre ? "Confronto anche quante ore ha fatto." : "Guardo solo se la persona c'era o no, non quante ore ha fatto."}
            </p>
          </section>

          {AREE.map((a) => {
            const voci = riepilogo.filter((r) => r.area === a.id);
            const spenta = (a.id === "TIMBRATURE" && !esito.conTimbrature) || (a.id === "ZUCCHETTI" && !esito.conZucchetti) || (a.id === "LOG" && !copLog), vuoto = a.id === "LOG" && !!copLog && !copLog.finoAl;
            return (
              <section key={a.id} className="flex flex-col gap-2">
                <div>
                  <h2 className="text-[17px] font-semibold">{a.titolo}<Guida {...a.guida} /></h2>
                  <p className="text-sm text-ink-muted">{a.cosa}</p>
                </div>
                {a.id === "TIMBRATURE" && badgebox && <p className="text-sm"><a href="#badgebox" className="text-brand underline">Chi timbra sul mese intero, con la tabella da mandare alla sede ↓</a></p>}
                {a.id === "LOG" && nLog && <p className="text-sm font-semibold">{nLog}</p>}
                {a.id === "MALATTIA" && <p className="text-sm">{mal.esito ? <><b>{mal.esito.certificatiFinoAl ? `Certificati arrivati fino al ${gma(mal.esito.certificatiFinoAl)}.` : "Certificati di malattia: non ne è ancora arrivato nessuno."}</b>{" "}<span className="text-ink-muted">{mal.esito.persone} dipendenti confrontati, {mal.esito.conMalattia} con almeno un giorno di malattia nel file.{mal.esito.nonGiudicabili > 0 && ` ${mal.esito.nonGiudicabili} ${mal.esito.nonGiudicabili === 1 ? "giorno di malattia non si può" : "giorni di malattia non si possono"} ancora giudicare: i certificati di quei giorni non sono arrivati.`}</span></> : null}</p>}
                {a.id === "MALATTIA" && mal.stato !== "ok" && <p className="card p-3 text-sm text-ink-muted">{mal.stato === "negato" ? "Il confronto con i certificati lo vede solo chi fa i controlli delle presenze." : mal.stato === "errore" ? "Non sono riuscito a fare il confronto con i certificati: ricarica la pagina." : "Confronto con i certificati in corso…"}</p>}
                {a.id === "MALATTIA" && mal.stato !== "ok" && !voci.length ? null
                  : spenta ? <p className="card p-3 text-sm text-ink-muted"><a href="#file" className="text-brand underline">Carica il file</a> per fare questo controllo.</p>
                  : !voci.length && vuoto ? null
                  : !voci.length ? <p className="card p-3 text-sm text-green-800">Niente da segnalare.</p>
                  : voci.map((v) => {
                    const righe = esito.richieste.filter((r) => r.codice === v.codice), on = aperti.has(v.codice);
                    return (
                      <div key={v.codice} className="card overflow-x-auto p-3">
                        <button type="button" className="flex w-full flex-wrap items-baseline justify-between gap-2 text-left" onClick={() => apri(v.codice)} aria-expanded={on}>
                          <span className="font-semibold">{TITOLO[v.codice]}</span>
                          <span className="text-sm text-ink-muted">{v.righe} {v.righe === 1 ? "riga" : "righe"} · {v.persone} {v.persone === 1 ? "persona" : "persone"} · <span className="text-brand underline">{on ? "chiudi" : "apri"}</span></span>
                        </button>
                        <p className="text-sm text-ink-muted">{FARE[v.codice]}</p>
                        {on && (
                          <table className="table-base mt-2 text-sm">
                            <thead><tr><th>Persona</th><th>Tipo</th><th>Giorno</th><th>Dettaglio</th></tr></thead>
                            <tbody>{righe.map((r) => <tr key={r.chiave}><td className="whitespace-nowrap font-medium">{r.nome}</td><td>{r.tipo}</td><td className="whitespace-nowrap">{r.data ? giorno(r.data) : "tutto il mese"}</td><td>{r.breve}</td></tr>)}</tbody>
                          </table>
                        )}
                      </div>
                    );
                  })}
              </section>
            );
          })}

          {esito.conTimbrature && (
            <section className="card overflow-x-auto p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[17px] font-semibold">Ore del file e ore timbrate, persona per persona<Guida cosa="Per ogni persona: giorni lavorati, giorni timbrati, giorni senza timbratura, ore nel file presenze e ore timbrate." da="Il file presenze e l'export Badgebox (timbrature) del mese, trascinati in questa pagina." come="Ore timbrate = tempo tra entrata e uscita, pausa compresa. Differenza = ore timbrate meno ore del file: è in rosso se le timbrate sono più di un'ora sotto." perche="Se le ore timbrate sono meno di quelle del file, nel file ci sono ore non coperte da timbrature." /></h2>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={soloPersone} onChange={(e) => setSoloPersone(e.target.checked)} /> solo chi ha giorni senza timbratura</label>
              </div>
              <p className="mb-2 text-sm text-ink-muted">Le ore timbrate sono il tempo tra entrata e uscita, pausa compresa: è normale che siano un po&apos; più delle ore del file. Se sono meno, nel file ci sono ore non coperte dalle timbrature.</p>
              <table className="table-base text-sm">
                <thead><tr><th>Persona</th><th>Tipo</th><th className="text-right">Giorni lavorati</th><th className="text-right">Giorni timbrati</th><th className="text-right">Senza timbratura</th><th className="text-right">Ore nel file</th><th className="text-right">Ore timbrate</th><th className="text-right">Differenza</th></tr></thead>
                <tbody>
                  {esito.persone.filter((p) => p.giorniLavorati > 0 && (!soloPersone || p.giorniSenzaTimbratura > 0)).sort((a, b) => b.giorniSenzaTimbratura - a.giorniSenzaTimbratura || a.nome.localeCompare(b.nome)).map((p) => (
                    <tr key={p.cf}>
                      <td className="whitespace-nowrap font-medium">{p.nome}</td><td>{p.tipo}</td>
                      <td className="text-right tabular-nums">{p.giorniLavorati}</td><td className="text-right tabular-nums">{p.giorniTimbrati}</td>
                      <td className={`text-right tabular-nums ${p.giorniSenzaTimbratura ? "font-semibold text-red-700" : ""}`}>{p.giorniSenzaTimbratura || "—"}</td>
                      <td className="text-right tabular-nums">{n1(p.oreFile)}</td><td className="text-right tabular-nums">{p.giorniTimbrati ? n1(p.oreTimbrate) : "—"}</td>
                      <td className={`text-right tabular-nums ${p.giorniTimbrati && p.oreTimbrate < p.oreFile - 1 ? "text-red-700" : ""}`}>{p.giorniTimbrati ? n1(p.oreTimbrate - p.oreFile) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {esito.conTimbrature && (badgebox ? (
            <ControlloBadgebox esiti={badgebox} mese={esito.mese} nota="Conta tutto il mese dei due file, non solo fino al giorno scelto in alto. Le ore timbrate qui sono quelle scritte dall'app nel foglio Quantità verticali: nella tabella sopra sono il tempo tra entrata e uscita, pausa compresa, quindi i due numeri non sono uguali." />
          ) : <p id="badgebox" className="card scroll-mt-28 p-3 text-sm text-ink-muted">Il controllo di chi timbra sul mese intero non si può fare: {f.presenze?.mese ? "nell'export mancano il foglio «Quantità verticali» o la sua colonna Gruppo." : "nel file presenze non riesco a leggere il foglio Anagrafica o quello del mese."}</p>)}
        </>
      )}
      {!esito && apertura !== "cerco" && !lavoro && <p className="card p-4 text-sm text-ink-muted">Carica almeno il file presenze del mese.</p>}

      {/* i file: in fondo quando la risposta c'è già, in testa quando servono. La zona è sempre la stessa e cambia posto solo
          alla vista (`order`): smontarla farebbe perdere un file che sta arrivando */}
      <section id="file" aria-label="I file della verifica" className={`flex scroll-mt-28 flex-col gap-4 ${inFondo ? "" : "order-first"}`}>
        <Dropzone compatta={inFondo}
          titolo={ZONA} tipi={["gls-verifica", "gls-mese", "badgebox-gls"]} multiple accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={aggiungi} riservato
          testo={<>Quattro file, riconosciuti dal contenuto: <b>presenze</b> (<code className="break-all">GLS_Castel_Maggiore_-_Presenze_…_Delivery.xlsx</code>), <b>Zucchetti</b> (<code className="break-all">GLS_AAAA_MM_Castelmaggiore__Autisti.xlsm</code>) <b>log giornaliero</b> (<code className="break-all">GLS_Log_Giornaliero.xlsx</code>, foglio LOG_GIORNALIERO) e <b>{NOME_BADGEBOX}</b> (l&apos;export con i fogli «Quantità verticali» e «Timbrature verticali»). Basta il file presenze per cominciare: gli altri aggiungono i loro controlli.</>}
        />
        {msg.length > 0 && <ul className="rounded-control bg-green-50 px-3 py-2 text-sm text-green-800 [overflow-wrap:anywhere]">{msg.map((m) => <li key={m}>{m}</li>)}</ul>}
        {msg.length > 0 && esito && <p className="text-sm"><a href="#risposta" className="font-semibold text-brand underline">Torna al risultato ↑</a></p>}
        {apertura === "fatto" && <p className="text-sm text-ink-muted">Ho aperto da solo gli ultimi file caricati. Se ne trascini uno nuovo, prende il posto del suo.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([["presenze", "File presenze", "obbligatorio"], ["zucchetti", "Zucchetti", "orario di contratto"], ["log", "Log giornaliero", "chi è uscito in giro"], ["timbrature", NOME_BADGEBOX, "chi timbra e quanto"]] as const).map(([k, t, d]) => (
            <div key={k} className="card min-w-0 p-3">
              <div className="text-xs text-ink-muted">{t} · {d}</div>
              <div className={`mt-1 text-sm font-semibold ${f[k] ? "text-green-700" : "text-ink-faint"}`}>{f[k] ? "caricato" : "manca"}</div>
              {f[k] && <div className="truncate text-xs text-ink-muted" title={f[k]!.nome}>{f[k]!.nome}</div>}
              {f[k]?.chi && <div className="truncate text-xs text-ink-faint">caricato {f[k]!.chi}</div>}
            </div>
          ))}
        </div>
        <p className="text-sm text-ink-muted"><b className="text-ink">Il log giornaliero va anche in {puoFile ? <a href="/gls/file#carica" className="text-brand underline">Carica i file GLS</a> : "Carica i file GLS"}.</b> Qui resta tra i file GLS del mese e serve a questo controllo; le pagine «Com&apos;è andata GLS» e «Giornata tipo» lo leggono solo da lì.</p>
        {puoCompilare && <p className="text-sm"><a href="/presenze/gls/zucchetti" className="font-semibold text-brand underline">Compila lo Zucchetti del mese nuovo dagli orari del mese prima →</a></p>}
      </section>
    </div>
  );
}
