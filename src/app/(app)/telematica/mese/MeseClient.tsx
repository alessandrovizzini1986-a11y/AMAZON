"use client";

import { Suggerimento } from "@/components/Suggerimento";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ELENCO_FLOTTE } from "@/domain/carburante/riconciliazione";
import type { RiepilogoTarga } from "@/domain/telematica";
import { aggiornaRifornimentiTelematica, scaricaGiornoTelematica } from "../actions";

type Giorno = { giorno: string; scaricato: boolean; definitivo: boolean; errori: number };
/** il numero conta le giornate (un furgone in un giorno) da riscaricare, non i singoli rifornimenti */
const giornate = (n: number) => `${n.toLocaleString("it-IT")} ${n === 1 ? "giornata" : "giornate"} con rifornimenti`;
const num = (x: number | null | undefined, dec = 0) => (x == null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: dec, maximumFractionDigits: dec }));
type Colonna = { k: keyof RiepilogoTarga; nome: string; dec?: number; testo?: boolean; aiuto?: string };
/** lo spazio occupato nel database si mostra solo quando si avvicina al limite: prima non porta a nessuna decisione */
const SOGLIA_SPAZIO_MB = 400;
const COLONNE: Colonna[] = [
  { k: "targa", nome: "Targa", testo: true }, { k: "station", nome: "Station", testo: true }, { k: "giorniUsati", nome: "Giorni usati" }, { k: "km", nome: "Km totali" }, { k: "kmMedi", nome: "Km al giorno", dec: 1 },
  { k: "guidaOre", nome: "Ore guida", dec: 1 }, { k: "fermoMotoreAccOre", nome: "Fermo a motore acceso (h)", dec: 1 }, { k: "velMax", nome: "Vel. max" }, { k: "rifornimenti", nome: "Rifornimenti" }, { k: "litri", nome: "Litri", dec: 1 }, { k: "litri100km", nome: "L/100 km", dec: 1 }, { k: "pacchi", nome: "Pacchi (portale)", aiuto: "Pacchi spediti nei giorni in cui l'autista del furgone (telematica) è un driver del portale Amazon con lo stesso nome. Da: portale Amazon (Costo per pacco → Importa) e telematica. Giorni senza autista o con un nome non trovato non contano." }, { k: "pacchiKm", nome: "Pacchi a km", dec: 2, aiuto: "Pacchi (portale) diviso i km fatti nei soli giorni in cui i pacchi sono stati abbinati. Più è alto, più il furgone consegna per ogni km." },
];

