"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { BadgeDato } from "@/components/BadgeDato";
import { LineeSerie, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { fmt } from "@/components/panoramica/formati";
import { ELENCO_FLOTTE } from "@/domain/carburante/riconciliazione";
import { periodoMese, type InfoDato } from "@/domain/statoDato";
import type { RiepilogoTarga } from "@/domain/telematica";
import { aggiornaRifornimentiTelematica, scaricaGiornoTelematica } from "../actions";
import { SENZA_STATION, TUTTE, serieGiorni, sintesiFurgoni, statoScarico, type GiornoScarico, type KmGiorno } from "./sintesi";

/** il numero conta le giornate (un furgone in un giorno) da riscaricare, non i singoli rifornimenti */
const giornate = (n: number) => `${n.toLocaleString("it-IT")} ${n === 1 ? "giornata" : "giornate"} con rifornimenti`;
const num = (x: number | null | undefined, dec = 0) => (x == null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: "always" } as Intl.NumberFormatOptions));
const gm = (g: string) => `${g.slice(8)}/${g.slice(5, 7)}`;
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const SETTIMANA = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
/** il giorno della settimana senza passare dal fuso del browser: server e browser scrivono la stessa cosa */
const giornoSettimana = (g: string) => SETTIMANA[new Date(`${g}T12:00:00Z`).getUTCDay()];
const TELEMATICA = "telematica dei furgoni (portali Targa e FlottaWeb)";

type Colonna = { k: keyof RiepilogoTarga; nome: string; dec?: number; testo?: boolean; cosa: string; come?: string; da?: string };
/** lo spazio occupato nel database si mostra solo quando si avvicina al limite: prima non porta a nessuna decisione */
const SOGLIA_SPAZIO_MB = 400;
const COLONNE: Colonna[] = [
  { k: "targa", nome: "Targa", testo: true, cosa: "La targa del furgone. Apre la giornata dell'ultimo giorno in cui è stato usato.", da: TELEMATICA },
  { k: "station", nome: "Station", testo: true, cosa: "La station del furgone. Vuoto: la targa non è tra i mezzi del sito.", da: "Anagrafica dei veicoli del sito (Mezzi → Elenco dei furgoni)." },
  { k: "giorniUsati", nome: "Giorni usati", cosa: "In quanti giorni del mese il furgone ha lavorato.", come: "Giorni con almeno 1 km.", da: TELEMATICA },
  { k: "km", nome: "Km totali", cosa: "I km fatti nel mese.", come: "Somma dei km di ogni giorno scaricato.", da: TELEMATICA },
  { k: "kmMedi", nome: "Km al giorno", dec: 1, cosa: "Quanti km fa in un giorno di lavoro.", come: "Km totali diviso i giorni usati. Nel totale: tutti i km diviso tutti i giorni usati.", da: TELEMATICA },
  { k: "guidaOre", nome: "Ore guida", dec: 1, cosa: "Le ore passate in movimento nel mese.", da: TELEMATICA },
  { k: "fermoMotoreAccOre", nome: "Fermo a motore acceso (h)", dec: 1, cosa: "Le ore passate fermo con il motore acceso.", da: TELEMATICA },
  { k: "velMax", nome: "Vel. max", cosa: "La velocità più alta del mese, in km/h.", come: "La più alta tra i giorni del mese. Nel totale non si somma: è la più alta tra le targhe.", da: TELEMATICA },
  { k: "rifornimenti", nome: "Rifornimenti", cosa: "Quanti rifornimenti ha visto la telematica nel mese. Per DER2 e GLS apre il confronto con le carte Q8.", da: TELEMATICA },
  { k: "litri", nome: "Litri", dec: 1, cosa: "I litri dei rifornimenti visti dalla telematica.", da: TELEMATICA },
  { k: "litri100km", nome: "L/100 km", dec: 1, cosa: "Quanto consuma: litri ogni 100 km.", come: "Litri diviso km, per cento. C'è solo se ci sono sia litri sia km. Nel totale contano solo le targhe che li hanno tutti e due.", da: TELEMATICA },
  { k: "pacchi", nome: "Pacchi (portale)", cosa: "Pacchi spediti nei giorni in cui l'autista del furgone (telematica) è un driver del portale Amazon con lo stesso nome.", come: "Giorni senza autista o con un nome non trovato non contano.", da: "Portale Amazon (Amazon → Rotte fatte) e telematica." },
  { k: "pacchiKm", nome: "Pacchi a km", dec: 2, cosa: "Quanti pacchi consegna per ogni km. Più è alto, più il furgone consegna per ogni km.", come: "Pacchi (portale) diviso i km fatti nei soli giorni in cui i pacchi sono stati abbinati. Nel totale non c'è: la pagina ha quei km solo targa per targa.", da: "Portale Amazon e telematica." },
];

