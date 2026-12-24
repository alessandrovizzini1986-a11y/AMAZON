"use client";

import { Guida } from "@/components/Guida";
import { avvisa } from "@/lib/avvisi";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { SelettoreMese } from "@/components/SelettoreMese";
import { elencoFile, salvaFile } from "@/lib/presenze/archivioLocale";
import { leggiLavoratori, trackingIncompleto, ultimoGiornoCompilato } from "@/domain/presenze/lavoratori";
import { STATIONS_COSTI, festiviMese, type Festivo } from "@/domain/costi/festivi";
import { oreStation, stimaStd, totaleStime, type OreStation, type StimaStdStation } from "@/domain/costi/std";
import { accordoDomenica, giorniOltre10, letturaFile, rapportiAdit, rapportoMesePrec, sforamentiTetto, type Rapporto } from "@/domain/costi/controlli";
import { parametriAlla, SIC_MOLT_ONERI_RISERVA } from "@/domain/costi/parametri";
import type { AggregatoAdit, TariffeStd } from "@/domain/costi/adit";
import type { ValorePerData } from "@/domain/costi/tariffe";
import { abbinaMesePrima, bustaDelMese, bustaStationMese, lavoratoriSic, MARCA_SIC_MESE, sicLordo, type BustaLavoratore, type BustaStation, type LavoratoreSic, type ParametriSic, type SicLordo } from "@/domain/costi/sic";
import { testoTeams, type RigaTeams } from "@/domain/costi/teams";
import { valoreAlla } from "@/domain/costi/tariffe";
import { leggiFileZtl as leggiZtlFile } from "@/lib/telepass/ztl";
import { caricaZtl } from "../../carburante-telepass/ztl";
import { blocchiDaCalcolo, nomeFoglio, tipoStd } from "@/lib/costi/stimaPersonale";
import { foglioFO, fraseZtl, mesePrima, nonEFileZtl, ztlDelMese, type PermessoZtl } from "@/domain/costi/fo";
import type { DatiCalcolo } from "./dati";
import { datiCalcoloFineMese, ztlSalvatoMese } from "./actions";
import { scarica } from "@/lib/presenze/excelUtil";
import { salvaStima } from "../actions";
import { controlloMog, lavoratoriGls } from "@/domain/mog/mog";
import { Aiuto, Motivo } from "@/components/Aiuto";
import { useAvvisoUscita } from "@/components/Percorso";
import { FILE_RIFIUTATO } from "@/domain/presenze/condivisi";
import { useAlRitorno } from "@/components/useAlRitorno";
import { firmaTracking, sitoNonLetto, statoTracking, type TrackingArchivio } from "@/domain/costi/trackingArchivio";

// codice di lettura dei file (papaparse, tracking, sincronizzazione): si carica quando serve, dopo il primo disegno
const sincronizzaCondivisi = async (...a: Parameters<typeof import("@/lib/presenze/condivisi").sincronizzaCondivisi>) => (await import("@/lib/presenze/condivisi")).sincronizzaCondivisi(...a);
const riconosci = async (...a: Parameters<typeof import("@/lib/presenze/riconosci").riconosci>) => (await import("@/lib/presenze/riconosci")).riconosci(...a);
const caricaDatiMese = async (...a: Parameters<typeof import("@/lib/presenze/carica").caricaDatiMese>) => (await import("@/lib/presenze/carica")).caricaDatiMese(...a);

type Props = {
  mese: string; fineMese: string; canRun: boolean; tariffe: ValorePerData[]; parametri: ValorePerData[]; versioneParametri: string | null;
  festivi: Festivo[]; tariffeStd: TariffeStd | null;
  /** tariffe medie per station dal file mensile dell'agenzia (Query STD-SL): solo confronto, la stima usa l'ADIT */
  tariffeAgenzia?: { versione: string; perStation: { station: string; costo: number | null; tariffa: number | null; contratti: number }[] } | null;
  /** tariffe ADIT spostate in proporzione al costo orario del file dell'agenzia (prezzo dell'ora cambiato oltre l'1%) */
  adeguamento?: { fattore: number; versione: string; costoFile: number; standardAdit: number } | null;
  /** stima SIC del mese prima salvata con la regola vecchia (fatta sui tracking del mese prima): voci per station */
  sicMesePrima?: { mese: string; il: string; perStation: Record<string, Record<string, { importo: number; quantita: number | null }>> } | null; meseTariffe: string | null; aditCtrl: AggregatoAdit; meseCtrl: string | null;
  anagrafica: { mese: string; eta: number } | null; zucchetti: { il: string; da: string } | null; oreLavoroPrec: Record<string, number> | null;
  aditDwh: { station: string; voce: string; quantita: number; costo: number; teste: number }[]; utente: string;
  /** i tracking li carica in Presenze Amazon → Archivio file, il file ZTL in Telepass del mese: chi non può aprire quelle pagine tiene qui le zone */
  puoArchivio: boolean; puoTelepass: boolean;
  /** versione del file MOG in uso (null = nessun file): i contratti si leggono al clic su «Calcola costi» */
  versioneMog: string | null;
};

/** lav = chi è nel tracking del mese (base); prec = le stesse persone nei tracking del mese prima (istituti), con la station del mese */
type Sic = { lav: LavoratoreSic[]; prec: LavoratoreSic[]; busta: BustaLavoratore[]; perStation: (BustaStation & { senzaMesePrima: number })[]; lordo: SicLordo[]; nonTracciati: { nome: string; station: string; cdl: number }[]; par: ParametriSic; stationSenzaPrec: string[];
  /** station senza tracking del mese prima i cui istituti vengono dalla stima SIC del mese prima salvata */
  daStimaSalvata: string[] };

type ControlliStation = {
  station: string; file: string; foglio: string; totaliFile: number; oreLette: number; trasfAMano: number; tetto: { nome: string; settimana: string; ore: number; tetto: number }[];
  accDom: { nome: string; data: string; ore: number }[]; oltre10: number; rapporti: Rapporto[]; mesePrec: ReturnType<typeof rapportoMesePrec>;
};

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const h1 = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const it = (m: string) => m.split("-").reverse().join("/");
const pct = (f: number) => `${f > 1 ? "+" : ""}${((f - 1) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`;

function Semaforo({ ok, warn, children }: { ok: boolean; warn?: boolean; children: React.ReactNode }) {
  const c = ok ? "bg-ok" : warn ? "bg-warn" : "bg-danger";
  return <li className="flex items-start gap-2"><span className={`mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${c}`} aria-hidden /> <span>{children}</span></li>;
}