export function MeseClient({ mese, riepilogo, calendario, spazioMb, rifSenzaDettaglio }: { mese: string; riepilogo: RiepilogoTarga[]; calendario: Giorno[]; spazioMb: number; rifSenzaDettaglio: number }) {
  const router = useRouter();
  const [station, setStation] = useState("TUTTE");
  const [ordine, setOrdine] = useState<{ k: keyof RiepilogoTarga; su: boolean }>({ k: "station", su: true });
  const [stato, setStato] = useState<{ fatti: number; totale: number; giorno: string } | null>(null);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  // dal numero dei totali all'elenco: «usate» mostra solo le targhe con almeno un giorno usato
  const [soloUsate, setSoloUsate] = useState(false);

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
  const stations = useMemo(() => [...new Set(riepilogo.map((r) => r.station ?? "Senza station"))].sort(), [riepilogo]);
  const perStation = useMemo(() => riepilogo.filter((r) => station === "TUTTE" || (r.station ?? "Senza station") === station), [riepilogo, station]);
  const righe = useMemo(() => {
    const f = soloUsate ? perStation.filter((r) => r.giorniUsati > 0) : perStation;
    const v = (r: RiepilogoTarga) => r[ordine.k];
    return [...f].sort((a, b) => { const x = v(a), y = v(b); const c = typeof x === "number" || typeof y === "number" ? Number(x ?? -1) - Number(y ?? -1) : String(x ?? "~").localeCompare(String(y ?? "~")); return ordine.su ? c : -c; });
  }, [perStation, soloUsate, ordine]);
  // i totali restano quelli della station scelta, anche con il filtro «usate»
  const tot = useMemo(() => ({ targhe: perStation.length, km: perStation.reduce((a, r) => a + r.km, 0), litri: perStation.reduce((a, r) => a + r.litri, 0), usati: perStation.filter((r) => r.giorniUsati > 0).length }), [perStation]);
  const apri = (usate: boolean, k?: keyof RiepilogoTarga) => { setSoloUsate(usate); if (k) setOrdine({ k, su: false }); requestAnimationFrame(() => document.getElementById("tabella-targhe")?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  const btn = "font-semibold text-ink hover:text-brand hover:underline";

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

  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <input type="month" className="input w-auto" value={mese} onChange={(e) => e.target.value && router.push(`/telematica/mese?mese=${e.target.value}`)} aria-label="Mese" />
          <button className="btn-primary" disabled={!!stato || mancanti.length === 0} onClick={() => scarica(mancanti)}>{mancanti.length ? `Scarica i ${mancanti.length} giorni che mancano` : "Mese già scaricato"}</button>
          <button className="btn-secondary" disabled={!!stato || calendario.length === 0} onClick={() => scarica(calendario.map((g) => g.giorno))}>Riscarica tutto il mese</button>
          <a className="btn-secondary" href={`/api/telematica/mese?mese=${mese}`}>Scarica Excel</a>
          {rifSenzaDettaglio > 0 && <button className="btn-secondary" disabled={!!stato || (!!rif && rif.startsWith("Scarico ora"))} onClick={dettaglioRifornimenti}>Scarica ora, luogo e coordinate di {giornate(rifSenzaDettaglio)}</button>}
        </div>
        {rif && <p className="text-sm text-slate-700">{rif}</p>}
        {stato && <p className="text-sm text-slate-700">Sto scaricando il giorno {stato.giorno.slice(8)}/{stato.giorno.slice(5, 7)} ({stato.fatti + 1} di {stato.totale}). Lascia aperta la pagina: ogni giorno richiede circa mezzo minuto.</p>}
        <div className="flex flex-wrap gap-1" aria-label="Giorni scaricati">
          {calendario.map((g) => (
            <Link key={g.giorno} href={`/telematica/giornata?${station !== "TUTTE" && station !== "Senza station" ? `station=${encodeURIComponent(station)}&` : ""}giorno=${g.giorno}`} title={`${g.definitivo ? "Scaricato" : g.scaricato ? (g.errori ? "Scaricato con errori" : "Scaricato a giornata non finita") : "Da scaricare"}: apri la giornata`}
              className={`inline-flex h-7 w-7 items-center justify-center rounded text-xs hover:ring-2 hover:ring-brand ${g.definitivo ? "bg-emerald-100 text-emerald-800" : g.scaricato ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>{Number(g.giorno.slice(8))}</Link>
          ))}
        </div>
        <p className="text-xs text-slate-500">Verde: giorno scaricato. Giallo: scaricato prima che la giornata finisse, o con errori. Grigio: da scaricare. Ogni notte il sito scarica da solo il giorno prima. Ogni casella apre la giornata di quel giorno.{spazioMb > SOGLIA_SPAZIO_MB && <> Attenzione: la telematica occupa {spazioMb.toLocaleString("it-IT")} MB su 500 disponibili nel database; il dettaglio di guide e soste si cancella da solo dopo 120 giorni, i numeri restano.</>}<Guida cosa="I giorni del mese, uno per casella: verdi quelli scaricati, gialli quelli scaricati a giornata non finita o con errori, grigi quelli ancora da scaricare. Ogni casella apre la giornata di quel giorno." da="I portali Targa e FlottaWeb: ogni notte il sito scarica da solo il giorno prima, il resto si scarica con i pulsanti qui sopra." come="Verde = giorno scaricato dopo la fine della giornata, senza errori. Giallo = scaricato prima che la giornata finisse, o con letture non riuscite. Grigio = nessuno scarico per quel giorno." perche="Se mancano dei giorni, i numeri del mese qui sotto sono incompleti." /></p>
        {avvisi.map((a) => <p key={a} className="text-sm text-amber-700">{a}</p>)}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select className="input w-auto" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Station">
          <option value="TUTTE">Tutte le station</option>
          {stations.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="text-slate-600"><button type="button" className={btn} aria-pressed={!soloUsate} onClick={() => apri(false)}>{tot.targhe}</button> targhe · <button type="button" className={btn} aria-pressed={soloUsate} onClick={() => apri(true)}>{tot.usati}</button> usate nel mese · <button type="button" className={btn} onClick={() => apri(true, "km")}>{num(tot.km)}</button> km · <button type="button" className={btn} onClick={() => apri(true, "litri")}>{num(tot.litri)}</button> litri{soloUsate && <> · <b className="text-ink">solo le usate</b> <button type="button" className="text-brand underline" onClick={() => setSoloUsate(false)}>togli il filtro</button></>}<Guida cosa="I totali delle targhe in elenco e, sotto, una riga per targa con i numeri del mese: giorni usati, km, ore di guida, fermo a motore acceso, velocità massima, rifornimenti e consumo." da="La telematica dei furgoni (portali Targa e FlottaWeb), scaricata ogni notte. La station di ogni targa viene dall'anagrafica dei veicoli del sito." come="Giorni usati = giorni con almeno 1 km. Km al giorno = km totali diviso i giorni usati. Litri = quelli dei rifornimenti visti dalla telematica. L/100 km = litri diviso km, per cento: c'è solo se ci sono sia litri sia km. Velocità massima = la più alta del mese. Tocca un numero dei totali: le targhe per l'elenco completo, le usate per le sole targhe usate nel mese, km e litri per le usate ordinate dalla più alta." perche="Per vedere quali furgoni lavorano poco, consumano troppo o restano a lungo fermi a motore acceso. La targa apre la giornata dell'ultimo giorno usato; per DER2 e GLS i rifornimenti aprono il confronto con le carte Q8 del mese." /></span>
      </div>

      {riepilogo.length === 0 ? (
        <p className="card p-4 text-sm text-slate-600">Per questo mese non c&apos;è ancora niente. Premi «Scarica i giorni che mancano».</p>
      ) : (
        <div id="tabella-targhe" className="card scroll-mt-4 overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                {COLONNE.map((c) => (
                  <th key={c.k} className={`cursor-pointer whitespace-nowrap px-3 py-2 ${c.testo ? "" : "text-right"}`} onClick={() => setOrdine((o) => ({ k: c.k, su: o.k === c.k ? !o.su : !!c.testo }))}>{c.nome}{c.aiuto && <Suggerimento etichetta={`Cosa vuol dire «${c.nome}»?`}>{c.aiuto}</Suggerimento>}{ordine.k === c.k ? (ordine.su ? " ▲" : " ▼") : ""}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {righe.map((r) => (
                <tr key={`${r.fonte}|${r.targa}`} className="border-t border-slate-100">
                  {COLONNE.map((c) => {
                    const testo = c.testo ? String(r[c.k] ?? "—") : num(r[c.k] as number | null, c.dec);
                    // targa → giornata dell'ultimo giorno usato; rifornimenti → confronto con Q8 del mese per quella targa
                    const href = c.k === "targa" && r.ultimoGiorno ? `/telematica/giornata?${r.station ? `station=${encodeURIComponent(r.station)}&` : ""}giorno=${r.ultimoGiorno}&targa=${encodeURIComponent(r.targa)}`
                      : c.k === "rifornimenti" && r.rifornimenti > 0 && (ELENCO_FLOTTE as string[]).includes(r.station ?? "") ? `/telematica/carburante?mese=${mese}&targa=${encodeURIComponent(r.targa)}` : null;
                    return <td key={c.k} className={`whitespace-nowrap px-3 py-1.5 ${c.testo ? (c.k === "targa" ? "font-medium" : "") : "text-right tabular-nums"}`}>{href ? <Link href={href} className="text-brand hover:underline">{testo}</Link> : testo}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