type Filtro = "tutte" | "usate" | "ferme";
const pillola = (attivo: boolean) => `inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-1 text-sm font-semibold ${attivo ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
/** una fila di comandi: sul telefono sta su una riga che scorre, senza far scorrere di lato la pagina */
const FILA = "flex items-center gap-2 overflow-x-auto px-0.5 py-1 [scrollbar-width:none] max-sm:flex-nowrap sm:flex-wrap [&::-webkit-scrollbar]:hidden";

/** Un numero di sintesi: tutto il riquadro porta al suo dettaglio. `valore` null = il dato non c'è: «—», mai zero. */
function Numero({ etichetta, valore, unita, sotto, vai, href, onClick, children }: {
  etichetta: string; valore: string | null; unita?: string; sotto?: React.ReactNode; vai: string; href: string; onClick: (e: React.MouseEvent) => void; children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-control border border-line bg-surface">
      <a href={href} onClick={onClick} className="flex flex-1 flex-col rounded-control p-2.5 hover:bg-surface-sunken sm:p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        <span className="flex items-baseline justify-between gap-2 text-[13px] font-semibold leading-snug text-ink-muted">{etichetta}<span aria-hidden className="text-brand sm:hidden">→</span></span>
        <span className="mt-0.5 text-[26px] font-bold leading-[1.1] tracking-[-0.02em] tabular-nums text-ink md:text-[32px]">
          {valore ?? <span className="text-ink-faint">—</span>}{valore !== null && unita && <span className="ml-1 text-[0.5em] font-semibold tracking-normal text-ink-muted">{unita}</span>}
        </span>
        {sotto && <span className="mt-0.5 text-[13px] leading-snug text-ink-muted sm:mt-1">{sotto}</span>}
        <span className="mt-auto pt-1.5 text-xs font-semibold text-brand max-sm:hidden">{vai} <span aria-hidden>→</span></span>
      </a>
      {children}
    </div>
  );
}

export function MeseClient({ mese, giorniMese, riepilogo, perGiorno, calendario, spazioMb, rifSenzaDettaglio }: {
  mese: string; /** tutti i giorni del mese, anche quelli non ancora arrivati */ giorniMese: string[]; riepilogo: RiepilogoTarga[];
  /** km e furgoni usati per giorno e station, sommati dalle stesse righe del riepilogo */ perGiorno: KmGiorno[]; calendario: GiornoScarico[]; spazioMb: number; rifSenzaDettaglio: number;
}) {
  const router = useRouter();
  const [station, setStation] = useState(TUTTE);
  const [ordine, setOrdine] = useState<{ k: keyof RiepilogoTarga; su: boolean }>({ k: "station", su: true });
  const [stato, setStato] = useState<{ fatti: number; totale: number; giorno: string } | null>(null);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  // dai numeri di sintesi all'elenco: «usate» = targhe con almeno un giorno usato, «ferme» = mai usate nel mese
  const [filtro, setFiltro] = useState<Filtro>("tutte");

  const [rif, setRif] = useState<string | null>(null);
  const dettaglioRifornimenti = async () => {
    let restano = rifSenzaDettaglio, errori = 0;
    try {
      while (restano > 0) { setRif(`Scarico ora, luogo e coordinate dei rifornimenti: restano ${giornate(restano)}…`); const e = await aggiornaRifornimentiTelematica(mese); errori += e.errori; if (e.fatte === 0) break; restano = e.restano; }
      setRif(restano > 0 ? `Non sono riuscito a completare: restano ${giornate(restano)}. Riprova tra un minuto.` : errori ? `Fatto, con ${errori} letture non riuscite.` : null);
    } catch { setRif("Scarico non riuscito. Riprova tra un minuto."); }
    router.refresh();
  };
  const mancanti = calendario.filter((g) => !g.definitivo).map((g) => g.giorno);
  const stations = useMemo(() => [...new Set(riepilogo.map((r) => r.station ?? SENZA_STATION))].sort(), [riepilogo]);
  const perStation = useMemo(() => riepilogo.filter((r) => station === TUTTE || (r.station ?? SENZA_STATION) === station), [riepilogo, station]);
  const righe = useMemo(() => {
    const f = filtro === "usate" ? perStation.filter((r) => r.giorniUsati > 0) : filtro === "ferme" ? perStation.filter((r) => r.giorniUsati === 0) : perStation;
    const v = (r: RiepilogoTarga) => r[ordine.k];
    return [...f].sort((a, b) => { const x = v(a), y = v(b); const c = typeof x === "number" || typeof y === "number" ? Number(x ?? -1) - Number(y ?? -1) : String(x ?? "~").localeCompare(String(y ?? "~")); return ordine.su ? c : -c; });
  }, [perStation, filtro, ordine]);
  // i numeri di sintesi restano quelli della station scelta, anche con un filtro sulla tabella
  const s = useMemo(() => sintesiFurgoni(perStation), [perStation]);
  const sc = useMemo(() => statoScarico(calendario, giorniMese.length), [calendario, giorniMese]);
  const punti = useMemo(() => serieGiorni(giorniMese, calendario, perGiorno, station), [giorniMese, calendario, perGiorno, station]);
  // la riga dei totali: le righe in tabella, con il filtro scelto
  const tot = useMemo(() => {
    const somma = (k: "giorniUsati" | "km" | "guidaOre" | "fermoMotoreAccOre" | "rifornimenti" | "litri") => righe.reduce((a, r) => a + r[k], 0);
    const vel = righe.map((r) => r.velMax).filter((x): x is number => x != null), pacchi = righe.map((r) => r.pacchi).filter((x): x is number => x != null);
    return { giorni: somma("giorniUsati"), km: somma("km"), guida: somma("guidaOre"), fermo: somma("fermoMotoreAccOre"), rifornimenti: somma("rifornimenti"), litri: somma("litri"), velMax: vel.length ? Math.max(...vel) : null, litri100km: sintesiFurgoni(righe).litri100km, pacchi: pacchi.length ? pacchi.reduce((a, b) => a + b, 0) : null };
  }, [righe]);

  /** porta a una sezione e la apre (una sezione chiusa è un <details>) */
  const vai = (id: string) => requestAnimationFrame(() => { const el = document.getElementById(id); if (!el) return; if (el instanceof HTMLDetailsElement) el.open = true; el.scrollIntoView({ behavior: "smooth", block: "start" }); });
  const apriFurgoni = (f: Filtro, k?: keyof RiepilogoTarga) => (e: React.MouseEvent) => { e.preventDefault(); setFiltro(f); if (k) setOrdine({ k, su: false }); vai("furgoni"); };
  const apriScarico = (e: React.MouseEvent) => { e.preventDefault(); vai("scarico"); };

  const scarica = async (giorni: string[]) => {
    setAvvisi([]);
    const problemi: string[] = [];
    for (let i = 0; i < giorni.length; i++) {
      setStato({ fatti: i, totale: giorni.length, giorno: giorni[i] });
      try { const e = await scaricaGiornoTelematica(giorni[i]); if (e.errori) problemi.push(`${giorni[i].slice(8)}/${giorni[i].slice(5, 7)}: ${e.errori} letture non riuscite${e.messaggi[0] ? ` (${e.messaggi[0]})` : ""}`); }
      catch { problemi.push(`${giorni[i].slice(8)}/${giorni[i].slice(5, 7)}: scarico non riuscito`); }
    }
    setStato(null); setAvvisi(problemi); router.refresh();
  };

  const nomeMese = `${MESI[Number(mese.slice(5, 7)) - 1]} ${mese.slice(0, 4)}`, NomeMese = `${nomeMese[0].toUpperCase()}${nomeMese.slice(1)}`;
  const daFare = sc.provvisori + sc.daScaricare;
  const quale = station === TUTTE ? "tutte le station" : station === SENZA_STATION ? "furgoni senza station" : station;
  const info: InfoDato = !riepilogo.length ? { stato: "mancante", periodo: nomeMese, fonte: TELEMATICA, nota: "Per questo mese non c'è ancora nessun giorno scaricato." }
    : sc.completo ? { stato: "definitivo", periodo: nomeMese, fonte: TELEMATICA }
      : { stato: "parziale", periodo: periodoMese(mese, sc.finoAl, () => nomeMese), fonte: TELEMATICA, nota: [sc.inCorso ? "Il mese non è finito." : "", daFare ? `${daFare} ${daFare === 1 ? "giorno" : "giorni"} da scaricare o da riscaricare.` : ""].filter(Boolean).join(" ") || undefined };
  const sottoGiorni = sc.completo ? "tutto il mese" : !sc.passati ? "il mese non è ancora cominciato"
    : [sc.finoAl ? `fino al ${gm(sc.finoAl)}` : "nessuno ancora scaricato", daFare ? (daFare === 1 ? "ne manca 1" : `ne mancano ${daFare}`) : ""].filter(Boolean).join(" · ");
  const conProvvisori = punti.some((p) => p.stato === "provvisorio" && p.km !== null);
  const passati = punti.filter((p) => p.stato !== "futuro");
  const kmDeiGiorni = passati.some((p) => p.km !== null) ? passati.reduce((a, p) => a + (p.km ?? 0), 0) : null;
  const giornateUsate = passati.some((p) => p.usati !== null) ? passati.reduce((a, p) => a + (p.usati ?? 0), 0) : null;
  const STATO_GIORNO = { definitivo: "scaricato", provvisorio: "provvisorio", manca: "da scaricare", futuro: "" } as const;

  /** cosa sta succedendo allo scarico: si vede in testa e accanto ai pulsanti (lì viene anche letto ad alta voce) */
  const messaggi = (vivo: boolean) => (rif || stato || avvisi.length > 0) && (
    <div className="flex flex-col gap-1 text-sm" role={vivo ? "status" : undefined}>
      {rif && <p className="text-ink">{rif}</p>}
      {stato && <p className="text-ink">Sto scaricando il giorno {stato.giorno.slice(8)}/{stato.giorno.slice(5, 7)} ({stato.fatti + 1} di {stato.totale}). Lascia aperta la pagina: ogni giorno richiede circa mezzo minuto.</p>}
      {avvisi.map((a) => <p key={a} className="text-warn">{a}</p>)}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* comandi: mese, station, Excel. Una riga sola */}
      <div className={`${FILA} print:hidden`}>
        <input type="month" className="input w-auto shrink-0" value={mese} onChange={(e) => e.target.value && router.push(`/telematica/mese?mese=${e.target.value}`)} aria-label="Mese" />
        <select className="input w-auto shrink-0" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Station">
          <option value={TUTTE}>Tutte le station</option>
          {stations.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        <a className="btn-secondary shrink-0 whitespace-nowrap" href={`/api/telematica/mese?mese=${mese}`}>Scarica Excel</a>
      </div>

      <section className="card p-4 md:p-5" aria-label="Il mese in sintesi">
        <h2 className="text-[17px] font-semibold leading-snug md:text-[19px]">{NomeMese} in sintesi<Guida cosa="Quattro numeri sul mese e, sotto, i km fatti giorno per giorno. Seguono la station scelta in alto; i giorni scaricati valgono per tutte le station." da="La telematica dei furgoni (portali Targa e FlottaWeb), scaricata un giorno per volta. La station di ogni targa viene dall'anagrafica dei veicoli del sito." come="Km fatti = somma dei km di tutte le targhe nei giorni scaricati. Furgoni usati = targhe con almeno un giorno da 1 km o più, sulle targhe che la telematica ha visto nel mese. Giorni scaricati = giorni scaricati a giornata finita e senza errori, sui giorni del mese. Litri = rifornimenti visti dalla telematica; i litri ogni 100 km contano solo le targhe che hanno sia litri sia km." perche="Per capire in una schermata se i furgoni hanno lavorato e se i dati del mese ci sono tutti, prima di aprire la tabella." /></h2>
        <p className="mb-2.5 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted"><span>{quale[0].toUpperCase()}{quale.slice(1)}</span><BadgeDato info={info} /></p>

        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          <Numero etichetta="Km fatti" valore={s.km === null ? null : fmt(s.km, "numero")} unita="km" href="#furgoni" onClick={apriFurgoni("usate", "km")} vai="Chi ne ha fatti di più"
            sotto={s.kmPerUsato === null ? (s.targhe ? "nessun furgone usato" : "niente di scaricato") : <><b className="font-semibold text-ink">{fmt(s.kmPerUsato, "numero")}</b> a furgone usato</>} />
          <Numero etichetta="Furgoni usati" valore={s.targhe ? fmt(s.usati, "numero") : null} unita={`su ${fmt(s.targhe, "numero")}`} href="#furgoni" onClick={apriFurgoni("usate")} vai="Vedi i furgoni usati"
            sotto={!s.targhe ? "niente di scaricato" : s.fermi ? undefined : "tutti quelli visti dal GPS"}>
            {s.fermi > 0 && <a href="#furgoni" onClick={apriFurgoni("ferme")} className="rounded-b-control border-t border-line px-2.5 py-1.5 text-[13px] leading-snug text-ink-muted hover:bg-surface-sunken sm:px-3"><b className="font-semibold text-ink">{fmt(s.fermi, "numero")}</b> mai {s.fermi === 1 ? "usato" : "usati"}<span className="max-sm:hidden"> nel mese</span> <span aria-hidden className="text-brand">→</span></a>}
          </Numero>
          <Numero etichetta="Giorni scaricati" valore={fmt(sc.definitivi, "numero")} unita={`su ${sc.giorniMese}`} href="#scarico" onClick={apriScarico} vai="Apri i giorni" sotto={sottoGiorni} />
          <Numero etichetta="Litri riforniti" valore={s.litri ? fmt(s.litri, "numero") : null} unita="litri" href="#furgoni" onClick={apriFurgoni("usate", "litri")} vai="Chi ne ha messi di più"
            sotto={s.litri100km !== null ? <><b className="font-semibold text-ink">{fmt(s.litri100km, "numero1")}</b> ogni 100 km</> : s.litri ? "consumo non calcolabile: mancano i km" : s.targhe ? "nessun rifornimento visto dalla telematica" : "niente di scaricato"} />
        </div>

        {(rif || stato || avvisi.length > 0) && <div className="mt-3 rounded-control bg-surface-sunken px-3 py-2">{messaggi(false)}</div>}

        {riepilogo.length === 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-control bg-surface-sunken px-4 py-3 text-sm">
            <p>{calendario.length ? "Per questo mese non c'è ancora niente." : "Questo mese non è ancora cominciato."}</p>
            {mancanti.length > 0 && <button className="btn-primary" disabled={!!stato} onClick={() => scarica(mancanti)}>Scarica i {mancanti.length} giorni che mancano</button>}
          </div>
        ) : (
          <figure className="m-0 mt-3">
            <figcaption className="mb-2 text-sm font-semibold">Km fatti ogni giorno<Guida cosa="I km fatti da tutti i furgoni, un punto per ogni giorno del mese. Segue la station scelta in alto. Passando sopra un giorno si leggono i km e quanti furgoni sono stati usati." da="La telematica dei furgoni (portali Targa e FlottaWeb), un giorno per volta." come="Somma dei km di tutte le targhe in quel giorno. Un giorno non ancora scaricato resta vuoto, non a zero. Un giorno scaricato prima che finisse, o con errori, ha il pallino vuoto: è provvisorio. I giorni che devono ancora arrivare restano vuoti." perche="Per vedere a colpo d'occhio i giorni in cui i furgoni hanno lavorato di meno e i giorni che mancano." /></figcaption>
            <LineeSerie daZero altezza={170} descrizione={`Km fatti ogni giorno di ${nomeMese}, ${quale}.`}
              periodi={punti.map((p) => { const g = Number(p.giorno.slice(8)); return { chiave: p.giorno, etichetta: String(g), stretta: g === 1 || g % 5 === 0 ? String(g) : "", nome: `${giornoSettimana(p.giorno)} ${gm(p.giorno)}`, nota: p.stato === "futuro" ? "Giorno non ancora arrivato." : p.stato === "manca" ? "Giorno da scaricare." : `${p.usati === null ? "Nessun furgone visto" : `${fmt(p.usati, "numero")} furgoni usati`}${p.stato === "provvisorio" ? ". Provvisorio: da riscaricare." : "."}` }; })}
              serie={[
                { nome: "Km del giorno", colore: COLORI.blu, valori: punti.map((p) => (p.stato === "definitivo" ? p.km : null)) },
                ...(conProvvisori ? [{ nome: "giorno provvisorio, da riscaricare", colore: COLORI.blu, tratteggio: true, valori: punti.map((p) => (p.stato === "provvisorio" ? p.km : null)) }] : []),
              ]} />
            <VediNumeri colonne={["Giorno", "Km", "Furgoni usati", "Scarico"]}
              righe={passati.map((p) => [`${giornoSettimana(p.giorno).slice(0, 3)} ${gm(p.giorno)}`, p.km === null ? null : fmt(p.km, "numero"), p.usati === null ? null : fmt(p.usati, "numero"), STATO_GIORNO[p.stato]])}
              totale={["Totale", kmDeiGiorni === null ? null : fmt(kmDeiGiorni, "numero"), giornateUsate === null ? null : `${fmt(giornateUsate, "numero")} giornate`, ""]}
              nota="Furgoni usati = furgoni con almeno 1 km quel giorno; nel totale sono giornate (un furgone in un giorno). I giorni provvisori contano per quello che è stato scaricato finora." />
          </figure>
        )}
      </section>

      <Esplodi id="furgoni" titolo="Furgoni, targa per targa" riassunto={riepilogo.length ? <>{fmt(s.targhe, "numero")} targhe · {fmt(s.usati, "numero")} usate nel mese · {fmt(s.km, "numero")} km · {fmt(s.litri, "numero")} litri{filtro !== "tutte" && <> · in tabella solo le {filtro === "usate" ? "usate" : "mai usate"}</>}</> : "Ancora niente per questo mese."}>
        {riepilogo.length === 0 ? (
          <p className="text-sm text-ink-muted">Per questo mese non c&apos;è ancora niente. Premi «Scarica i giorni che mancano» nella sezione dei giorni scaricati.</p>
        ) : (
          <>
            <p className="text-sm text-ink-muted">Cosa ha fatto ogni targa nel mese: giorni usati, km, ore di guida, fermo a motore acceso, rifornimenti e consumi.<Guida cosa="Una riga per targa con i numeri del mese: giorni usati, km, ore di guida, fermo a motore acceso, velocità massima, rifornimenti e consumo. In fondo la riga dei totali delle targhe in tabella." da="La telematica dei furgoni (portali Targa e FlottaWeb), scaricata ogni notte. La station di ogni targa viene dall'anagrafica dei veicoli del sito." come="Giorni usati = giorni con almeno 1 km. Km al giorno = km totali diviso i giorni usati. Litri = quelli dei rifornimenti visti dalla telematica. L/100 km = litri diviso km, per cento: c'è solo se ci sono sia litri sia km. Velocità massima = la più alta del mese. I pulsanti scelgono quali targhe vedere: tutte, le sole usate nel mese, le mai usate. Tocca il titolo di una colonna (o «Ordina per») per ordinare." perche="Per vedere quali furgoni lavorano poco, consumano troppo o restano a lungo fermi a motore acceso. La targa apre la giornata dell'ultimo giorno usato; per DER2 e GLS i rifornimenti aprono il confronto con le carte Q8 del mese." /></p>
            <div className={`${FILA} mt-2`}>
              <button type="button" className={pillola(filtro === "tutte")} aria-pressed={filtro === "tutte"} onClick={() => setFiltro("tutte")}>Tutte ({fmt(s.targhe, "numero")})</button>
              <button type="button" className={pillola(filtro === "usate")} aria-pressed={filtro === "usate"} onClick={() => setFiltro("usate")}>Usate nel mese ({fmt(s.usati, "numero")})</button>
              <button type="button" className={pillola(filtro === "ferme")} aria-pressed={filtro === "ferme"} onClick={() => setFiltro("ferme")}>Mai usate ({fmt(s.fermi, "numero")})</button>
              {/* sul telefono i titoli delle colonne non si vedono (la tabella è a schede): si ordina da qui */}
              <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm text-ink-muted sm:hidden">Ordina per
                <select className="input w-auto" value={ordine.k} onChange={(e) => { const c = COLONNE.find((x) => x.k === e.target.value); if (c) setOrdine({ k: c.k, su: !!c.testo }); }}>
                  {COLONNE.map((c) => <option key={c.k} value={c.k}>{c.nome}</option>)}
                </select>
              </label>
              <button type="button" className="btn-secondary shrink-0 whitespace-nowrap sm:hidden" onClick={() => setOrdine((o) => ({ ...o, su: !o.su }))}>{COLONNE.find((c) => c.k === ordine.k)?.testo ? (ordine.su ? "Dalla A alla Z" : "Dalla Z alla A") : ordine.su ? "Dal più basso" : "Dal più alto"}</button>
            </div>
            <div id="tabella-targhe" className="mt-2 scroll-mt-28 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink-muted">
                    {COLONNE.map((c) => (
                      <ThSpiegato key={c.k} className={`whitespace-nowrap px-2 py-2 ${c.testo ? "" : "text-right"}`} cosa={c.cosa} come={c.come} da={c.da}>
                        <button type="button" className="font-semibold hover:text-brand" title="Ordina per questa colonna" onClick={() => setOrdine((o) => ({ k: c.k, su: o.k === c.k ? !o.su : !!c.testo }))}>{c.nome}{ordine.k === c.k ? (ordine.su ? " ▲" : " ▼") : ""}</button>
                      </ThSpiegato>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {righe.map((r) => (
                    <tr key={`${r.fonte}|${r.targa}`} className="border-t border-line">
                      {COLONNE.map((c) => {
                        const testo = c.testo ? String(r[c.k] ?? "—") : num(r[c.k] as number | null, c.dec);
                        // targa → giornata dell'ultimo giorno usato; rifornimenti → confronto con Q8 del mese per quella targa
                        const href = c.k === "targa" && r.ultimoGiorno ? `/telematica/giornata?${r.station ? `station=${encodeURIComponent(r.station)}&` : ""}giorno=${r.ultimoGiorno}&targa=${encodeURIComponent(r.targa)}`
                          : c.k === "rifornimenti" && r.rifornimenti > 0 && (ELENCO_FLOTTE as string[]).includes(r.station ?? "") ? `/telematica/carburante?mese=${mese}&targa=${encodeURIComponent(r.targa)}` : null;
                        return <td key={c.k} className={`whitespace-nowrap px-2 py-1.5 ${c.testo ? (c.k === "targa" ? "font-medium" : "") : "text-right tabular-nums"}`}>{href ? <Link href={href} className="text-brand hover:underline">{testo}</Link> : testo}</td>;
                      })}
                    </tr>
                  ))}
                  {righe.length === 0 && <tr className="border-t border-line"><td colSpan={COLONNE.length} className="px-3 py-3 text-ink-muted">Nessuna targa con questo filtro.</td></tr>}
                </tbody>
                {righe.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-line font-semibold">
                      {COLONNE.map((c) => {
                        const cella: React.ReactNode = c.k === "targa" ? "Totale" : c.k === "station" ? `${fmt(righe.length, "numero")} ${righe.length === 1 ? "targa" : "targhe"}`
                          : c.k === "giorniUsati" ? num(tot.giorni) : c.k === "km" ? num(tot.km) : c.k === "kmMedi" ? (tot.giorni ? num(tot.km / tot.giorni, 1) : "—")
                            : c.k === "guidaOre" ? num(tot.guida, 1) : c.k === "fermoMotoreAccOre" ? num(tot.fermo, 1)
                              : c.k === "velMax" ? (tot.velMax === null ? "—" : <>{num(tot.velMax)}<span className="block text-[11px] font-normal leading-tight text-ink-muted">la più alta</span></>)
                                : c.k === "rifornimenti" ? num(tot.rifornimenti) : c.k === "litri" ? num(tot.litri, 1) : c.k === "litri100km" ? num(tot.litri100km, 1)
                                  : c.k === "pacchi" ? num(tot.pacchi) : <span title="Servono i km dei soli giorni abbinati: la pagina li ha solo targa per targa.">—</span>;
                        return <td key={c.k} className={`whitespace-nowrap px-2 py-2 ${c.testo ? "" : "text-right tabular-nums"}`}>{cella}</td>;
                      })}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </>
        )}
      </Esplodi>

      <Esplodi id="scarico" titolo="Giorni scaricati e scarico dai portali" riassunto={<>{sc.passati ? <>{sc.definitivi} {sc.definitivi === 1 ? "giorno scaricato" : "giorni scaricati"} su {sc.passati} già passati{daFare ? <> · <b>{daFare} da scaricare o riscaricare</b></> : " · niente da scaricare"}</> : "Il mese non è ancora cominciato."}{rifSenzaDettaglio > 0 && <> · {giornate(rifSenzaDettaglio)} senza ora e luogo</>}{spazioMb > SOGLIA_SPAZIO_MB && <> · <b>database quasi pieno</b></>}</>}>
        <div className={FILA}>
          <button className="btn-primary shrink-0 whitespace-nowrap" disabled={!!stato || mancanti.length === 0} onClick={() => scarica(mancanti)}>{mancanti.length ? `Scarica i ${mancanti.length} giorni che mancano` : "Mese già scaricato"}</button>
          <button className="btn-secondary shrink-0 whitespace-nowrap" disabled={!!stato || calendario.length === 0} onClick={() => scarica(calendario.map((g) => g.giorno))}>Riscarica tutto il mese</button>
          {rifSenzaDettaglio > 0 && <button className="btn-secondary shrink-0 whitespace-nowrap" disabled={!!stato || (!!rif && rif.startsWith("Scarico ora"))} onClick={dettaglioRifornimenti}>Scarica ora, luogo e coordinate di {giornate(rifSenzaDettaglio)}</button>}
        </div>
        <div className="mt-2 empty:hidden">{messaggi(true)}</div>
        <div className="mt-3 flex flex-wrap gap-1" aria-label="Giorni scaricati">
          {calendario.map((g) => (
            <Link key={g.giorno} href={`/telematica/giornata?${station !== TUTTE && station !== SENZA_STATION ? `station=${encodeURIComponent(station)}&` : ""}giorno=${g.giorno}`} title={`${g.definitivo ? "Scaricato" : g.scaricato ? (g.errori ? "Scaricato con errori" : "Scaricato a giornata non finita") : "Da scaricare"}: apri la giornata`}
              className={`inline-flex h-8 w-8 items-center justify-center rounded text-xs hover:ring-2 hover:ring-brand sm:h-7 sm:w-7 ${g.definitivo ? "bg-emerald-100 text-emerald-800" : g.scaricato ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>{Number(g.giorno.slice(8))}</Link>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-muted">Verde: giorno scaricato. Giallo: scaricato prima che la giornata finisse, o con errori. Grigio: da scaricare. Ogni casella apre la giornata di quel giorno.<Guida cosa="I giorni del mese, uno per casella: verdi quelli scaricati, gialli quelli scaricati a giornata non finita o con errori, grigi quelli ancora da scaricare. Ogni casella apre la giornata di quel giorno." da="I portali Targa e FlottaWeb: ogni notte il sito scarica da solo il giorno prima, il resto si scarica con i pulsanti qui sopra." come="Verde = giorno scaricato dopo la fine della giornata, senza errori. Giallo = scaricato prima che la giornata finisse, o con letture non riuscite. Grigio = nessuno scarico per quel giorno." perche="Se mancano dei giorni, i numeri del mese sono incompleti." /></p>
        <p className="mt-1 text-xs text-ink-muted">I dati arrivano da Targa Telematics e FlottaWeb, un giorno per volta. Ogni notte il sito scarica da solo il giorno prima; il resto si scarica con i pulsanti qui sopra.</p>
        {spazioMb > SOGLIA_SPAZIO_MB && <p className="mt-2 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Attenzione: la telematica occupa {spazioMb.toLocaleString("it-IT")} MB su 500 disponibili nel database; il dettaglio di guide e soste si cancella da solo dopo 120 giorni, i numeri restano.</p>}
      </Esplodi>
    </div>
  );
}