export function FineMeseClient(p: Props) {
  const router = useRouter();
  const [archivio, setArchivio] = useState<TrackingArchivio[]>([]);
  /** i tracking dei dipendenti del mese prima: da lì la stima SIC prende istituti, assenze e ferie godute */
  const [archivioPrima, setArchivioPrima] = useState<TrackingArchivio[]>([]);
  /** l'archivio del mese si è già letto: prima non si dice «non ce n'è nessuno» */
  const [archivioLetto, setArchivioLetto] = useState(false);
  const [lavoro, setLavoro] = useState(false);
  const [stato, setStato] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  /** file appena trascinati che non sono entrati in archivio, con il motivo */
  const [nonPresi, setNonPresi] = useState<string[]>([]);
  const [ris, setRis] = useState<{ copertura: { station: string; tipo: string; fino: string | null }[]; ore: OreStation[]; stime: StimaStdStation[]; ctrl: ControlliStation[]; sic: Sic | null; testeStd: Record<string, { ft: number; pt: number; mog: number }>; mogPer: Record<string, number> } | null>(null);
  const [salvataSic, setSalvataSic] = useState<string | null>(null);
  const [teams, setTeams] = useState<string | null>(null);
  const [salvata, setSalvata] = useState<string | null>(null);
  // dati pesanti letti dal sito al clic su «Calcola costi» (anagrafica CDL, contratti MOG, foglio F.O.): c'è sempre quando c'è `ris`
  const [dc, setDc] = useState<DatiCalcolo | null>(null);
  useAvvisoUscita(!!ris && (!salvata || (!!ris.sic && !salvataSic)));

  // i tracking caricati da un altro PC arrivano dal sito; dopo un caricamento (forza) si mandano subito
  // dal sito scarica solo i tracking del mese e del mese prima (SIC): sul telefono l'archivio parte vuoto
  const soloTracking = { kind: "TRACKING", mesi: [p.mese, mesePrima(p.mese)] };
  const [sync, setSync] = useState<{ testo: string; errore?: string } | null>(null);
  /** i file del sito non si sono letti tutti: di un tracking che qui non c'è non si dice che manca */
  const [nonLetti, setNonLetti] = useState(false);
  // chi può mettere file sul sito lo dice il sito (chi guarda soltanto li tiene in questo browser)
  const [suSito, setSuSito] = useState(p.canRun);
  const aggiorna = async (forza = false, appena: string[] = []) => {
    setSync({ testo: "Cerco sul sito i tracking caricati da altri…" });
    const e = await sincronizzaCondivisi({ forza, solo: soloTracking, appena, progress: (m) => setSync({ testo: m }) }).catch(sitoNonLetto);
    if (e.puoCaricare !== undefined) setSuSito(e.puoCaricare);
    setSync(e.errore ? { testo: "", errore: e.errore } : e.scaricati ? { testo: `${e.scaricati} file scaricati dal sito` } : null);
    const qui = await trackingQui();
    if (qui) { setArchivio(qui.mese); setArchivioPrima(qui.prima); }
    setNonLetti(!!e.nonLetti || !qui); setArchivioLetto(true);
    return e;
  };
  /** i tracking del mese che sono in questo browser, e quelli dei dipendenti del mese prima; null = l'archivio del browser non si legge */
  const trackingQui = async (): Promise<{ mese: TrackingArchivio[]; prima: TrackingArchivio[] } | null> => {
    const file = await elencoFile().catch(() => null);
    const di = (m: string) => (file ?? []).filter((x) => x.kind === "TRACKING" && x.mesi.includes(m)).map((x) => ({ station: x.station!, tipo: x.tipo!, hash: x.hash }));
    return file && { mese: di(p.mese), prima: di(mesePrima(p.mese)).filter((x) => x.tipo === "SIC") };
  };
  useEffect(() => { setArchivioLetto(false); aggiorna(); }, [p.mese]); // eslint-disable-line react-hooks/exhaustive-deps
  // cambiando mese il risultato e i dati letti al clic (foglio F.O., ZTL) sono del mese di prima: si tolgono, così non compaiono sotto il mese nuovo
  useEffect(() => { setRis(null); setDc(null); setSalvata(null); setSalvataSic(null); setTeams(null); setErroreZtl(null); }, [p.mese]);
  // tornando da un'altra scheda (Presenze Amazon → Archivio file, Telepass del mese) tracking e permessi ZTL si rileggono da soli
  const daTelepass = useRef(false);
  useAlRitorno(() => {
    if (lavoro) return;
    void aggiorna();
    // se non si legge lo dice la riga dello ZTL: i permessi di prima possono non essere più quelli
    if (dc && (daTelepass.current || dc.ztlSalvato === "non-letto")) void ztlSalvatoMese(p.mese).catch(() => "non-letto" as const).then((z) => setDc((d) => d && { ...d, ztlSalvato: z }));
  });

  const aggiungi = async (files: File[]) => {
    setLavoro(true); setErrore(null); setAvvisi([]); setNonPresi([]);
    const no: string[] = [], letti: { hash: string; nome: string; msg: string }[] = [];
    for (const f of files) {
      try { const r = await riconosci(f); if (r.kind !== "TRACKING") throw new Error("non è un tracking"); await salvaFile(r); letti.push({ hash: r.hash, nome: r.nome, msg: `${f.name}: ${r.station} ${r.tipo}, mesi ${r.mesi.join(", ")}` }); }
      catch (e) { no.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    // come nell'Archivio delle Presenze: un file sostituito, se lo si ritrascina, torna in vigore; uno tolto a mano no, e va detto
    const e = await aggiorna(true, letti.map((x) => x.hash));
    const rifiutato = (x: { nome: string }) => !!e.rifiutati?.includes(x.nome);
    setAvvisi(letti.filter((x) => !rifiutato(x)).map((x) => x.msg));
    setNonPresi([...no, ...letti.filter(rifiutato).map((x) => `${x.nome}: ${FILE_RIFIUTATO}`)]);
    setLavoro(false);
  };

  const stdPresenti = new Set(archivio.filter((a) => a.tipo === "STD").map((a) => a.station));
  const tracking = statoTracking(archivio, STATIONS_COSTI, nonLetti), indirizzoArchivio = `/presenze/archivio?mese=${p.mese}`;
  // i tracking con cui è fatto il calcolo a schermo: se poi in archivio ce ne sono altri, va rifatto
  const [calcolatoCon, setCalcolatoCon] = useState("");
  const daRicalcolare = !!ris && !lavoro && firmaTracking([...archivio, ...archivioPrima]) !== calcolatoCon;

  // le voci "SIC mm/aaaa" della copertura sono i tracking del mese prima (istituti): si giudicano sul loro mese
  const meseCopertura = (c: { tipo: string }) => (c.tipo.startsWith("SIC ") ? mesePrima(p.mese) : p.mese);
  const calcola = async () => {
    if (!p.tariffeStd) return;
    setLavoro(true); setErrore(null); setRis(null); setSalvata(null); setSalvataSic(null); setTeams(null);
    try {
      const [anno, mm] = p.mese.split("-").map(Number);
      setStato("Leggo dal sito anagrafica CDL, file MOG e dati del foglio F.O.…");
      const dc = await datiCalcoloFineMese({ mese: p.mese, anagrafica: p.anagrafica?.mese ?? null, mog: p.versioneMog })
        .catch(() => { throw new Error("Non riesco a leggere dal sito l'anagrafica CDL e il file MOG: controlla la connessione e premi di nuovo Calcola costi."); });
      const dati = await caricaDatiMese(p.mese, setStato, soloTracking);
      setAvvisi(dati.avvisi);
      const par = parametriAlla(p.parametri.map((x) => ({ chiave: x.voce, validaDal: x.validaDal, valore: x.valore })), p.fineMese);
      const ore: OreStation[] = [], stime: StimaStdStation[] = [], ctrl: ControlliStation[] = [];
      const mogPer: Record<string, number> = {};
      // CTRB Decr. Dignità alla tariffa dell'ADIT (€ / ore fatturate); il parametro solo se l'ADIT non ha ore
      const parStd = { CTRB_H: p.tariffeStd.CTRB_H ?? par.STD_CTRB_H ?? 0.1, ALTRO_PCT: par.STD_ALTRO_PCT ?? 0.002, GG_MESE: par.STD_GG_MESE ?? 26, MOG: par.STD_MOG ?? 0 };
      const testeStd: Record<string, { ft: number; pt: number; mog: number }> = {};
      // fin dove è compilato ogni tracking: se manca la fine del mese la stima conta solo i giorni scritti
      const copertura: { station: string; tipo: string; fino: string | null }[] = []; // tipo "SIC mm/aaaa" = tracking del mese prima
      for (const t of dati.tracking.filter((x) => x.tipo === "STD").sort((a, b) => a.station.localeCompare(b.station))) {
        setStato(`Calcolo ${t.station} STD…`);
        const { lavoratori } = leggiLavoratori(t.sheets, anno, mm);
        copertura.push({ station: t.station, tipo: "STD", fino: ultimoGiornoCompilato(lavoratori) });
        const o = oreStation(t.station, lavoratori, p.festivi, p.tariffe);
        const ts = { ft: 0, pt: 0, mog: 0 };
        for (const l of lavoratori) if (Object.values(l.giorni).some((g) => Object.values(g).some((v) => v))) ts[tipoStd(l.contratto)]++;
        testeStd[t.station] = ts;
        const nf = festiviMese(anno, mm, t.station, p.festivi).length;
        ore.push(o);
        // integrazione MOG dal controllo MOG (sotto MOG + zero ore × tariffa Standard), se c'è il file MOG
        const mogEs = p.versioneMog ? controlloMog({ station: t.station, mese: p.mese, lavoratori, contratti: dc.mog.contratti, variazioni: dc.mog.variazioni, tariffa: p.tariffeStd.STANDARD, suGls: lavoratoriGls(t.sheets) }) : null;
        if (mogEs) mogPer[t.station] = mogEs.filter((e) => e.stato === "SOTTO MOG" || e.stato === "ZERO ORE").reduce((a, e) => a + e.costo, 0);
        // integrazione MOG nel costo STD = quella fatturata da Adecco nell'ADIT del mese tariffe (il controllo MOG resta un controllo)
        const mogAdit = p.aditDwh.filter((r) => r.station === t.station && r.voce === "INTEGR_MOG").reduce((a, r) => a + r.costo, 0);
        stime.push(stimaStd(o, p.tariffeStd, parStd, nf, 7, mogAdit));
        const l = letturaFile(t.sheets, anno, mm);
        const oreL = o.standard + o.straord + o.suppl + o.accordo;
        ctrl.push({
          station: t.station, file: t.fileName, foglio: l.foglio, totaliFile: l.totali, oreLette: Math.round(oreL * 100) / 100, trasfAMano: l.trasfAMano,
          tetto: sforamentiTetto(lavoratori, p.parametri), accDom: accordoDomenica(lavoratori), oltre10: giorniOltre10(lavoratori),
          rapporti: rapportiAdit(o, p.aditCtrl[t.station]), mesePrec: rapportoMesePrec(oreL, p.oreLavoroPrec?.[t.station] ?? null),
        });
      }
      if (!ore.length) throw new Error(tracking.incerto ? "non sono riuscito a leggere dal sito i tracking STD del mese: ricarica la pagina e riprova" : `nessun tracking STD del mese nell'archivio: ${p.puoArchivio ? "si caricano in Presenze Amazon → Archivio file" : "aggiungili con la zona qui sopra"}`);
      let sic: Sic | null = null;
      const trkSic = dati.tracking.filter((x) => x.tipo === "SIC").sort((a, b) => a.station.localeCompare(b.station));
      if (trkSic.length && dc.righeCdl.length) {
        const idx = new Map(dc.righeCdl.map((r) => [r.cf, r]));
        const parS: ParametriSic = { MOLT_ONERI: par.SIC_MOLT_ONERI ?? SIC_MOLT_ONERI_RISERVA, STR_FT: par.SIC_STR_FT ?? 17.9, STR_PT: par.SIC_STR_PT ?? 16.1, SUPP: par.SIC_SUPP ?? 14.1, DOMFEST: par.SIC_DOMFEST ?? 4.6, MALATTIA_H: par.SIC_MALATTIA_H ?? -9.5, CARENZA_PCT: par.SIC_CARENZA_PCT ?? 0.025 };
        const lav: LavoratoreSic[] = [];
        for (const t of trkSic) {
          setStato(`Calcolo ${t.station} SIC…`);
          const { lavoratori } = leggiLavoratori(t.sheets, anno, mm);
          copertura.push({ station: t.station, tipo: "SIC", fino: ultimoGiornoCompilato(lavoratori) });
          lav.push(...lavoratoriSic(t.station, lavoratori, idx, p.festivi, p.tariffe, festiviMese(anno, mm, t.station, p.festivi).map((f) => f.data)));
        }
        // costo SIC del mese = busta del 27 del mese: base CDL di chi è nel tracking del mese + istituti, assenze e ferie
        // godute dei tracking del mese prima (si pagano un mese dopo)
        const mp = mesePrima(p.mese), [annoP, mmP] = mp.split("-").map(Number);
        setStato(`Tracking SIC di ${it(mp)} per gli istituti…`);
        const datiPrec = await caricaDatiMese(mp, setStato, soloTracking);
        const trkPrec = datiPrec.tracking.filter((x) => x.tipo === "SIC");
        const lavPrec: LavoratoreSic[] = [];
        for (const t of trkPrec) {
          const { lavoratori } = leggiLavoratori(t.sheets, annoP, mmP);
          copertura.push({ station: t.station, tipo: `SIC ${it(mp)}`, fino: ultimoGiornoCompilato(lavoratori) });
          lavPrec.push(...lavoratoriSic(t.station, lavoratori, idx, p.festivi, p.tariffe, festiviMese(annoP, mmP, t.station, p.festivi).map((f) => f.data)));
        }
        const abbinati = abbinaMesePrima(lav, lavPrec);
        const st = [...new Set(lav.map((x) => x.station))];
        const tracciati = new Set(lav.filter((x) => x.anag).map((x) => x.anag!.cf));
        sic = {
          lav, prec: lav.flatMap((x) => { const y = abbinati.get(x); return y ? [{ ...y, station: x.station }] : []; }),
          busta: lav.map((x) => bustaDelMese(x, abbinati.get(x) ?? null, parS)), par: parS,
          perStation: st.map((s) => bustaStationMese(s, lav.filter((x) => x.station === s), abbinati, parS)),
          stationSenzaPrec: [], daStimaSalvata: [],
          lordo: st.map((s) => sicLordo(s, lav.filter((x) => x.station === s), p.tariffeStd!, { dispatcherTrasferta: true })),
          nonTracciati: dc.righeCdl.filter((r) => !tracciati.has(r.cf)).map((r) => ({ nome: `${r.cognome} ${r.nome}`, station: r.station, cdl: r.cdl })),
        };
        // station senza il tracking del mese prima: istituti, assenze e ferie godute dalla stima SIC del mese prima salvata
        // (regola vecchia = calcolata proprio su quei tracking), se c'è; altrimenti resta solo la base e lo si dice
        for (const s of st.filter((x) => !trkPrec.some((t) => t.station === x))) {
          const v = p.sicMesePrima?.perStation[s];
          const b = sic.perStation.find((x) => x.station === s)!;
          if (!v?.ISTITUTI) { sic.stationSenzaPrec.push(s); continue; }
          const i = (k: string) => v[k]?.importo ?? 0;
          Object.assign(b, { trasferte: i("TRASFERTA"), istituti: i("ISTITUTI"), straordinari: i("STRAORDINARI"), festivita: i("FESTIVITA"), assenze: i("ASSENZE"), malattia: i("MALATTIA"), altreAssenze: i("ALTRE_ASSENZE"), ferieGodute: i("FERIE_GODUTE"), senzaMesePrima: 0 });
          b.totaleEsatto = b.base + b.istituti + b.assenze + b.ferieGodute; b.totale = Math.round(b.totaleEsatto * 100) / 100;
          sic.daStimaSalvata.push(s);
        }
      }
      const usati = (await trackingQui()) ?? { mese: archivio, prima: archivioPrima };
      setArchivio(usati.mese); setArchivioPrima(usati.prima); setCalcolatoCon(firmaTracking([...usati.mese, ...usati.prima]));
      setDc(dc);
      setRis({ copertura, ore, stime, ctrl, sic, testeStd, mogPer });
    } catch (e) { setErrore(e instanceof Error ? e.message : String(e)); } finally { setStato(""); setLavoro(false); }
  };

  const salva = async () => {
    if (!ris) return;
    setLavoro(true);
    try {
      const righe = ris.stime.flatMap((s) => {
        const o = ris.ore.find((x) => x.station === s.station)!;
        return [
          ...s.righe.map((r) => ({ station: s.station, voce: r.voce, quantita: r.quantita, tariffa: r.tariffa, importo: r.importo })),
          { station: s.station, voce: "ORE_LAVORO", quantita: Math.round((o.standard + o.straord + o.suppl + o.accordo) * 100) / 100, tariffa: null, importo: 0 },
          { station: s.station, voce: "ACCORDO_ORE", quantita: o.accordo, tariffa: null, importo: 0 },
          { station: s.station, voce: "TESTE", quantita: o.teste, tariffa: null, importo: 0 },
          { station: s.station, voce: "TOTALE", quantita: null, tariffa: null, importo: s.totale },
        ];
      });
      const r = await salvaStima({ mese: p.mese, popolazione: "STD", righe, versioneAnagrafica: null, versioneParametri: `parametri ${p.versioneParametri ?? "—"} · tariffe ADIT ${p.meseTariffe}${p.adeguamento ? ` adeguate ${pct(p.adeguamento.fattore)} al file agenzia del ${it(p.adeguamento.versione)}` : ""}` });
      void r; setSalvata(`Stima STD ${it(p.mese)} salvata (${eur(totaleStime(ris.stime))} €).`); avvisa(`Stima STD di ${it(p.mese)} salvata`); router.refresh();
    } catch (e) { setErrore(e instanceof Error ? e.message : String(e)); } finally { setLavoro(false); }
  };

  /** Ore per il ricalcolo dei coefficienti dal payroll del mese dopo (gruppo FT = FT + dispatcher). */
  // ore degli istituti pagati nella busta del mese (tracking del mese prima): servono a ricalcolare i coefficienti dal payroll
  const oreSicStation = (st: string): [string, number][] => {
    const salvata = ris!.sic!.daStimaSalvata.includes(st) ? p.sicMesePrima?.perStation[st] : null;
    if (salvata) return (["ORE_STR_FT", "ORE_STR_PT", "ORE_SUPP", "ORE_DOMFEST", "ORE_MALATTIA"] as const).map((k) => [k, salvata[k]?.quantita ?? 0]);
    const l = ris!.sic!.prec.filter((x) => x.station === st);
    const S = (f: (x: LavoratoreSic) => number, ll = l) => Math.round(ll.reduce((a, x) => a + f(x), 0) * 100) / 100;
    const ft = l.filter((x) => x.bucket === "CTI FT" || x.bucket === "DISPATCHER"), pt = l.filter((x) => !ft.includes(x));
    return [["ORE_STR_FT", S((x) => x.straord, ft)], ["ORE_STR_PT", S((x) => x.straord, pt)], ["ORE_SUPP", S((x) => x.suppl)], ["ORE_DOMFEST", S((x) => x.oreDomFest)], ["ORE_MALATTIA", S((x) => x.malattia + x.infortunio)]];
  };

  const salvaSic = async () => {
    if (!ris?.sic) return;
    setLavoro(true);
    try {
      const righe = ris.sic.perStation.flatMap((b) => {
        const l = ris.sic!.lordo.find((x) => x.station === b.station)!;
        return [["BASE", b.base], ["TRASFERTA", b.trasferte], ["ISTITUTI", b.istituti], ["STRAORDINARI", b.straordinari], ["FESTIVITA", b.festivita], ["ASSENZE", b.assenze], ["MALATTIA", b.malattia], ["ALTRE_ASSENZE", b.altreAssenze], ["FERIE_GODUTE", b.ferieGodute], ["LORDO_V2", l.lordo], ["SAVING_RATEI", l.savingRatei], ["FEST_NON_GODUTE", l.festNonGodute]]
          .map(([voce, importo]) => ({ station: b.station, voce: voce as string, quantita: null as number | null, tariffa: null as number | null, importo: importo as number }))
          .concat([{ station: b.station, voce: "TESTE", quantita: b.teste, tariffa: null, importo: 0 }, { station: b.station, voce: "CDL_STIMATI", quantita: b.cdlStimati, tariffa: null, importo: 0 }, { station: b.station, voce: "TOTALE", quantita: null, tariffa: null, importo: b.totale }])
          .concat(oreSicStation(b.station).map(([voce, q]) => ({ station: b.station, voce, quantita: q, tariffa: null, importo: 0 })));
      });
      await salvaStima({ mese: p.mese, popolazione: "SIC", righe, versioneAnagrafica: p.anagrafica?.mese ?? null, versioneParametri: `parametri ${p.versioneParametri ?? "—"} · tariffe ADIT ${p.meseTariffe}${p.adeguamento ? ` adeguate ${pct(p.adeguamento.fattore)} al file agenzia del ${it(p.adeguamento.versione)}` : ""} · ${MARCA_SIC_MESE}` });
      setSalvataSic(`Stima SIC ${it(p.mese)} (busta del 27/${it(p.mese)}: base del mese + istituti di ${it(mesePrima(p.mese))}) salvata: ${eur(ris.sic.perStation.reduce((a, b) => a + b.totaleEsatto, 0))} €.`); router.refresh();
    } catch (e) { setErrore(e instanceof Error ? e.message : String(e)); } finally { setLavoro(false); }
  };

  const avvisiStation = (st: string) => {
    const c = ris!.ctrl.find((x) => x.station === st);
    const out: { peso: number; testo: string }[] = [];
    if (c) {
      if (Math.abs(c.totaliFile - c.oreLette) >= 0.5) out.push({ peso: 9, testo: `ore STD lette ${h1(c.oreLette)} ≠ Totali ${h1(c.totaliFile)}` });
      for (const r of c.rapporti.filter((x) => x.rosso)) out.push({ peso: 5 + Math.abs((r.rapporto ?? 1) - 1), testo: `${r.voce} stima/ADIT ${r.rapporto!.toLocaleString("it-IT", { maximumFractionDigits: 2 })}` });
      if (c.mesePrec.rosso) out.push({ peso: 4, testo: `ore/mese prec. ${c.mesePrec.rapporto!.toLocaleString("it-IT", { maximumFractionDigits: 2 })}` });
      if (c.trasfAMano) out.push({ peso: 3, testo: `${c.trasfAMano} trasferte scritte a mano` });
      if (c.tetto.length) out.push({ peso: 2, testo: `${c.tetto.length} settimane oltre il tetto CCNL` });
      if (c.accDom.length) out.push({ peso: 2, testo: `${c.accDom.length} Accordo di domenica` });
    }
    for (const c of ris!.copertura.filter((x) => x.station === st && trackingIncompleto(x.fino, meseCopertura(x)))) out.push({ peso: 10, testo: `tracking ${c.tipo} compilato solo fino al ${c.fino ? it(c.fino) : "—"}` });
    const b = ris!.sic?.perStation.find((x) => x.station === st);
    if (b?.cdlStimati) out.push({ peso: 6, testo: `${b.cdlStimati} SIC senza CDL (media bucket)` });
    const disp = ris!.sic?.lordo.find((x) => x.station === st)?.trasfDispatcherGg;
    if (disp) out.push({ peso: 1, testo: `${disp} gg trasferta dispatcher in tracking (in busta 0)` });
    return out;
  };

  const righeTeams = (): RigaTeams[] => [...new Set([...ris!.stime.map((s) => s.station), ...(ris!.sic?.perStation.map((b) => b.station) ?? [])])].sort().map((st) => {
    const s = ris!.stime.find((x) => x.station === st), o = ris!.ore.find((x) => x.station === st), b = ris!.sic?.perStation.find((x) => x.station === st);
    return { station: st, std: s?.totale ?? null, stdTeste: o?.teste ?? null, sic: b?.totale ?? null, sicTeste: b?.teste ?? null, avvisi: avvisiStation(st) };
  });

  const testo = async () => {
    const t = testoTeams(p.mese, righeTeams(), [`STD = competenza del mese (tariffe ADIT ${p.meseTariffe ? it(p.meseTariffe) : "—"}); SIC = busta del 27 del mese: base del mese + istituti del mese prima (anagrafica CDL ${p.anagrafica ? it(p.anagrafica.mese) : "—"}).`]);
    setTeams(t);
    try { await navigator.clipboard.writeText(t); } catch { /* copia a mano dal riquadro */ }
  };

  const excel = async () => {
    if (!ris || !p.tariffeStd) return;
    const [anno, mm] = p.mese.split("-").map(Number);
    const primo = `${p.mese}-01`;
    const par = parametriAlla(p.parametri.map((x) => ({ chiave: x.voce, validaDal: x.validaDal, valore: x.valore })), p.fineMese);
    const tr = valoreAlla(p.tariffe, "TRASFERTA", primo) ?? 0, ex = valoreAlla(p.tariffe, "TRASFERTA_DOM_EXTRA", primo) ?? 0;
    const stations = [...new Set([...ris.stime.map((s) => s.station), ...(ris.sic?.perStation.map((b) => b.station) ?? [])])].sort();
    const rett: [string, string, string][] = [];
    for (const x of ris.sic?.lav.filter((y) => !y.inAnagrafica) ?? []) rett.push([`${x.station} ${x.nome}`, `CDL assente in anagrafica ${p.anagrafica?.mese ?? ""}`, `CDL = media bucket ${x.bucket} della station (${eur(x.cdl)} €)`]);
    for (const x of ris.sic?.lav.filter((y) => y.cfCorretto) ?? []) rett.push([`${x.station} ${x.nome}`, "codice fiscale con 0/O finale", "abbinato all'anagrafica con la correzione O↔0"]);
    for (const x of ris.sic?.nonTracciati ?? []) rett.push([`${x.station} ${x.nome}`, `in anagrafica CDL (${eur(x.cdl)} €)`, "non presente nel tracking SIC del mese: escluso"]);
    for (const st of stations) for (const a of avvisiStation(st)) rett.push([st, "controllo", a.testo]);
    const { excelStima } = await import("@/lib/costi/excelStima");
    const wb = excelStima({
      mese: p.mese, stations, oreStd: ris.ore, stimeStd: ris.stime, tariffeStd: p.tariffeStd, meseTariffe: p.meseTariffe ?? "", aditDwh: p.aditDwh,
      parStd: { TRASF: tr, TRASFDOM: tr + ex, CTRB: p.tariffeStd?.CTRB_H ?? par.STD_CTRB_H ?? 0.1, ALTRO: par.STD_ALTRO_PCT ?? 0.002, GGMESE: par.STD_GG_MESE ?? 26, MOG: par.STD_MOG ?? 0 },
      // integrazione MOG per station uguale a quella a schermo (fatturata nell'ADIT), non il parametro diviso per 7
      mogPerStation: Object.fromEntries(ris.stime.map((s) => [s.station, s.righe.find((r) => r.voce === "INTEGR_MOG")?.importo ?? 0])),
      sic: ris.sic ? { lav: ris.sic.lav, busta: ris.sic.busta } : null, sicLordo: ris.sic?.lordo ?? [], parSic: ris.sic?.par ?? null, dispTrasferta: true,
      festivi: p.festivi, nFestivi: Object.fromEntries(stations.map((s) => [s, festiviMese(anno, mm, s, p.festivi).length])), rettifiche: rett.length ? rett : [["—", "nessuna rettifica", ""]], versioneAnagrafica: p.anagrafica?.mese ?? null,
    });
    await scarica(wb, `Stima_AMZ_${p.mese.slice(5)}_${p.mese.slice(2, 4)}.xlsx`);
  };

  // file ZTL: quello appena trascinato qui, altrimenti quello salvato sul sito (letto con «Calcola costi», solo i permessi del mese)
  const [ztlCaricato, setZtl] = useState<{ nome: string; permessi: PermessoZtl[] } | null>(null);
  const ztlSito = dc?.ztlSalvato ?? null, ztlNonLetto = !ztlCaricato && ztlSito === "non-letto";
  const ztl = ztlCaricato ?? (ztlSito === "non-letto" ? null : ztlSito);
  const [erroreZtl, setErroreZtl] = useState<string | null>(null);
  const leggiFileZtl = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setErroreZtl(null);
    const permessi = await leggiZtlFile(f).catch(() => null);
    // un file sbagliato non prende il posto di quello buono: i permessi di prima restano in uso
    if (!permessi?.length) { setErroreZtl(`${permessi ? nonEFileZtl(f.name) : `${f.name}: non riesco ad aprirlo.`}${ztl ? ` Continuo a usare ${ztl.nome}.` : ""}`); return; }
    setZtl({ nome: f.name, permessi });
    // resta salvato: serve anche al foglio ztlrimini del Telepass e non va ricaricato ogni volta
    if (p.canRun) await caricaZtl({ nomeFile: f.name, permessi }).catch(() => setErroreZtl(`${f.name}: l'ho letto e lo uso per questo foglio, ma non sono riuscito a salvarlo sul sito. Trascinalo di nuovo.`));
  };

  /** Foglio "AMZ <Mmm> <AAAA>" del file Costi F.O., compilato dai dati del sito. */
  const excelFoglioFO = async () => {
    if (!ris || !dc) return;
    const ps = ris.sic?.perStation ?? [];
    const per = (f: (b: BustaStation) => number) => (ps.length ? Object.fromEntries(ps.map((b) => [b.station, f(b)])) : null);
    const z = ztl ? ztlDelMese(ztl.permessi, p.mese) : null;
    const b = dc.fo.bustaSic;
    const { excelFO } = await import("@/lib/costi/excelFO");
    const wb = excelFO({
      mese: p.mese, carburante: dc.fo.q8?.perStation ?? null, noleggi: dc.fo.noleggi, telepass: dc.fo.telepass?.perStation ?? null,
      ztl: z && z.permessi ? z : null, ztlNonLetto, accStraord: per((x) => x.istituti - x.trasferte), accFerie: per((x) => -x.ferieGodute),
      bustaSic: b?.importo ?? null, bustaVoci: b?.voci ?? null,
      bustaNota: !b ? `manca: carica il payroll del mese o salva la stima SIC di ${it(p.mese)}` : b.fonte === "payroll" ? `payroll ${it(p.mese)} caricato (consuntivo)` : `stima: busta del 27 dalla stima SIC di ${it(b.meseStima ?? p.mese)} salvata il ${new Date(b.il!).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}${b.meseStima === p.mese ? ` (base di ${it(p.mese)} + istituti di ${it(mesePrima(p.mese))})` : " (regola vecchia: tracking del mese prima)"}`,
      costoStd: ris.stime.length ? totaleStime(ris.stime) : null,
      fatturato: dc.fatturatoStimato?.totale ?? null,
      fatturatoNota: dc.fatturatoStimato ? `stima del mese (fatture ${eur(dc.fatturatoStimato.certo)} € + forecast)` : "stima del mese non disponibile",
      wind: 1500, elmec: 119.9,
    });
    await scarica(wb, `${foglioFO(p.mese).replace(/ /g, "_")}_per_Costi_FO.xlsx`);
  };

  /** Foglio AMZ_<MMM>_<AA> con la struttura di Stima_Costo_personale.xlsx, già compilato. */
  const excelPersonale = async () => {
    if (!ris || !p.tariffeStd) return;
    const primo = `${p.mese}-01`;
    const tr = valoreAlla(p.tariffe, "TRASFERTA", primo) ?? 0, ex = valoreAlla(p.tariffe, "TRASFERTA_DOM_EXTRA", primo) ?? 0;
    const { foglioStimaPersonale } = await import("@/lib/costi/excelStimaPersonale");
    const wb = foglioStimaPersonale({
      mese: p.mese, blocchi: blocchiDaCalcolo({ sic: ris.sic?.lav ?? [], std: ris.ore, testeStd: ris.testeStd, altreStd: Object.fromEntries(ris.stime.map((s) => [s.station, s.nonTracking])) }), cdlBase: (ris.sic?.lav ?? []).reduce((a, y) => a + y.cdl, 0),
      tariffe: { trasf: tr, trasfDom: tr + ex, ...p.tariffeStd }, fonte: `tracking di ${it(p.mese)}, anagrafica CDL ${p.anagrafica ? it(p.anagrafica.mese) : "—"}, tariffe ADIT ${p.meseTariffe ? it(p.meseTariffe) : "—"}${p.adeguamento ? ` adeguate ${pct(p.adeguamento.fattore)} al file agenzia del ${it(p.adeguamento.versione)}` : ""}`,
    });
    await scarica(wb, `${nomeFoglio(p.mese)}_per_Stima_Costo_personale.xlsx`);
  };

  const vai = (m: string) => router.push(`/costi/fine-mese?mese=${m}`);
  const righeTab: [string, (o: OreStation, s: StimaStdStation) => number, "h" | "€" | "n"][] = [
    ["Teste", (o) => o.teste, "n"], ["Ore Standard (ordinarie)", (o) => o.standard - o.standardDF, "h"], ["Ore MAGG50 (Standard dom/festivi)", (o) => o.standardDF, "h"],
    ["Ore STR30", (o) => o.straord - o.straordDom, "h"], ["Ore STR65 (dom/festivi)", (o) => o.straordDom, "h"], ["Ore SUPP18", (o) => o.suppl - o.supplDom, "h"], ["Ore SUPP65 (dom/festivi)", (o) => o.supplDom, "h"],
    ["Ore Accordo 39-44 h (esposte, non valorizzate)", (o) => o.accordo, "h"], ["Trasferta gg (di cui dom)", (o) => o.trasfGg, "n"],
    ["€ Ore × tariffe ADIT", (_o, s) => s.costoOre, "€"], ["€ Trasferte", (_o, s) => s.trasferte, "€"],
    ...(["FESTIVITA", "FERIE_PERM_GOD", "CARENZA", "CTRB_DIGNITA", "ALTRO", "INTEGR_MOG"] as const).map((v) => [`€ ${{ FESTIVITA: "Festività", FERIE_PERM_GOD: "Ferie/ROL/ExF godute", CARENZA: "Carenza malattia", CTRB_DIGNITA: "CTRB Decr. Dignità", ALTRO: "Altro", INTEGR_MOG: `Integrazione MOG (fatturata in ADIT ${p.meseTariffe ? it(p.meseTariffe) : "—"})` }[v]}`, (_o: OreStation, s: StimaStdStation) => s.righe.find((r) => r.voce === v)!.importo, "€"] as [string, (o: OreStation, s: StimaStdStation) => number, "€"]),
    ["€ TOTALE STD competenza", (_o, s) => s.totale, "€"],
  ];
  const fmt = (v: number, u: string) => (u === "€" ? eur(v) : u === "h" ? h1(v) : v.toLocaleString("it-IT"));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-2">
        <SelettoreMese etichetta="Mese di competenza" value={p.mese} onChange={vai} />
      </div>

      <section className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Prerequisiti {it(p.mese)}<Guida cosa={"L'elenco di quello che serve per calcolare i costi del mese, con il semaforo di cosa c'è e cosa manca."} da={"i tracking delle presenze in archivio, il controllo Zucchetti di Presenze Amazon, l'anagrafica CDL di HR e l'ultimo ADIT caricato"} perche={"Con un prerequisito mancante la stima esce incompleta o non si può calcolare."} /></h2>
        <ul className="flex flex-col gap-1.5 text-sm">
          <Semaforo ok={archivioLetto && !tracking.mancano.length} warn={!archivioLetto || tracking.ci > 0}><b>{archivioLetto ? tracking.frase : "Tracking: guardo quali ci sono"}</b>.{sync?.testo && <span className="ml-1 text-ink-muted">· {sync.testo}</span>}{sync?.errore && <span className="ml-1 text-danger">· qualcosa non è andato con i file sul sito: {sync.errore}</span>}{p.puoArchivio && archivioLetto && <> {tracking.incerto ? "Quali ci sono si vede in" : tracking.mancano.length ? "Caricali in" : "Per cambiarne uno:"} <a className="font-semibold text-brand underline" href={indirizzoArchivio} target="_blank" rel="noopener">Presenze Amazon → Archivio file</a> <span className="text-ink-muted">(si apre in un&apos;altra scheda: quando torni qui rileggo l&apos;archivio da solo)</span></>}</Semaforo>
          <Semaforo ok={!!p.zucchetti} warn>Controllo Zucchetti di fine mese: {p.zucchetti ? <>eseguito il {new Date(p.zucchetti.il).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })} da {p.zucchetti.da}</> : <>non ancora eseguito (Presenze Amazon → Fine mese)</>}</Semaforo>
          <Semaforo ok={!!p.anagrafica && p.anagrafica.eta <= 3} warn={!!p.anagrafica}>Anagrafica CDL: {p.anagrafica ? <>versione {it(p.anagrafica.mese)} ({p.anagrafica.eta} mesi){p.anagrafica.eta > 3 && " — più di 3 mesi, chiedi a HR quella nuova"}</> : "nessuna (serve per la stima SIC)"}</Semaforo>
          <Semaforo ok={!!p.tariffeStd}>Tariffe STD dall&apos;ADIT: {p.meseTariffe ? <>ADIT {it(p.meseTariffe)}{p.adeguamento ? ` adeguate ${pct(p.adeguamento.fattore)}` : ""} (Standard {eur(p.tariffeStd!.STANDARD)} · MAGG50 {eur(p.tariffeStd!.MAGG50)} · STR30 {eur(p.tariffeStd!.STR30)} · SUPP18 {eur(p.tariffeStd!.SUPP18)} · STR65 {eur(p.tariffeStd!.STR65)} €/h)</> : <>nessun ADIT fino al mese precedente: caricalo in <a className="underline" href="/costi/consuntivo">Consuntivo</a></>}</Semaforo>
          {p.tariffeAgenzia && <li className="list-none pl-6 text-xs text-ink-muted">Confronto: costo orario medio dal file dell&apos;agenzia al {it(p.tariffeAgenzia.versione)} (colonna Costo, contratti attivi, pesato sulle ore) · {p.tariffeAgenzia.perStation.map((x) => `${x.station === "GLS" ? "GLS Bologna" : x.station} ${eur(x.costo ?? 0)}`).join(" · ")} €/h{p.tariffeStd ? <> · Standard ADIT {eur(p.adeguamento?.standardAdit ?? p.tariffeStd.STANDARD)} €/h</> : null}. La stima usa l&apos;ADIT, che ha anche maggiorazioni, festività e carenza{p.adeguamento ? null : <>; se il costo del file si scosta di più dell&apos;1% dall&apos;ora ordinaria dell&apos;ADIT, le tariffe si adeguano da sole</>}.</li>}
          {p.adeguamento && <Semaforo ok={false} warn>Prezzo dell&apos;ora cambiato: il file dell&apos;agenzia del {it(p.adeguamento.versione)} ha {eur(p.adeguamento.costoFile)} €/h, l&apos;ADIT {p.meseTariffe ? it(p.meseTariffe) : ""} {eur(p.adeguamento.standardAdit)} €/h ({pct(p.adeguamento.fattore)}). La stima sposta tutte le tariffe a ore della stessa percentuale (carenza e contributo Dignità restano come sono).</Semaforo>}
        </ul>
        {!p.puoArchivio && <div className="mt-4"><Dropzone condividi={false} titolo="Aggiungi tracking all'archivio" aiuto={suSito ? "costi.tracking" : "costi.tracking.pc"} accept=".xlsx,.xlsm" multiple lavoro={lavoro} onFiles={aggiungi}
          testo={<>Gli stessi file di Presenze Amazon: se li hai già caricati lì non serve. {suSito ? "Vanno anche sul sito, come in Presenze, e prendono il posto di quelli della stessa station e degli stessi mesi." : "Restano solo in questo browser: per metterli sul sito serve chi può caricare i file."}</>} /></div>}
        {nonPresi.length > 0 && <div role="alert" className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger"><p className="font-semibold">{nonPresi.length === 1 ? "Un file non è entrato in archivio." : `${nonPresi.length} file non sono entrati in archivio.`}</p><ul className="mt-1">{nonPresi.map((a) => <li key={a} className="break-words">{a}</li>)}</ul></div>}
        {avvisi.length > 0 && <ul className="mt-3 text-sm text-ink-muted">{avvisi.map((a) => <li key={a}>• {a}</li>)}</ul>}
        {p.canRun && <><button type="button" className="btn-primary mt-4" disabled={lavoro || !p.tariffeStd || stdPresenti.size === 0} onClick={calcola}>Calcola costi</button> <Aiuto k="costi.calcola" /></>}
        {p.canRun && <Motivo testo={!p.tariffeStd ? "Calcola costi è spento: carica prima l'ADIT del mese precedente in Consuntivo." : stdPresenti.size === 0 ? (!archivioLetto ? null : tracking.incerto ? "Calcola costi è spento: non sono riuscito a leggere dal sito i tracking STD del mese. Ricarica la pagina." : p.puoArchivio ? "Calcola costi è spento: mancano i tracking STD del mese, che si caricano in Presenze Amazon → Archivio file." : "Calcola costi è spento: aggiungi qui sopra i tracking STD del mese.") : null} href={!p.tariffeStd ? "/costi/consuntivo" : p.puoArchivio ? indirizzoArchivio : undefined} />}
        {daRicalcolare && <p role="status" className="mt-3 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">I tracking in archivio (quelli del mese, o quelli dei dipendenti di {it(mesePrima(p.mese))}) sono cambiati dopo il calcolo: premi di nuovo «Calcola costi» prima di salvare.</p>}
        {stato && <p className="mt-2 text-sm text-ink-muted">{stato}</p>}
        {errore && <p className="mt-3 rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}
      </section>

      {ris && (
        <>
          {ris.copertura.some((c) => trackingIncompleto(c.fino, meseCopertura(c))) && (
            <section className="rounded-control border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
              <p className="font-semibold">Tracking non compilati fino alla fine del mese: la stima conta solo i giorni scritti ed è più bassa del vero.</p>
              <p className="mt-1">{ris.copertura.filter((c) => trackingIncompleto(c.fino, meseCopertura(c))).map((c) => `${c.station} ${c.tipo} fino al ${c.fino ? it(c.fino) : "—"}`).join(" · ")}</p>
              <p className="mt-1">Fatti mandare dalle station i tracking completi del mese, caricali e ricalcola prima di salvare.</p>
            </section>
          )}
          <section className="card p-4 md:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[19px] font-semibold">STD competenza {it(p.mese)} — {eur(totaleStime(ris.stime))} €<Guida cosa={"Il costo stimato dei somministrati per il mese, voce per voce e station per station."} da={"i tracking delle presenze STD del mese (ore e trasferte) e le tariffe dell'ultimo ADIT (fattura dell'agenzia)"} come={"Ore di ogni voce × la sua tariffa. Trasferta alla tariffa della data di ogni giorno. Festività = ore Standard ÷ giorni del mese (parametro STD_GG_MESE, 26 se manca) × festivi del mese della station, alla tariffa Festività. Ferie e permessi goduti = ore di ferie, ROL ed ex festività del tracking × tariffa. Carenza malattia e Altro = una percentuale del costo delle ore (tariffa e parametro). Contributo Dignità = ore lavorate (standard, straordinari, supplementari) × contributo orario. Integrazione MOG = quella della station dal controllo MOG, altrimenti il parametro STD_MOG diviso per le station."} perche={"È il costo di competenza del mese, da salvare prima che arrivi la fattura dell'agenzia."} /></h2>
              {p.canRun && <><button type="button" className="btn-primary" disabled={lavoro} onClick={salva}>Salva stima STD</button> <Aiuto k="costi.salva.std" /></>}
            </div>
            {salvata && <p className="mb-3 rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">{salvata}</p>}
            <div className="overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Voce</th>{ris.stime.map((s) => <th key={s.station} className="text-right">{s.station}</th>)}<th className="text-right">Totale</th></tr></thead>
              <tbody>{righeTab.map(([l, f, u]) => {
                const v = ris.stime.map((s, i) => f(ris.ore[i], s));
                const tot = l.startsWith("€ TOTALE") ? totaleStime(ris.stime) : v.reduce((a, x) => a + x, 0);
                return <tr key={l} className={l.startsWith("€ TOTALE") ? "font-semibold" : ""}><td>{l}</td>{v.map((x, i) => <td key={i} className="text-right font-mono">{fmt(x, u)}{l.startsWith("Trasferta") ? ` (${ris.ore[i].trasfDom})` : ""}</td>)}<td className="text-right font-mono">{fmt(tot, u)}</td></tr>;
              })}</tbody>
            </table></div>
            <p className="mt-2 text-xs text-ink-muted">Tariffe dall&apos;ADIT {p.meseTariffe ? it(p.meseTariffe) : "—"}{p.adeguamento ? <> adeguate {pct(p.adeguamento.fattore)} al file dell&apos;agenzia del {it(p.adeguamento.versione)}</> : null}; trasferta alla tariffa della data di ogni giorno; festività = ore Standard / 26 × festivi del mese della station (patrono incluso); parametri validi dal {p.versioneParametri ?? "—"}.</p>
          </section>

          <section className="card p-4 md:p-5">
            <h2 className="mb-3 text-[19px] font-semibold">Controlli<Guida cosa={"Una serie di verifiche sui tracking usati per la stima, station per station."} da={"i tracking delle presenze STD del mese, l'ADIT (fattura dell'agenzia) di confronto e la stima salvata del mese prima"} come={"Rapporto = ore della stima ÷ ore dell'ADIT. Rosso se è fuori da 0,85–1,15, se le ore del mese sono fuori da 0,7–1,4 volte quelle del mese prima, o se le ore lette non tornano con la riga Totali del file."} perche={"Per accorgersi di un tracking sbagliato o incompleto prima di salvare la stima."} /></h2>
            <div className="overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Controllo</th>{ris.ctrl.map((c) => <th key={c.station} className="text-right">{c.station}</th>)}</tr></thead>
              <tbody>
                <tr><td>Ore lette = riga Totali del file</td>{ris.ctrl.map((c) => { const ok = Math.abs(c.totaliFile - c.oreLette) < 0.5; return <td key={c.station} className={`text-right font-mono ${ok ? "" : "bg-danger-soft text-danger"}`} title={`${c.file} · foglio ${c.foglio}`}>{h1(c.oreLette)}{ok ? "" : ` ≠ ${h1(c.totaliFile)}`}</td>; })}</tr>
                {["Standard", "MAGG50", "STR30", "SUPP18", "Teste"].map((v) => (
                  <tr key={v}><td>{v === "Teste" ? "Teste tracking / teste" : `Ore ${v} stima /`} ADIT {p.meseCtrl ? it(p.meseCtrl) : "—"}</td>
                    {ris.ctrl.map((c) => { const r = c.rapporti.find((x) => x.voce === v)!; return <td key={c.station} className={`text-right font-mono ${r.rosso ? "bg-danger-soft text-danger" : ""}`} title={`${h1(r.stima)} / ${h1(r.riferimento)}`}>{r.rapporto === null ? "—" : r.rapporto.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>; })}</tr>
                ))}
                <tr><td>Ore lavoro / mese precedente (stima salvata)</td>{ris.ctrl.map((c) => <td key={c.station} className={`text-right font-mono ${c.mesePrec.rosso ? "bg-danger-soft text-danger" : ""}`}>{c.mesePrec.rapporto === null ? "—" : c.mesePrec.rapporto.toLocaleString("it-IT", { maximumFractionDigits: 2 })}</td>)}</tr>
                <tr><td>Celle trasferta scritte a mano</td>{ris.ctrl.map((c) => <td key={c.station} className={`text-right font-mono ${c.trasfAMano ? "bg-warn-soft text-warn" : ""}`}>{c.trasfAMano}</td>)}</tr>
                <tr><td>Settimane oltre il tetto CCNL (Standard + Accordo)</td>{ris.ctrl.map((c) => <td key={c.station} className={`text-right font-mono ${c.tetto.length ? "bg-warn-soft text-warn" : ""}`} title={c.tetto.slice(0, 20).map((t) => `${t.nome} sett. ${it(t.settimana)}: ${h1(t.ore)} h > ${t.tetto}`).join("\n")}>{c.tetto.length}</td>)}</tr>
                <tr><td>Accordo di domenica (R4)</td>{ris.ctrl.map((c) => <td key={c.station} className={`text-right font-mono ${c.accDom.length ? "bg-warn-soft text-warn" : ""}`} title={c.accDom.map((a) => `${a.nome} ${it(a.data)} ${h1(a.ore)} h`).join("\n")}>{c.accDom.length}</td>)}</tr>
                <tr><td>Giorni con più di 10 ore (R2)</td>{ris.ctrl.map((c) => <td key={c.station} className={`text-right font-mono ${c.oltre10 ? "bg-warn-soft text-warn" : ""}`}>{c.oltre10}</td>)}</tr>
              </tbody>
            </table></div>
            <p className="mt-2 text-xs text-ink-muted">Rosso: ore stima/ADIT fuori 0,85–1,15, ore mese/mese precedente fuori 0,7–1,4, ore lette diverse dalla riga Totali. Passa il mouse sulle celle per il dettaglio.</p>
          </section>
          {ris.sic ? (
            <section className="card p-4 md:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[19px] font-semibold">SIC costo di {it(p.mese)} (busta del 27): base del mese + istituti dei tracking di {it(mesePrima(p.mese))} — {eur(ris.sic.perStation.reduce((a, b) => a + b.totaleEsatto, 0))} €<Guida cosa={"Il costo stimato della busta dei dipendenti pagata il 27, voce per voce e station per station."} da={"L'anagrafica CDL di HR (costo mensile pieno) e i tracking delle presenze SIC del mese e del mese prima"} come={"Totale = base + istituti + assenze + ferie godute. Base = costo mensile di chi è nel tracking del mese. Istituti (trasferte, straordinari, festività), assenze e ferie godute vengono dal mese prima, perché si pagano nella busta del mese dopo."} perche={"È il costo dei dipendenti da salvare e poi confrontare con la paga vera."} /></h2>
                {p.canRun && <><button type="button" className="btn-primary" disabled={lavoro} onClick={salvaSic}>Salva stima SIC</button> <Aiuto k="costi.salva.sic" /></>}
              </div>
              {salvataSic && <p className="mb-3 rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">{salvataSic}</p>}
              <div className="overflow-x-auto"><table className="table-base text-sm">
                <thead><tr><th>Voce</th>{ris.sic.perStation.map((b) => <th key={b.station} className="text-right">{b.station}</th>)}<th className="text-right">Totale</th></tr></thead>
                <tbody>{([["Teste", (b: BustaStation) => b.teste, "n"], ["di cui CDL stimati (media bucket)", (b: BustaStation) => b.cdlStimati, "n"], ["di cui senza tracking del mese prima (nessun istituto)", (b: BustaStation) => (b as BustaStation & { senzaMesePrima: number }).senzaMesePrima, "n"], ["Base CDL", (b: BustaStation) => b.base, "€"], ["Trasferte (dispatcher esclusi)", (b: BustaStation) => b.trasferte, "€"],
                  ["Istituti (trasferta + lordi × oneri)", (b: BustaStation) => b.istituti, "€"], ["Assenze", (b: BustaStation) => b.assenze, "€"], ["Ferie/ROL/ExF godute", (b: BustaStation) => b.ferieGodute, "€"], ["TOTALE busta", (b: BustaStation) => b.totale, "€"]] as [string, (b: BustaStation) => number, string][]).map(([l, f, u]) => {
                  const v = ris.sic!.perStation.map(f);
                  return <tr key={l} className={l.startsWith("TOTALE") ? "font-semibold" : ""}><td>{l}</td>{v.map((x, i) => <td key={i} className={`text-right font-mono ${l.startsWith("di cui") && x ? "bg-warn-soft text-warn" : ""}`}>{fmt(x, u)}</td>)}<td className="text-right font-mono">{fmt(l.startsWith("TOTALE") ? ris.sic!.perStation.reduce((a, b) => a + b.totaleEsatto, 0) : v.reduce((a, x) => a + x, 0), u)}</td></tr>;
                })}
                  <tr><td colSpan={ris.sic.perStation.length + 2} className="bg-surface-sunken text-xs font-semibold uppercase text-ink-muted">Metodo del file Stima v2 (confronto, tracking di {it(p.mese)})</td></tr>
                  {([["SIC lordo (CDL + trasferte + ore × tariffe STD)", (l: SicLordo) => l.lordo], ["Saving ratei goduti", (l: SicLordo) => l.savingRatei], ["Festività non godute (potenziale max)", (l: SicLordo) => l.festNonGodute], ["Ore Accordo (esposte)", (l: SicLordo) => l.accordo], ["gg trasferta dispatcher nel tracking", (l: SicLordo) => l.trasfDispatcherGg]] as [string, (l: SicLordo) => number][]).map(([lab, f]) => {
                    const v = ris.sic!.lordo.map(f);
                    const u = lab.startsWith("Ore") || lab.startsWith("gg") ? "n" : "€";
                    return <tr key={lab}><td>{lab}</td>{v.map((x, i) => <td key={i} className="text-right font-mono">{fmt(x, u)}</td>)}<td className="text-right font-mono">{fmt(v.reduce((a, x) => a + x, 0), u)}</td></tr>;
                  })}
                </tbody>
              </table></div>
              {ris.sic.daStimaSalvata.length > 0 && <p className="mb-2 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">{ris.sic.daStimaSalvata.join(", ")}: il tracking SIC di {it(mesePrima(p.mese))} non è più nell&apos;archivio. Istituti, assenze e ferie godute vengono dalla stima SIC di {it(mesePrima(p.mese))} salvata il {new Date(p.sicMesePrima!.il).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}, fatta proprio su quei tracking (totali per station, non persona per persona).</p>}
              {ris.sic.stationSenzaPrec.length > 0 && <p className="mb-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">Manca il tracking SIC di {it(mesePrima(p.mese))} per {ris.sic.stationSenzaPrec.join(", ")}: lì la busta ha solo la base, senza istituti, assenze e ferie godute. Carica quel tracking e ricalcola.</p>}
              <p className="mt-2 text-xs text-ink-muted">Base = CDL dell&apos;anagrafica {p.anagrafica ? it(p.anagrafica.mese) : ""} (costo pieno mensile) di chi è nel tracking di {it(p.mese)}. Istituti, assenze e ferie godute vengono dai tracking di {it(mesePrima(p.mese))}, perché si pagano nella busta del mese dopo; chi non c&apos;era il mese prima (assunto nel mese) ha solo la base. Istituti: trasferta (esente) + straordinario {ris.sic.par.STR_FT}/{ris.sic.par.STR_PT} €/h, supplementare {ris.sic.par.SUPP} €/h, ore dom/festivo {ris.sic.par.DOMFEST} €/h e festività non godute, × {ris.sic.par.MOLT_ONERI}. Assenze: malattia/infortunio {ris.sic.par.MALATTIA_H} €/h × {ris.sic.par.MOLT_ONERI} + carenza, permessi non retribuiti al costo orario. Dispatcher: nessuna trasferta.
                {ris.sic.nonTracciati.length > 0 && <> In anagrafica ma non nel tracking: {ris.sic.nonTracciati.length} persone ({eur(ris.sic.nonTracciati.reduce((a, x) => a + x.cdl, 0))} €), escluse.</>}</p>
            </section>
          ) : <p className="text-sm text-warn">{dc?.righeCdl.length ? "Nessun tracking SIC del mese nell'archivio: la stima SIC non è stata calcolata." : "Nessuna anagrafica CDL: la stima SIC non è stata calcolata."}</p>}
          <section className="card flex flex-col gap-3 p-4 md:p-5">
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary" onClick={excel}>Excel</button> <Aiuto k="costi.excel" />
              <button type="button" className="btn-secondary" onClick={excelPersonale}>Foglio per Stima_Costo_personale</button> <Aiuto k="costi.excel.personale" />
              <button type="button" className="btn-secondary" onClick={excelFoglioFO}>Foglio {foglioFO(p.mese)} (Costi F.O.)</button> <Aiuto k="costi.excel.fo" />
              <button type="button" className="btn-secondary" onClick={testo}>Testo per Teams</button> <Aiuto k="costi.teams" />
            </div>
            <div className="rounded-control border border-line p-3 text-sm">
              <p className="font-semibold">Foglio {foglioFO(p.mese)} per il file Costi F.O.</p>
              <ul className="mt-1 list-disc pl-5 text-xs text-ink-muted">
                <li>Carburante Q8: {dc?.fo.q8 ? `elaborazione del ${new Date(dc.fo.q8.il).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })} (${dc.fo.q8.file})` : <span className="text-warn">manca l&apos;elaborazione Q8 del mese (Telepass e carburante)</span>}</li>
                <li>Telepass: {dc?.fo.telepass ? `elaborazione del ${new Date(dc.fo.telepass.il).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}` : <span className="text-warn">manca l&apos;elaborazione Telepass del mese</span>}</li>
                <li>Noleggi: {dc ? dc.fo.nMezzi : "—"} mezzi a noleggio nel mese, ognuno per i suoi giorni e nella station in cui era: gli stessi conti della tabella per noleggiatore. Sostitutivi esclusi</li>
                <li>Busta SIC pagata nel mese: {dc?.fo.bustaSic ? `${eur(dc.fo.bustaSic.importo)} € ${dc.fo.bustaSic.fonte === "payroll" ? "dal payroll del mese" : `dalla stima SIC di ${it(dc.fo.bustaSic.meseStima ?? p.mese)} salvata il ${new Date(dc.fo.bustaSic.il!).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}`} (trasferte e straordinari del mese prima già dentro)` : <span className="text-warn">manca: carica il payroll del mese o salva la stima SIC di {it(p.mese)}</span>}</li>
                <li>Fatturato stimato: {dc?.fatturatoStimato ? `${eur(dc.fatturatoStimato.totale)} €` : <span className="text-warn">non disponibile</span>}</li>
                <li>ZTL Rimini/Cesena (DER2): {ztlNonLetto ? <span className="text-warn">{fraseZtl("non-letto", p.mese, p.puoTelepass)}</span> : fraseZtl(ztl, p.mese, p.puoTelepass)}{p.puoTelepass && <>. <a className="font-semibold text-brand underline" href="/carburante-telepass/telepass#ztl" target="_blank" rel="noopener" onClick={() => { daTelepass.current = true; }}>{ztlNonLetto ? "Guarda" : ztl ? "Aggiornalo" : "Caricalo"} in Telepass del mese</a></>}</li>
              </ul>
              {!p.puoTelepass && <div className="mt-2"><Dropzone compatta titolo="File ZTL Rimini/Cesena (facoltativo)" testo={<>TARGHE_ZTL_RIMINI_CESENA.xlsx: conta i permessi con data di richiesta nel mese.</>} accept=".xlsx" lavoro={false} onFiles={leggiFileZtl} aiuto="costi.ztl" />{erroreZtl && <p role="alert" className="mt-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger [overflow-wrap:anywhere]">{erroreZtl}</p>}</div>}
            </div>
            {teams && <><p className="text-sm text-ok">Copiato negli appunti: incollalo nella chat Teams (se non è stato copiato, selezionalo qui sotto).</p><textarea className="input h-56 w-full font-mono text-xs" readOnly value={teams} /></>}
          </section>
        </>
      )}
    </div>
  );
}
