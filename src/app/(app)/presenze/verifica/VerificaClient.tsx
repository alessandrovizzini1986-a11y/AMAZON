"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { controlloSettimanale, type EsitoSettimanale } from "@/domain/presenze/controlloSettimanale";
import { componiTabellina, puntiVerifica, TESTI, type Messaggio } from "@/domain/presenze/messaggi";
import { addDays, weekday } from "@/domain/presenze/grid";
import { STATIONS, type Station } from "@/domain/presenze/regole";
import { ETICHETTA_STATO, ETICHETTA_TIPO, GRUPPI_TIPO, ORDINE_TIPO, gruppoDi, personeDelMese, richiesteDaAmazon, tettoAccordo, verificaOre, type EsitoVerifica, type Richiesta, type Stato, type TipoRichiesta } from "@/domain/presenze/verifica";
import { caricaDatiMese, giorniMandati } from "@/lib/presenze/carica";
import { fraseMalattia, TIPO_MAL_AMAZON } from "@/domain/presenze/verificaMalattia";
import { fraseMog, richiesteMog, sintesiMog, TIPO_MOG } from "@/domain/presenze/verificaMog";
import { controlloMog, lavoratoriGls } from "@/domain/mog/mog";
import { fraseSalvataggioMog, MOG_NON_SALVATO, mogDaSalvare, type ContoMog } from "@/domain/mog/salvataggio";
import { leggiLavoratori, ultimoGiornoLavorato } from "@/domain/presenze/lavoratori";
import { salvaEsitiMog } from "../../costi/actions";
import { caricaMog, mogPerVerifica } from "../mogAction";
import { Esplodi } from "@/components/Esplodi";
import { scarica } from "@/lib/presenze/excelUtil";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { IMPOSTAZIONI_PRESENZE, percorsoMenu } from "@/components/navModel";
import { CopiaMessaggio } from "../CopiaMessaggio";
import { aggiornaRichieste, richiesteDelMese, sincronizzaRichieste, type RichiestaVista } from "../actions";
import { STATO_PER_OPERATIONS } from "@/domain/presenze/operations";
import { PassoDopo } from "@/components/PassoDopo";
import { etichettaMese } from "@/lib/mesi";
import { buchiVerifica, chiusuraVerifica, passoDopoVerifica, rispostaVerifica, stationIntere, totaleElenco, type EsitoLavoro, type RispostaVerifica } from "./sintesi";
import { raccogliSigle, type SiglaTrovata } from "@/domain/presenze/sigle";
import { SigleDaSpiegare } from "./SigleDaSpiegare";
import { diversi, quante, sommaDi } from "@/domain/righeTotale";

const oggiIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
/** Di base: il mese di ieri, fino all'ultima domenica passata (le settimane si controllano intere); il primo del mese fino alla fine di quello appena finito. */
function periodoDefault() {
  const ieri = addDays(oggiIso(), -1);
  let dom = ieri; while (weekday(dom) !== 6) dom = addDays(dom, -1);
  const mese = ieri.slice(0, 7);
  return { mese, finoA: dom.startsWith(mese) && mese === oggiIso().slice(0, 7) ? dom : ieri };
}
const ultimoDelMese = (mese: string) => { const [y, m] = mese.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
/** Il mese scelto a mano o dall'indirizzo: fino alla fine se è passato, altrimenti fino a dove si controlla di solito. */
function periodoDi(mese: string) {
  const fine = ultimoDelMese(mese), solito = periodoDefault().finoA;
  return { mese, finoA: fine < oggiIso() ? fine : solito.startsWith(mese) ? solito : fine };
}
const mesePrima = (mese: string) => { const [y, m] = mese.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; };
const it = (iso: string) => iso.split("-").reverse().join("/");
const COLORE: Record<Stato, string> = { DA_FARE: "bg-danger-soft text-danger", RICHIESTA: "bg-warn-soft text-warn", OK: "bg-ok-soft text-ok", RISOLTA: "bg-surface-sunken text-ink-muted" };
const TONO_RISPOSTA: Record<RispostaVerifica["tono"], string> = { no: "text-danger", attesa: "text-warn", ok: "text-ok", vuoto: "text-ink" };
const etTipo = (t: string) => ETICHETTA_TIPO[t as TipoRichiesta] ?? t;
type StatoFile = { station: Station; sic: boolean; std: boolean; prima: boolean; csv: number; senzaCsv: string[]; pacchiFinoAl: string | null };

export function VerificaClient({ mese: meseChiesto, utente, giustificativi, sigleNote = [], dispatcher, mezzi, referenti, canRun, ops = null, certificatiFinoAl = null }: {
  /** mese dell'indirizzo (?mese=): lo usa il percorso, che propone la verifica di un mese preciso */
  mese?: string;
  utente: string; giustificativi: string[];
  /** sigle conosciute che non giustificano (imparate dopo l'approvazione del titolare) */
  sigleNote?: string[];
  dispatcher: string[]; mezzi: string[]; referenti: Record<string, string>; canRun: boolean;
  /** un operations: solo le sue station, con le parole di chi il file lo corregge (i filtri veri sono nelle azioni del server) */
  ops?: { stations: string[] } | null;
  /** fino a che giorno di rilascio il sito ha i certificati di malattia (null = nessuno) */
  certificatiFinoAl?: string | null;
}) {
  const etStato = (s: Stato) => (ops ? STATO_PER_OPERATIONS[s] : ETICHETTA_STATO[s]);
  const [sigle, setSigle] = useState<SiglaTrovata[]>([]);
  const [p, setP] = useState(() => (meseChiesto ? periodoDi(meseChiesto) : periodoDefault()));
  const [righe, setRighe] = useState<RichiestaVista[]>([]);
  /** le righe salvate del mese: finché non sono arrivate la pagina non dice né «ce ne sono» né «non ce ne sono» */
  const [lettura, setLettura] = useState<"leggo" | "lette" | "errore">("leggo");
  const [verifica, setVerifica] = useState<EsitoVerifica | null>(null);
  const [file, setFile] = useState<StatoFile[]>([]);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [lavoro, setLavoro] = useState(false);
  const [esito, setEsito] = useState("");
  /** a che punto è la verifica fatta qui: il verde e il passo dopo solo se le righe sono state salvate davvero */
  const [punto, setPunto] = useState<EsitoLavoro>("mai");
  /** il giorno fino a cui è arrivata la verifica fatta qui: la data scelta sopra si può cambiare dopo */
  const [controllatoFino, setControllatoFino] = useState("");
  /** cosa la verifica fatta qui non ha potuto controllare, fino al giorno chiesto allora */
  const [buchi, setBuchi] = useState<string[]>([]);
  const [malattia, setMalattia] = useState("");
  const [mog, setMog] = useState("");
  const [fSt, setFSt] = useState("TUTTE");
  const [fTipo, setFTipo] = useState("TUTTI");
  const [fStato, setFStato] = useState<"APERTE" | Stato | "TUTTE">("APERTE");
  const inputExcel = useRef<HTMLInputElement>(null);

  // le richieste già salvate del mese si vedono subito, anche senza rifare il controllo
  useEffect(() => {
    let vivo = true;
    setLettura("leggo"); setRighe([]);
    richiesteDelMese(p.mese).then((r) => { if (vivo) { setRighe(r); setLettura("lette"); } }).catch(() => { if (vivo) setLettura("errore"); });
    return () => { vivo = false; };
  }, [p.mese]);

  const esegui = async () => {
    setLavoro(true); setAvvisi([]); setEsito(""); setMalattia(""); setMog(""); setVerifica(null); setFile([]); setSigle([]);
    setPunto("in-corso");
    let arrivata: EsitoLavoro = "fermata";
    try {
      const da = `${p.mese}-01`, a = p.finoA;
      const letti = await caricaDatiMese(p.mese, setMsg);
      // i giorni del tracking dei dipendenti vanno al sito, che li incrocia con i certificati di malattia: prima di salvare li aspetto
      const giorniInviati = giorniMandati();
      const lettiPrima = await caricaDatiMese(mesePrima(p.mese), setMsg);
      // un operations lavora solo sui tracking delle sue station (su questo computer potrebbero essercene altri)
      const miei = <T extends { station: string }>(xs: T[]) => (ops ? xs.filter((x) => ops.stations.includes(x.station)) : xs);
      const dati = { ...letti, tracking: miei(letti.tracking) }, prima = { ...lettiPrima, tracking: miei(lettiPrima.tracking) };
      // a un operations: solo gli avvisi delle sue station, e non quello sui pacchi presi dal giro del portale (per lui è la regola)
      const err = ops ? dati.avvisi.filter((a) => (ops.stations.some((s) => a.startsWith(`${s} `)) || !STATIONS.some((s) => a.startsWith(`${s} `))) && !a.includes("uso i pacchi del portale Amazon")) : [...dati.avvisi];
      const stations = STATIONS.filter((s) => dati.tracking.some((t) => t.station === s));
      if (!stations.length) { setAvvisi([`Nell'archivio non c'è nessun tracking di ${p.mese.slice(5)}/${p.mese.slice(0, 4)}: caricali nel passo 1.`]); return; }
      if (!dati.flex.length) err.push(ops ? "Per questo mese non ci sono ancora i pacchi di Amazon: il controllo su chi ha lavorato davvero non si può fare. Li scarica l'ufficio: se mancano da giorni, scrivigli." : "Nessun CSV Amazon nell'archivio: il controllo su chi ha lavorato davvero non si può fare. Caricali nel passo 1.");
      const trovate: Richiesta[] = [], stato: StatoFile[] = [];
      const ignote: { sigla: string; station: string; giorno: string; cella: string }[] = [];
      for (const st of stations) {
        setMsg(`Controllo ${st}…`);
        await new Promise((r) => setTimeout(r, 0));
        const trk = dati.tracking.filter((t) => t.station === st);
        const sic = trk.some((t) => t.tipo === "SIC"), std = trk.some((t) => t.tipo === "STD");
        let e: EsitoSettimanale | null = null;
        if (sic && std && dati.flex.length) {
          try {
            e = controlloSettimanale(trk, dati.flex, { station: st, da, a, giustificativi, sigleNote, dispatcher, addettiMezzi: mezzi, senzaAccordoDomenica: true, idRigoroso: true }, dati.tracking);
            trovate.push(...richiesteDaAmazon(e, p.mese));
            // sigle della riga RIPOSO che il sito non conosce: non decide lui, le chiede (riquadro sotto)
            for (const r of e.dettaglio) for (const sg of r.sigleIgnote ?? []) ignote.push({ sigla: sg, station: st, giorno: r.data, cella: r.riposo });
          }
          catch (x) { err.push(`${st}: ${x instanceof Error ? x.message : "errore nel controllo con Amazon"}`); }
        } else if (!(sic && std)) err.push(`${st}: manca il tracking ${[!sic && "SIC", !std && "STD"].filter(Boolean).join(" e ")}: controllo con Amazon saltato per questa station`);
        stato.push({ station: st, sic, std, prima: prima.tracking.some((t) => t.station === st), csv: e?.giorniCsv.length ?? 0, senzaCsv: e?.giorniSenzaCsv ?? [], pacchiFinoAl: e?.giorniCsv.at(-1) ?? null });
      }
      setMsg("Controllo delle ore (CCNL e Accordo)…");
      await new Promise((r) => setTimeout(r, 0));
      const pers = personeDelMese(dati.tracking, p.mese, prima.tracking);
      const v = verificaOre(pers.persone, pers.coperti, { mese: p.mese, finoA: a, dispatcher });
      trovate.push(...v.richieste);
      err.push(...pers.avvisi);
      // monte ore (MOG) dei somministrati: stesso conto del blocco MOG dell'ufficio, qui come righe da sistemare prima dell'invio
      setMsg("Controllo del monte ore (MOG)…");
      const mogContate: Station[] = [], contiMog: ContoMog[] = [];
      // l'ufficio salva anche il conto del monte ore: per questo legge il file MOG con la tariffa. Un operations no: né tariffa né salvataggio
      const salvaMog = canRun && !ops;
      let fraseDelMog = "", tariffa: number | undefined;
      try {
        const file = salvaMog ? await caricaMog() : { ...(await mogPerVerifica()), tariffa: undefined };
        tariffa = file.tariffa;
        const [anno, mm] = p.mese.split("-").map(Number);
        if (file.versione) for (const t of dati.tracking.filter((x) => x.tipo === "STD")) {
          try {
            const lavoratori = leggiLavoratori(t.sheets, anno, mm).lavoratori;
            contiMog.push({ station: t.station, fino: ultimoGiornoLavorato(lavoratori, a), esiti: controlloMog({ station: t.station, mese: p.mese, lavoratori, contratti: file.contratti, variazioni: file.variazioni, finoA: a, tariffa, suGls: lavoratoriGls(t.sheets) }) });
            mogContate.push(t.station);
          } catch { /* foglio del mese non leggibile: lo dicono già gli altri controlli */ }
        }
        const esiti = contiMog.flatMap((c) => c.esiti);
        trovate.push(...richiesteMog(esiti, { mese: p.mese, finoA: a }));
        fraseDelMog = fraseMog(sintesiMog(esiti, { mese: p.mese, finoA: a, stations: mogContate, versione: file.versione }));
      } catch { fraseDelMog = "Monte ore (MOG): non sono riuscito a leggere il file MOG di Adecco, il conto non è stato fatto. Le righe già salvate restano come sono."; }
      setMog(fraseDelMog);
      const letto = stato.map((f) => ({ ...f, amazon: f.csv > 0 }));
      setVerifica(v); setFile(stato); setControllatoFino(a); setBuchi(buchiVerifica(ops ? ops.stations : STATIONS, letto, a)); setAvvisi(err); setSigle(raccogliSigle(ignote));
      arrivata = canRun ? "non-salvata" : "senza-permesso";
      if (canRun) {
        setMsg("Salvo le richieste…");
        await giorniInviati;
        const s = await sincronizzaRichieste({ mese: p.mese, stations, intere: stationIntere(letto, a), trovate, finoA: a, mog: mogContate });
        arrivata = "salvata";
        setRighe(s.richieste); setLettura("lette"); setMalattia(fraseMalattia(s.malattia, p.mese));
        setEsito(ops ? `Fatto: ${s.nuove} ${s.nuove === 1 ? "errore nuovo" : "errori nuovi"}, ${s.sparite} ${s.sparite === 1 ? "sparito" : "spariti"} perché il file è stato corretto, ${s.riaperte} ${s.riaperte === 1 ? "tornato aperto" : "tornati aperti"}.` : `Fatto: ${s.nuove} richieste nuove, ${s.sparite} sparite da sole (tracking corretto), ${s.riaperte} riaperte.`);
        // il conto del monte ore va al sito come nel settimanale e nel Fine mese. Se non riesce la verifica resta fatta: si dice e basta
        if (salvaMog && contiMog.length) try {
          const m = mogDaSalvare(contiMog, { finoA: a, oggi: oggiIso(), tariffa: tariffa ?? 0 });
          const salvate = m.righe.length ? (await salvaEsitiMog({ mese: p.mese, righe: m.righe, finoA: a, automatico: true })).salvate : 0;
          setMog([fraseDelMog, fraseSalvataggioMog({ righe: m.righe.length, salvate, saltate: m.saltate, finoA: a, oggi: oggiIso() })].filter(Boolean).join(" "));
        } catch { setAvvisi((xs) => [...xs, MOG_NON_SALVATO]); }
      } else setEsito("Controllo fatto. Non hai il permesso di salvare le richieste.");
    } catch (x) {
      const errore = x instanceof Error ? x.message : "Errore nella lettura dei file";
      setAvvisi((prima) => (arrivata === "non-salvata" ? [`Le righe non sono state salvate: ${errore}`, ...prima] : [errore]));
    } finally { setPunto(arrivata); setLavoro(false); setMsg(""); }
  };

  const cambia = async (chiavi: string[], stato: Stato, nota?: string) => {
    const prima = righe;
    setRighe((rs) => rs.map((r) => (chiavi.includes(r.chiave) ? { ...r, stato, ...(nota !== undefined ? { nota } : {}) } : r)));
    try { await aggiornaRichieste(chiavi.map((chiave) => ({ chiave, stato, ...(nota !== undefined ? { nota } : {}) }))); }
    catch { setRighe(prima); setEsito("Non sono riuscito a salvare lo stato: riprova."); }
  };

  const caricaExcel = async (f: File | undefined) => {
    if (!f) return;
    try {
      const stati = await (await import("@/lib/presenze/excelVerifica")).leggiStatiExcel(await f.arrayBuffer());
      const noti = new Map(righe.map((r) => [r.chiave, r]));
      // l'Excel può solo far avanzare una riga (da chiedere → chiesta → ok): un file vecchio non riporta indietro gli stati del sito
      const passo: Record<Stato, number> = { DA_FARE: 0, RICHIESTA: 1, OK: 2, RISOLTA: 2 };
      const cambi = stati.flatMap((s) => {
        const r = noti.get(s.chiave);
        if (!r) return [];
        const avanti = passo[s.stato] > passo[r.stato];
        const nota = s.nota && s.nota !== r.nota ? s.nota : undefined;
        return avanti || nota !== undefined ? [{ chiave: s.chiave, stato: avanti ? s.stato : r.stato, ...(nota !== undefined ? { nota } : {}) }] : [];
      });
      if (cambi.length) await aggiornaRichieste(cambi);
      setRighe(await richiesteDelMese(p.mese));
      setEsito(`Excel letto: ${cambi.length} righe aggiornate su ${stati.length}.`);
    } catch (x) { setEsito(x instanceof Error ? x.message : "Non riesco a leggere l'Excel."); }
    finally { if (inputExcel.current) inputExcel.current.value = ""; }
  };

  const nomeMese = etichettaMese(p.mese).toLowerCase();
  const chiusura = chiusuraVerifica({ risposta: rispostaVerifica(righe, nomeMese, !!ops), righe: righe.length, esito: punto, buchi, nomeMese, ops: !!ops, finoA: controllatoFino, fineMese: ultimoDelMese(p.mese) < oggiIso() ? ultimoDelMese(p.mese) : null }), risposta = chiusura.risposta;
  /** niente di aperto e niente rimasto fuori dal controllo */
  const finita = lettura === "lette" && chiusura.finita;
  const dopo = finita ? passoDopoVerifica(p.mese, oggiIso(), !!ops) : null;
  const conta = (s: Stato) => righe.filter((r) => r.stato === s).length;
  const stationsViste = useMemo(() => [...new Set(righe.map((r) => r.station))].sort(), [righe]);
  const gruppiVisti = useMemo(() => GRUPPI_TIPO.filter((g) => righe.some((r) => gruppoDi(r.tipo) === g.id)), [righe]);
  const visibili = righe.filter((r) => (fSt === "TUTTE" || r.station === fSt) && (fTipo === "TUTTI" || gruppoDi(r.tipo) === fTipo) && (fStato === "TUTTE" || (fStato === "APERTE" ? r.stato === "DA_FARE" || r.stato === "RICHIESTA" : r.stato === fStato)))
    .sort((a, b) => a.station.localeCompare(b.station) || ORDINE_TIPO.indexOf(a.tipo as TipoRichiesta) - ORDINE_TIPO.indexOf(b.tipo as TipoRichiesta) || a.driver.localeCompare(b.driver) || a.rif.localeCompare(b.rif));
  const totale = totaleElenco(visibili, !!ops);
  const messaggi: Messaggio[] = stationsViste.map((st) => {
    const mie = righe.filter((r) => r.station === st && r.stato === "DA_FARE");
    // una tabellina sola per station: un punto per riga, per driver e giorno (formato chiesto dagli OS)
    const punti = puntiVerifica(mie);
    return componiTabellina(st, TESTI.aperturaVerifica(TESTI.salutoNome(referenti[st] ?? null), st, `${p.mese.slice(5)}/${p.mese.slice(0, 4)}`, it(p.finoA).slice(0, 5), punti.length), punti);
  }).filter((m) => m.nAnomalie > 0);

  const excel = async () => scarica((await import("@/lib/presenze/excelVerifica")).excelVerifica({ mese: p.mese, finoA: p.finoA, utente, richieste: righe, verifica, avvisi }), `Verifica_tracking_${p.mese}_al_${p.finoA.slice(8)}.xlsx`);
  const tile = (titolo: string, n: number | null, sotto: string, tono: string, onClick?: () => void, guida?: { cosa: string; da: string; come?: string; perche?: string }) => (
    <button type="button" onClick={onClick} className={`card p-4 text-left ${tono}`}><div className="text-sm font-medium text-ink-muted">{titolo}{guida && <Guida {...guida} />}</div><div className="text-3xl font-bold">{n ?? "—"}</div><div className="text-xs text-ink-muted">{sotto}</div></button>
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-label="La risposta">
        {lettura === "leggo" && punto !== "non-salvata" ? <p className="text-sm text-ink-muted" role="status">Leggo le righe già salvate di {nomeMese}…</p>
          : lettura === "errore" && punto !== "non-salvata" ? <p className="text-sm text-warn" role="status">Non riesco a leggere le righe già salvate di {nomeMese}: ricarica la pagina tra poco.</p>
            : <p className={`text-[19px] font-semibold leading-snug ${TONO_RISPOSTA[risposta.tono]}`} role="status">{risposta.testo}</p>}
        {lettura === "lette" && chiusura.nota && <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">{chiusura.nota}</p>}
        {(() => {
          const subito = righe.filter((r) => r.tipo === TIPO_MAL_AMAZON && r.stato === "DA_FARE"), persone = new Set(subito.map((r) => `${r.station}|${r.driver}`)).size;
          return subito.length ? (
            <p role="alert" className="rounded-control border border-danger bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
              Da verificare subito: {persone === 1 ? "una persona è segnata" : `${persone} persone sono segnate`} in malattia nel tracking, ma quel giorno su Amazon {persone === 1 ? "ha" : "hanno"} consegnato.{" "}
              <button type="button" className="underline" onClick={() => { setFTipo("MALATTIA"); setFStato("APERTE"); document.getElementById("elenco-errori")?.scrollIntoView({ behavior: "smooth" }); }}>Vedi {subito.length === 1 ? "la riga" : `le ${subito.length} righe`}</button>
            </p>
          ) : null;
        })()}
        {righe.length > 0 && (
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {tile(ops ? "Da correggere" : "Da chiedere", conta("DA_FARE"), ops ? "ancora da sistemare" : "non ancora mandate all'OS", conta("DA_FARE") ? "border-danger bg-danger-soft" : "", () => setFStato("DA_FARE"), ops
              ? { cosa: "Quanti errori dei tuoi tracking sono ancora da sistemare.", da: "Gli errori trovati dalla verifica, salvati nel sito per il mese scelto: solo quelli delle tue station.", come: "Si contano le righe nello stato «Da correggere». Toccando il riquadro l'elenco sotto mostra solo quelle.", perche: "È il lavoro ancora da fare: ogni riga va corretta nel file, oppure segnata «Corretto o va bene così» con il perché." }
              : { cosa: "Quante richieste non sono ancora state mandate all'Operation Supervisor.", da: "Le richieste della verifica salvate nel sito per il mese scelto.", come: "Si contano le righe del mese nello stato «Da chiedere». Toccando il riquadro l'elenco sotto mostra solo quelle.", perche: "È il lavoro ancora da fare: finché non è a zero ci sono domande da mandare." })}
            {tile(ops ? "Ci sto lavorando" : "Chieste", conta("RICHIESTA"), ops ? "le hai prese in mano" : "aspetto la risposta", conta("RICHIESTA") ? "border-warn bg-warn-soft" : "", () => setFStato("RICHIESTA"), ops
              ? { cosa: "Quanti errori hai già preso in mano ma non hai ancora finito.", da: "Lo stato che scrivi tu nell'elenco qui sotto (o che ha scritto l'ufficio).", come: "Si contano le righe nello stato «Ci sto lavorando».", perche: "Per ritrovare quello che hai lasciato a metà. L'ufficio lo vede e sa che ci stai pensando tu." }
              : { cosa: "Quante richieste sono già state mandate e aspettano la risposta dell'Operation Supervisor.", da: "Le richieste della verifica salvate nel sito per il mese scelto.", come: "Si contano le righe del mese nello stato «Chiesta, aspetto risposta».", perche: "Per sapere quante risposte mancano e chi sollecitare." })}
            {tile(ops ? "Corrette o a posto" : "OK, chiuse", conta("OK"), "non tornano più", "", () => setFStato("OK"), ops
              ? { cosa: "Quanti errori hai chiuso, perché li hai corretti o perché vanno bene così.", da: "Lo stato scritto nell'elenco qui sotto.", come: "Si contano le righe nello stato «Corretto o va bene così». Alla prossima verifica non tornano, a meno che i dati non siano cambiati.", perche: "Per vedere quanto del lavoro del mese è già fatto." }
              : { cosa: "Quante richieste hanno avuto risposta e sono state chiuse con OK.", da: "Le richieste della verifica salvate nel sito per il mese scelto.", come: "Si contano le righe del mese nello stato «OK, chiusa». Al prossimo controllo non vengono riproposte.", perche: "Per vedere quanto del lavoro del mese è già chiuso." })}
            {tile("Sparite da sole", conta("RISOLTA"), ops ? "il file è stato corretto" : "tracking corretto", "", () => setFStato("RISOLTA"), ops
              ? { cosa: "Quanti errori non ci sono più, perché l'ultima verifica non li ha più trovati.", da: "Gli errori salvati nel sito, confrontati con l'ultima verifica fatta.", come: "Correggi il file, lo ricarichi e rifai la verifica: se l'errore non c'è più, la riga passa da sola a «Sparito da solo».", perche: "È la prova che la correzione è arrivata: non devi segnare niente." }
              : { cosa: "Quante richieste salvate non servono più, perché l'ultimo controllo non le ha più trovate.", da: "Le richieste della verifica salvate nel sito per il mese scelto.", come: "Una richiesta salvata che il nuovo controllo non trova più, in una station appena controllata, passa a «Sparita da sola». Quelle già OK restano OK.", perche: "Di solito vuol dire che la station ha corretto il tracking: non c'è più niente da chiedere." })}
            {tile("6° giorno di domenica", verifica ? verifica.seiDomenica.length : null, verifica ? "già visti, elenco sotto" : "si vedono dopo il controllo", "", undefined, { cosa: "Quante volte nel mese un driver ha lavorato 5 giorni più la domenica.", da: "L'ultima verifica fatta in questa pagina sui file di tracking delle station. Prima di premere «Fai la verifica» c'è un trattino.", perche: "È dentro la regola dei 6 giorni su 7, ma è il limite: lo vedi già qui, senza aspettare fine mese." })}
          </section>
        )}
        {dopo && <PassoDopo quando={dopo.quando} passo={dopo.passo} />}
      </section>

      <section data-tour="ops-verifica" className="card flex flex-col gap-3 p-4 md:p-5" aria-label="Fai la verifica">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Mese
            <input type="month" className="input h-11 w-44" disabled={lavoro} value={p.mese} onChange={(e) => { const mese = e.target.value; if (!mese) return; setP(periodoDi(mese)); setPunto("mai"); setVerifica(null); setFile([]); setEsito(""); setMalattia(""); setMog(""); setAvvisi([]); setSigle([]); }} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Fino al
            <input type="date" className="input h-11 w-44" min={`${p.mese}-01`} max={ultimoDelMese(p.mese)} value={p.finoA} onChange={(e) => e.target.value.startsWith(p.mese) && setP({ ...p, finoA: e.target.value })} />
          </label>
          <span className="text-xs text-ink-muted">Le settimane si controllano intere, da lunedì a domenica.<br />Tetto Accordo: {tettoAccordo(p.finoA)} ore.</span>
          <button type="button" className="btn-primary ml-auto h-11" onClick={esegui} disabled={lavoro}>{lavoro ? "Verifica in corso…" : "Fai la verifica"}</button> {!ops && <Aiuto k="presenze.verifica.esegui" />}
        </div>
        {msg && <p className="text-sm text-ink-muted">{msg}</p>}
        {esito && <p className="rounded-control bg-ok-soft px-3 py-2 text-sm text-ok" role="status">{esito}</p>}
        {malattia && <p className="text-sm text-ink-muted">{malattia} <a className="underline" href="#malattia">Come leggere le righe di malattia</a></p>}
        {mog && <p className="text-sm text-ink-muted">{mog} <a className="underline" href="#mog">Come si conta il monte ore</a></p>}
      </section>

      {avvisi.length > 0 && <ul className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">{avvisi.map((e, i) => <li key={i}>• {e}</li>)}</ul>}

      <Esplodi titolo="Come si fa" riassunto={ops ? "I passi: il file, la verifica, la correzione, lo stato." : "I passi: i file, la verifica, i messaggi alle station, la chiusura."}>
        {ops ? (
          <ol className="grid gap-2 text-sm md:grid-cols-4">
            <li><b>1. File.</b> I tracking dei dipendenti e dei somministrati in <Link className="underline" href="/presenze/archivio">Archivio file</Link>.</li>
            <li><b>2. Verifica.</b> Scegli fino a che giorno e premi il pulsante.</li>
            <li><b>3. Correggi.</b> Sistema il file su Excel, ricaricalo e rifai la verifica.</li>
            <li><b>4. Segna.</b> Nella colonna Stato scrivi a che punto sei, e nella nota il perché.</li>
          </ol>
        ) : (
        <ol className="grid gap-2 text-sm md:grid-cols-4">
          <li><b>1. File.</b> I tracking SIC e STD di tutte le station in <Link className="underline" href="/presenze/archivio">Archivio file</Link>. I pacchi di Amazon li porta il giro del portale.</li>
          <li><b>2. Verifica.</b> Scegli fino a che giorno e premi il pulsante.</li>
          <li><b>3. Chiedi.</b> Copia il messaggio di ogni station e segna le righe come chieste.</li>
          <li><b>4. Chiudi.</b> Quando l&apos;OS risponde metti OK. Al prossimo giro le righe chiuse non tornano.</li>
        </ol>
        )}
      </Esplodi>

      <SigleDaSpiegare trovate={sigle} />

      <ComeLeggereMalattia ops={!!ops} finoAl={certificatiFinoAl} aperte={righe.filter((r) => gruppoDi(r.tipo) === "MALATTIA" && (r.stato === "DA_FARE" || r.stato === "RICHIESTA")).length} filtra={() => { setFTipo("MALATTIA"); setFStato("APERTE"); }} />

      <ComeLeggereMog ops={!!ops} aperte={righe.filter((r) => r.tipo === TIPO_MOG && (r.stato === "DA_FARE" || r.stato === "RICHIESTA")).length} filtra={() => { setFTipo("MOG"); setFStato("APERTE"); }} />

      {file.length > 0 && (
        <section className="card overflow-x-auto p-4 md:p-5">
          <h2 className="mb-2 text-[19px] font-semibold">Cosa ho letto<Guida cosa="Per ogni station, quali file ha trovato la verifica: tracking SIC e STD, tracking del mese prima, giorni con e senza CSV di Amazon." da="I file delle presenze caricati in Archivio file." come="«Manca» in rosso = il file non c'è e quel controllo non si può fare. Senza il tracking del mese prima la settimana a cavallo dei due mesi può non essere controllata." perche="Prima di fidarti del risultato guarda che la verifica abbia letto tutto." /></h2>
          <table className="table-base text-sm">
            <thead><tr><th>Station</th><th>Tracking SIC</th><th>Tracking STD</th><th>Mese prima</th><th>{ops ? "Giorni con i pacchi di Amazon" : "Giorni con CSV Amazon"}</th><th>{ops ? "Giorni senza pacchi" : "Giorni senza CSV"}</th></tr></thead>
            <tbody>{file.map((f) => (
              <tr key={f.station}><td className="font-semibold">{f.station}</td>
                {[f.sic, f.std].map((ok, i) => <td key={i} className={ok ? "text-ok" : "bg-danger-soft font-semibold text-danger"}>{ok ? "c'è" : "manca"}</td>)}
                <td className={f.prima ? "text-ok" : "text-warn"}>{f.prima ? "c'è" : "manca: la prima settimana a cavallo può non essere controllata"}</td>
                <td className="font-mono">{f.csv}</td>
                <td className={f.senzaCsv.length ? "bg-danger-soft text-danger" : "text-ok"}>{f.senzaCsv.length ? f.senzaCsv.map((d) => d.slice(8)).join(", ") : "nessuno"}</td></tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{file.filter((f) => f.sic).length} su {file.length}</td><td>{file.filter((f) => f.std).length} su {file.length}</td><td>{file.filter((f) => f.prima).length} su {file.length}</td><td></td><td></td></tr></tfoot>
          </table>
          {verifica && verifica.nonVerificabili.length > 0 && <p className="mt-2 text-xs text-warn">{verifica.nonVerificabili.length} settimane a cavallo non controllate perché manca il tracking del mese prima: l&apos;elenco è nel foglio Avvisi dell&apos;Excel.</p>}
        </section>
      )}

      {righe.length > 0 && (
        <>
          <section id="elenco-errori" data-tour="ops-errori" className="card flex scroll-mt-28 flex-col gap-3 p-4 md:p-5">
            <div className="flex flex-wrap items-end gap-3">
              <h2 className="mr-auto text-[19px] font-semibold">{ops ? "Errori da correggere" : "Richieste per gli Operation Supervisor"} ({visibili.length}){ops
                ? <Guida cosa="Le cose che non tornano nei tuoi tracking, una per riga, con lo stato di ognuna." da="La verifica: il tracking contro i pacchi di Amazon, i certificati di malattia, il monte ore e le regole sulle ore." come="Correggi il file su Excel, ricaricalo e rifai la verifica: la riga sistemata sparisce da sola. Se invece va bene così, metti lo stato e scrivi il perché nella nota." perche="Ogni riga aperta è un'ora o un giorno che finirebbe sbagliato in busta." />
                : <Guida cosa="Le righe da far verificare agli Operation Supervisor, con lo stato di ognuna." da="il controllo del tracking contro le rotte Amazon e l'Excel con gli stati ricaricato dalle Ops" perche="Ogni riga è una differenza tra ore scritte e rotte fatte: va chiusa prima della busta." />}</h2>
              <button type="button" className="btn-secondary h-10" onClick={excel}>Scarica Excel</button> {!ops && <Aiuto k="presenze.verifica.excel" />}
              {canRun && !ops && <><button type="button" className="btn-secondary h-10" onClick={() => inputExcel.current?.click()}>Carica Excel con gli stati</button> <Aiuto k="presenze.verifica.carica" />
                <input ref={inputExcel} type="file" accept=".xlsx" className="hidden" onChange={(e) => caricaExcel(e.target.files?.[0])} /></>}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div role="group" aria-label="Station" className="flex flex-wrap overflow-hidden rounded-control border border-[#d5dbe3]">
                {["TUTTE", ...stationsViste].map((s, i) => <button key={s} type="button" aria-pressed={fSt === s} onClick={() => setFSt(s)} className={`h-10 px-3 text-sm ${i ? "border-l border-[#d5dbe3]" : ""} ${fSt === s ? "bg-brand font-semibold text-white" : "bg-surface-raised"}`}>{s === "TUTTE" ? "Tutte" : s}</button>)}
              </div>
              <select className="input h-10 w-96 max-w-full" aria-label="Tipo" value={fTipo} onChange={(e) => setFTipo(e.target.value)}><option value="TUTTI">Tutti i tipi</option>{gruppiVisti.map((g) => <option key={g.id} value={g.id}>{g.nome} ({righe.filter((r) => gruppoDi(r.tipo) === g.id && (r.stato === "DA_FARE" || r.stato === "RICHIESTA")).length} aperte)</option>)}</select>
              <select className="input h-10 w-56" aria-label="Stato" value={fStato} onChange={(e) => setFStato(e.target.value as typeof fStato)}><option value="APERTE">{ops ? "Ancora aperti" : "Aperte (da chiedere + chieste)"}</option>{(Object.keys(ETICHETTA_STATO) as Stato[]).map((s) => <option key={s} value={s}>{etStato(s)}</option>)}<option value="TUTTE">{ops ? "Tutti" : "Tutte"}</option></select>
              {canRun && !ops && visibili.some((r) => r.stato === "DA_FARE") && <button type="button" className="btn-secondary h-10" onClick={() => cambia(visibili.filter((r) => r.stato === "DA_FARE").map((r) => r.chiave), "RICHIESTA")}>Segna come chieste le {visibili.filter((r) => r.stato === "DA_FARE").length} in elenco</button>}
            </div>
            <div className="max-h-[70vh] overflow-auto">
              <table className="table-base text-sm">
                <thead className="sticky top-0 bg-surface-raised"><tr><th>Station</th><th>Tipo</th><th>Driver</th><th>Periodo</th><th>{ops ? "Cosa non torna" : "Cosa chiedere"}</th><th data-tour="ops-stato">Stato</th><th>Nota</th></tr></thead>
                <tbody>{visibili.slice(0, 400).map((r) => (
                  <tr key={r.chiave}>
                    <td className="font-semibold">{r.station}<div className="text-xs font-normal text-ink-muted">{r.pop}</div></td>
                    <td>{etTipo(r.tipo)}</td><td className="font-medium">{r.driver}</td><td className="whitespace-nowrap font-mono text-xs">{r.periodo}</td>
                    <td className="min-w-[320px] text-ink-muted">{r.testo}</td>
                    <td>{canRun
                      ? <select aria-label={`Stato di ${r.driver} ${r.periodo}`} className={`h-9 rounded-control border border-[#d5dbe3] px-2 text-xs font-semibold ${COLORE[r.stato]}`} value={r.stato} onChange={(e) => cambia([r.chiave], e.target.value as Stato)}>{(Object.keys(ETICHETTA_STATO) as Stato[]).map((s) => <option key={s} value={s}>{etStato(s)}</option>)}</select>
                      : <span className={`rounded-full px-2 py-1 text-xs font-semibold ${COLORE[r.stato]}`}>{etStato(r.stato)}</span>}</td>
                    <td>{canRun ? <input className="input h-9 w-44 text-xs" defaultValue={r.nota} placeholder={ops ? "cosa hai fatto, o perché va bene" : "risposta dell'OS"} maxLength={500} onBlur={(e) => e.target.value.trim() !== r.nota && cambia([r.chiave], r.stato, e.target.value.trim())} /> : r.nota}
                      {/* chi ha toccato la riga per ultimo: l'ufficio vede se lo stato l'ha messo un operations */}
                      {r.aggiornataDa && (r.stato !== "DA_FARE" || r.nota) && <div className="mt-0.5 text-[11px] text-ink-faint">{r.aggiornataDa}</div>}</td>
                  </tr>
                ))}</tbody>
                {/* conta tutte le righe dei filtri, anche oltre le prime 400 */}
                {visibili.length > 0 && <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{totale.persone}</td><td></td><td>{totale.righe}</td><td>{totale.aperte}</td><td></td></tr></tfoot>}
              </table>
            </div>
            {visibili.length > 400 && <p className="text-xs text-ink-muted">Mostro le prime 400 righe: filtra per station o per tipo, oppure scarica l&apos;Excel.</p>}
            {visibili.length === 0 && <p className="text-sm text-ink-muted">Nessuna riga con questi filtri.</p>}
          </section>

          {!ops && messaggi.length > 0 && (
            <Esplodi aperto titolo={`Messaggi pronti per ${messaggi.length === 1 ? "una station" : `${messaggi.length} station`}`} riassunto={`Solo le righe da chiedere: ${messaggi.map((m) => m.station).join(", ")}.`}>
              <p className="mb-3 text-sm text-ink-muted">Copia il messaggio, incollalo in Teams e poi premi «Segna come chieste» filtrando la station: così al prossimo giro non le rimandi.<Guida cosa="Un messaggio già scritto per ogni station, con le sole richieste ancora da mandare." da={`Le richieste di questa pagina nello stato «Da chiedere». Il nome nel saluto viene da ${percorsoMenu("/presenze/configurazione", IMPOSTAZIONI_PRESENZE)}.`} perche="Copi, incolli in Teams e poi segni le righe come chieste: così non le rimandi due volte." /></p>
              <div className="grid gap-3 lg:grid-cols-2">{messaggi.map((m) => <CopiaMessaggio key={m.station} m={m} />)}</div>
            </Esplodi>
          )}
        </>
      )}

      {verifica && verifica.seiDomenica.length > 0 && (
        <section className="card overflow-x-auto p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">6° giorno di domenica: 5 giorni + la domenica ({verifica.seiDomenica.length})<Guida cosa="I driver che in una settimana hanno lavorato 5 giorni più la domenica, con il giorno di riposo e le ore della settimana." da="I file di tracking SIC e STD delle station, letti dalla verifica appena fatta." perche="Sono in regola, ma al limite: li trovi già qui, così a fine mese non devi ricontrollarli." /></h2>
          <p className="mb-3 text-sm text-ink-muted">Sono dentro la regola (6 giorni su 7), ma è il limite: li trovi già qui, così a fine mese non devi ricontrollarli. Se lavorano anche il giorno dopo il riposo salta fuori da solo tra le richieste «7 o più giorni di fila».</p>
          <table className="table-base text-sm">
            <thead><tr><th>Station</th><th>Pop.</th><th>Driver</th><th>Contratto</th><th>Domenica</th><th>Giorno di riposo</th><th className="text-right">Ore della settimana</th></tr></thead>
            <tbody>{verifica.seiDomenica.filter((s) => fSt === "TUTTE" || s.station === fSt).map((s, i) => <tr key={i}><td className="font-semibold">{s.station}</td><td>{s.pop}</td><td>{s.driver}</td><td>{s.contratto}</td><td className="font-mono">{it(s.domenica)}</td><td>{s.riposo}</td><td className="text-right font-mono">{s.ore.toLocaleString("it-IT")}</td></tr>)}</tbody>
            {(() => { const xs = verifica.seiDomenica.filter((s) => fSt === "TUTTE" || s.station === fSt); return <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{quante(diversi(xs, (s) => `${s.station}|${s.driver}`), "persona", "persone")}</td><td></td><td>{quante(xs.length, "caso", "casi")}</td><td></td><td className="text-right font-mono">{sommaDi(xs, (s) => s.ore).toLocaleString("it-IT", { maximumFractionDigits: 2 })}</td></tr></tfoot>; })()}
          </table>
        </section>
      )}

      {/* sempre in pagina quando non ci sono righe: è anche il bersaglio del giro guidato degli operations */}
      {righe.length === 0 && (
        <p data-tour="ops-errori" className={`card p-5 text-sm ${finita ? "text-ok" : "text-ink-muted"}`}>
          {lavoro ? "La verifica è in corso: quello che trova compare qui."
            : punto === "salvata" || punto === "non-salvata" || punto === "senza-permesso" ? risposta.testo
              : ops ? "Carica i tracking in Archivio file e premi «Fai la verifica»: gli errori compaiono qui." : "Carica i file nell'archivio e premi «Fai la verifica»: le richieste compaiono qui."}
        </p>
      )}
    </div>
  );
}

/**
 * Malattia: tracking contro certificati (titolare 22/12/2026). Come si leggono le tre righe e cosa fare: per chi il file
 * lo corregge e per l'ufficio. La pagina non mostra mai il certificato: solo il giorno e cosa non torna.
 */
function ComeLeggereMalattia({ ops, aperte, filtra, finoAl }: { ops: boolean; aperte: number; filtra: () => void; finoAl: string | null }) {
  // sempre in vista, anche a sezione chiusa: fino a che giorno sono arrivati i certificati
  const arrivati = finoAl ? `Certificati arrivati fino al ${it(finoAl)}.` : "Certificati di malattia: non ne è ancora arrivato nessuno.";
  return (
    <Esplodi id="malattia" titolo="Malattia e certificati: come leggere queste righe" riassunto={<><b className="text-ink">{arrivati}</b> {aperte ? `${aperte} ${aperte === 1 ? "riga aperta" : "righe aperte"} di questo tipo.` : "Qui c'è scritto cosa vuol dire ogni riga e cosa fare."}</>}>
      <div className="flex flex-col gap-3 text-sm">
        <p>Dopo ogni verifica il sito guarda, giorno per giorno, se quello che c&apos;è scritto nel tracking dei dipendenti va d&apos;accordo con i certificati di malattia. Dove non va d&apos;accordo nasce una riga nell&apos;elenco qui sotto, come per gli altri errori. Sono <b>quattro casi</b>; il primo va guardato subito:</p>
        <ul className="grid gap-3 md:grid-cols-2">
          <li className="rounded-control border border-danger bg-danger-soft p-3"><b>Malattia nel tracking, ma ha consegnato su Amazon.</b><br />Nel tracking quel giorno è segnata malattia, ma su Amazon risulta una rotta con i pacchi consegnati. Le due cose non possono essere vere insieme. La riga dice anche se per quel giorno il certificato c&apos;è.<br /><span className="text-ink-muted">Cosa fare, subito: {ops ? "capisci chi ha fatto quella rotta. Se ha lavorato lui, nel tracking vanno messe le ore al posto della malattia; se l'ha fatta un altro con il suo accesso, scrivilo nella nota e avvisa l'ufficio." : "chiedi all'OS chi ha fatto quella rotta. Se ha lavorato lui, il tracking va corretto con le ore; se l'ha fatta un altro con il suo accesso, va chiarito."}</span></li>
          <li className="rounded-control border border-line p-3"><b>Ore di lavoro, ma risulta in malattia.</b><br />Nel tracking quel giorno ci sono ore lavorate, ma c&apos;è un certificato che lo copre.<br /><span className="text-ink-muted">Cosa fare: {ops ? "controlla se ha lavorato davvero. Se no, nel tracking metti la malattia. Se sì, scrivilo nella nota: lo guarda l'ufficio." : "chiedi all'OS se ha lavorato davvero. Se no, il tracking va corretto con la malattia."}</span></li>
          <li className="rounded-control border border-line p-3"><b>Ferie o permesso, ma risulta in malattia.</b><br />Nel tracking c&apos;è un&apos;altra assenza (ferie, ROL, permesso, non retribuita) in un giorno coperto da un certificato.<br /><span className="text-ink-muted">Cosa fare: di regola va messa la malattia. Se resta così, {ops ? "scrivi il perché nella nota." : "fatti dire il perché."}</span></li>
          <li className="rounded-control border border-line p-3"><b>Malattia senza certificato.</b><br />Nel tracking è segnata malattia, ma all&apos;azienda non risulta un certificato per quel giorno.<br /><span className="text-ink-muted">Cosa fare: se era un&apos;altra assenza {ops ? "correggi il tracking" : "il tracking va corretto"}; se era malattia serve il certificato {ops ? "(chiedi alla persona il numero e mandalo all'ufficio)." : "(va chiesto alla persona)."}</span></li>
        </ul>
        <p><b>Come si chiude una riga.</b> {ops ? "Correggi il file su Excel, ricaricalo e rifai la verifica: la riga sparisce da sola. Se invece il tracking è giusto così, metti lo Stato «Corretto o va bene così» e scrivi il perché nella nota." : "Quando il tracking viene corretto e si rifà la verifica, la riga sparisce da sola. Se il tracking è giusto così, metti OK e scrivi il perché nella nota."}</p>
        <p className="text-ink-muted"><b>Da sapere.</b> Il sito non mostra il certificato, solo il giorno e cosa non torna: sono dati sulla salute, se ne parla solo con chi serve. Il confronto vale per i dipendenti (per i somministrati i certificati non li abbiamo). I certificati arrivano una volta a settimana, con un file nuovo: {finoAl ? <>oggi ci sono quelli rilasciati fino al <b>{it(finoAl)}</b></> : "oggi non ce ne sono"}. «Malattia senza certificato» compare solo per i giorni già coperti; per quelli dopo il sito non dice niente finché il file nuovo non arriva. Il giorno in cui una malattia comincia non viene segnalato se ci sono ore di lavoro: si può aver lavorato prima della visita. Sono segnali da controllare, non errori certi.</p>
        {aperte > 0 && <p><button type="button" className="btn-secondary h-10" onClick={filtra}>Mostra solo le {aperte} {aperte === 1 ? "riga" : "righe"} di malattia aperte</button></p>}
      </div>
    </Esplodi>
  );
}

/**
 * Monte ore dei somministrati (MOG) dentro la Verifica (titolare 22/12/2026). Come si conta e cosa fare, con le parole di
 * chi il file lo corregge e dell'ufficio. Le regole sono quelle di Adecco già usate nel blocco MOG (src/domain/mog/mog.ts).
 */
function ComeLeggereMog({ ops, aperte, filtra }: { ops: boolean; aperte: number; filtra: () => void }) {
  return (
    <Esplodi id="mog" titolo="Monte ore dei somministrati (MOG): come leggere queste righe" riassunto={aperte ? `${aperte} ${aperte === 1 ? "riga aperta" : "righe aperte"}. Chi resta sotto il monte ore viene addebitato da Adecco: si sistema prima di mandare il tracking.` : "Nessuna riga aperta. Chi resta sotto il monte ore viene addebitato da Adecco: si sistema prima di mandare il tracking."}>
      <div className="flex flex-col gap-3 text-sm">
        <p>Ogni somministrato ha un monte ore garantito (MOG): se nel mese resta sotto, Adecco ci addebita le ore che mancano anche se non sono state lavorate. A ogni verifica il sito rifà il conto sul tracking dei somministrati e segna chi è sotto, o chi rischia di finirci.</p>
        <ul className="grid gap-3 md:grid-cols-3">
          <li className="rounded-control border border-line p-3"><b>A rischio</b> (mese ancora aperto).<br />Con il ritmo di adesso a fine mese mancherebbero più di 4 ore.<br /><span className="text-ink-muted">Cosa fare: {ops ? "dagli rotte finché il mese è aperto, oppure metti in conto ferie o assenze da scrivere." : "chiedi all'OS di dargli rotte, o di mettere in conto ferie o assenze."}</span></li>
          <li className="rounded-control border border-line p-3"><b>Sotto il monte ore</b> (mese finito).<br />La riga dice quante ore mancano e in quali giorni non c&apos;è scritto niente.<br /><span className="text-ink-muted">Cosa fare: in quei giorni vanno scritte ferie o assenza non giustificata, fino a coprire le ore. Quale delle due lo decide chi gestisce la persona.</span></li>
          <li className="rounded-control border border-line p-3"><b>Contratto attivo, ma non è nel tracking.</b><br />Per Adecco la persona è in forza, nel file non ha nemmeno una riga.<br /><span className="text-ink-muted">Cosa fare: {ops ? "inseriscila con le sue ore o le sue assenze; se è cessata, scrivilo nella nota e avvisa l'ufficio." : "va inserita con le sue ore o assenze, oppure va chiarito se è cessata."}</span></li>
        </ul>
        <p><b>Come si conta.</b> Monte ore del mese = ore al giorno × giorni da lunedì a sabato del contratto nel mese (26 al massimo); le ore al giorno sono la percentuale di MOG × 169 ÷ 100 ÷ 26 (6,5 ore con il 100%, 3,25 con il 50%). Nel conto entrano le ore lavorate, ferie, ROL, ex festività, permessi, e anche il permesso non retribuito e l&apos;assenza non giustificata. Il riposo no. <b>Le ore di «Accordo» no</b>: le paga l&apos;azienda e Adecco non le vede (se una persona ne ha, la riga lo dice). <b>Un giorno di malattia o di infortunio vale le ore di un giorno del suo monte ore</b>, qualunque numero sia scritto nel tracking, per ogni giorno da lunedì a sabato della malattia. Ogni malattia si conta per conto suo: se tra due malattie ci sono giorni lavorati o altre assenze, quei giorni non sono malattia; i giorni lasciati vuoti in mezzo sì.</p>
        <p><b>Come si chiude una riga.</b> {ops ? "Correggi il file su Excel, ricaricalo e rifai la verifica: quando le ore arrivano al monte ore la riga sparisce da sola. Se va bene così (per esempio è già d'accordo con l'ufficio), metti lo Stato «Corretto o va bene così» e scrivi il perché nella nota." : "Quando il tracking viene corretto e si rifà la verifica, la riga sparisce da sola. Se va bene così, metti OK e scrivi il perché nella nota."} Finché il mese è aperto i numeri cambiano a ogni verifica: una riga chiusa torna aperta se le ore sono cambiate.</p>
        <p className="text-ink-muted"><b>Da sapere.</b> Il conto si può fare solo per chi è nel file MOG di Adecco: chi non c&apos;è non ha una riga. {ops ? "Quanto addebiterebbe Adecco lo vede l'ufficio." : "Gli euro in gioco e il messaggio per la station restano nel blocco MOG di Fine mese."}</p>
        {aperte > 0 && <p><button type="button" className="btn-secondary h-10" onClick={filtra}>Mostra solo le {aperte} {aperte === 1 ? "riga" : "righe"} del monte ore aperte</button></p>}
      </div>
    </Esplodi>
  );
}
