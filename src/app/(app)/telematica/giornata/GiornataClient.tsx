"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Guida } from "@/components/Guida";
import { durataMin, oreMinuti, piuGiorni } from "@/domain/telematica";
import type { Giornata, RigaGiornata } from "@/lib/telematica/giornata";
import type { PrevisteGiorno } from "@/domain/forecast/previsteGiorno";
import type { FlexRow } from "@/domain/presenze/flex";
import { tuttiIFile } from "@/lib/presenze/archivioLocale";
import { SOGLIA_PACCHI } from "@/domain/presenze/regole";
import { segnaLuogoTelematica } from "../actions";
import { quante, sommaDi } from "@/domain/righeTotale";

const data = (g: string) => new Date(`${g}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const n0 = (x: number) => Math.round(x).toLocaleString("it-IT");
/** sopra questa soglia di pacchi il driver ha fatto una rotta: la stessa costante del controllo presenze */
const PACCHI_ROTTA = SOGLIA_PACCHI;
type Filtro = "TUTTI" | "AVVISI" | "USATI" | "FERMI";

/** mesi dei CSV Amazon già chiesti al sito in questa sessione, con l'ora: cambiando giorno non si richiede ogni volta */
const sincronizzati = new Map<string, number>();

/** targa scritta in modo uniforme per il confronto (maiuscole, senza spazi) */
const uniforme = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function GiornataClient({ dati, previste, stations, oggi, evidenzia = null }: { dati: Giornata; previste: PrevisteGiorno | null; stations: string[]; oggi: string; evidenzia?: string | null }) {
  const router = useRouter();
  // arrivando da un altro elenco (?targa=…) quel furgone è evidenziato, aperto e portato in vista
  const scelta = evidenzia ? dati.righe.find((r) => uniforme(r.targa) === uniforme(evidenzia)) ?? null : null;
  const [aperta, setAperta] = useState<string | null>(scelta?.targa ?? null);
  const [filtro, setFiltro] = useState<Filtro>(scelta && scelta.km < 1 ? "TUTTI" : "USATI");
  const sceltaTarga = scelta?.targa ?? null;
  useEffect(() => {
    if (!sceltaTarga) return;
    const t = setTimeout(() => document.getElementById(`furgone-${sceltaTarga}`)?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 100);
    return () => clearTimeout(t);
  }, [sceltaTarga]);
  const [amazon, setAmazon] = useState<FlexRow[] | null>(null);
  const vai = (station: string, giorno: string) => router.push(`/telematica/giornata?station=${station}&giorno=${giorno}`);

  // le rotte Amazon stanno nell'archivio del browser (i CSV "Addetti alla consegna"), che prende dal sito quelli caricati da altri PC
  useEffect(() => {
    let vivo = true;
    setAmazon(null);
    (async () => {
      try {
        // dal sito servono solo i CSV Amazon del mese di questo giorno: tracking e Zucchetti qui non si usano
        // (scaricarli tutti blocca la pagina, soprattutto sul telefono con l'archivio vuoto). Al massimo una volta al minuto per mese.
        const mese = dati.giorno.slice(0, 7);
        if (Date.now() - (sincronizzati.get(mese) ?? 0) > 60_000) {
          // il codice della sincronizzazione (lettura dei file, papaparse) si carica qui, dopo il primo disegno della pagina
          const { sincronizzaCondivisi } = await import("@/lib/presenze/condivisi");
          await sincronizzaCondivisi({ solo: { kind: "FLEX", mesi: [mese] } });
          sincronizzati.set(mese, Date.now());
        }
        const per = new Map<string, FlexRow>();
        for (const f of (await tuttiIFile()).filter((x) => x.kind === "FLEX").sort((a, b) => a.caricatoIl.localeCompare(b.caricatoIl))) for (const r of f.flexRows ?? []) if (r.station === dati.station && r.data === dati.giorno) per.set(r.driverId, r);
        // senza CSV per quel giorno: i pacchi del portale Amazon (Amazon → Rotte fatte)
        if (!per.size) { const { righeAmazonPortaleGiorno } = await import("@/app/(app)/presenze/portaleAmazon"); for (const r of await righeAmazonPortaleGiorno(dati.station, dati.giorno)) per.set(r.driverId, r); }
        if (vivo) setAmazon([...per.values()].sort((a, b) => b.pacchi - a.pacchi));
      } catch { if (vivo) setAmazon([]); }
    })();
    return () => { vivo = false; };
  }, [dati.station, dati.giorno]);

  const usati = dati.righe.filter((r) => r.km >= 1), conAvvisi = dati.righe.filter((r) => r.avvisi.some((a) => !a.info));
  const noti = new Set([...dati.basi, ...dati.luoghi.map((l) => l.luogo)]);
  const segna = async (luogo: string, tipo: "PARCHEGGIO" | "OFFICINA" | "CASA" | "NESSUNO") => {
    let nota: string | undefined;
    if (tipo === "CASA") { const n = window.prompt("Chi abita lì? (nome del driver, facoltativo)"); if (n === null) return; nota = n; }
    await segnaLuogoTelematica({ station: dati.station, luogo, tipo, nota }); router.refresh();
  };
  const righe = useMemo(() => {
    const f = filtro === "AVVISI" ? dati.righe.filter((r) => r.avvisi.some((a) => !a.info)) : filtro === "USATI" ? dati.righe.filter((r) => r.km >= 1) : filtro === "FERMI" ? dati.righe.filter((r) => r.km < 1) : dati.righe;
    const gravi = (r: RigaGiornata) => r.avvisi.filter((a) => !a.info).length;
    return [...f].sort((a, b) => gravi(b) - gravi(a) || (a.partenza ?? "99").localeCompare(b.partenza ?? "99") || a.targa.localeCompare(b.targa));
  }, [dati.righe, filtro]);
  const rotte = amazon?.filter((r) => r.pacchi > PACCHI_ROTTA) ?? [];
  const km = usati.reduce((a, r) => a + r.km, 0);

  // dal numero al dettaglio: «filtra» mette il filtro della tabella dei furgoni e ci porta; «vai» porta a un'altra sezione della pagina
  const Dato = ({ titolo, valore, nota, guida, filtra, vai: verso }: { titolo: string; valore: string; nota?: string; guida?: { cosa: string; da: string; come?: string; perche?: string }; filtra?: Filtro; vai?: string }) => (
    <div className="card p-3"><div className="text-xs text-slate-500">{titolo}{guida && <Guida {...guida} />}</div>
      {filtra || verso
        ? <button type="button" className="text-xl font-semibold tabular-nums hover:underline" aria-label={`${titolo}: ${valore}. Apri il dettaglio`} onClick={() => { if (filtra) setFiltro(filtra); document.getElementById(verso ?? "tabella-furgoni")?.scrollIntoView({ behavior: "smooth" }); }}>{valore}</button>
        : <div className="text-xl font-semibold tabular-nums">{valore}</div>}
      {nota && <div className="text-xs text-slate-500">{nota}</div>}</div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select className="input w-auto" value={dati.station} onChange={(e) => vai(e.target.value, dati.giorno)} aria-label="Station">{stations.map((s) => <option key={s}>{s}</option>)}</select>
        <button className="btn-secondary" onClick={() => vai(dati.station, piuGiorni(dati.giorno, -1))} aria-label="Giorno prima">←</button>
        <input type="date" className="input w-auto" value={dati.giorno} max={oggi} onChange={(e) => e.target.value && vai(dati.station, e.target.value)} aria-label="Giorno" />
        <button className="btn-secondary" disabled={dati.giorno >= oggi} onClick={() => vai(dati.station, piuGiorni(dati.giorno, 1))} aria-label="Giorno dopo">→</button>
        <span className="font-medium capitalize">{data(dati.giorno)}</span>
      </div>

      {!dati.scaricato ? (
        <p className="card p-4 text-sm text-slate-700">Questo giorno non è ancora stato scaricato dai portali. Vai in <a className="underline" href={`/telematica/mese?mese=${dati.giorno.slice(0, 7)}`}>Furgoni: il mese</a> e premi «Scarica i giorni che mancano».</p>
      ) : (
        <>
          {!dati.definitivo && <p className="text-sm text-amber-700">Giorno scaricato prima che finisse: i dati possono essere parziali.</p>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Dato filtra="USATI" titolo="Furgoni usati" valore={`${usati.length} su ${dati.conTelematica}`} nota={`con telematica; in flotta ${dati.inFlotta}`} guida={{ cosa: `Quanti furgoni di ${dati.station} si sono mossi in questo giorno, sul totale di quelli con la telematica.`, da: "La telematica dei furgoni (portali Targa e FlottaWeb), scaricata ogni notte. I furgoni in flotta vengono dall'anagrafica dei veicoli del sito.", come: "Un furgone è usato se ha fatto almeno 1 km. «Con telematica» sono i furgoni non dismessi della station di cui i portali hanno dato i dati del giorno.", perche: "Da confrontare con i driver che hanno fatto una rotta: se i numeri sono lontani c'è qualcosa da capire." }} />
            <Dato filtra="USATI" titolo="Km del giorno" valore={n0(km)} nota={usati.length ? `${n0(km / usati.length)} a furgone` : undefined} guida={{ cosa: "I km fatti in tutto dai furgoni usati, e la media a furgone.", da: "La telematica dei furgoni (portali Targa e FlottaWeb), scaricata ogni notte.", come: "Somma dei km dei furgoni che hanno fatto almeno 1 km; la media è il totale diviso il numero di furgoni usati. Tocca il numero per la tabella dei furgoni usati, con i km di ognuno.", perche: "Per vedere quanto ha girato la station in un giorno." }} />
            <Dato vai="rotte-amazon" titolo="Driver con una rotta, dai pacchi" valore={amazon === null ? "…" : amazon.length ? String(rotte.length) : "—"} nota={amazon?.length === 0 ? "CSV del giorno non in archivio" : `driver con più di ${PACCHI_ROTTA} pacchi`} guida={{ cosa: "Quanti driver hanno fatto una rotta in questo giorno. Sono driver, non rotte: si ricavano dai pacchi consegnati.", da: "I file «Addetti alla consegna» di Amazon caricati in Presenze Amazon.", come: `Conta i driver con più di ${PACCHI_ROTTA} pacchi, la stessa soglia del controllo delle presenze. Chi ne ha meno ha fatto un rescue o un affiancamento. Tocca il numero per l'elenco dei driver del giorno con i pacchi.`, perche: "Da confrontare con i furgoni usati." }} />
            <Dato filtra="USATI" titolo="Rotte previste" valore={previste === null ? "—" : String(previste.rotte)} nota={previste === null ? "nessun forecast per questo giorno" : previste.conFurgone === previste.rotte ? "dal forecast di Amazon" : `${previste.conFurgone} con il furgone, le altre in cargo bike`} guida={{ cosa: "Le rotte che Amazon aveva previsto per questa station in questo giorno.", da: "I file di forecast caricati nel sito: vale il più nuovo che arriva a questo giorno.", come: "Lo stesso conto di «Come va» e «Rotte fatte»: next day, più il same day del mattino, più il più grande dei due giri del pomeriggio. Un giorno che il forecast copre ma non riporta (un festivo) vale zero. Le rotte in cargo bike non usano un furgone: quando ci sono, sotto c'è quante ne restano da confrontare con i furgoni usati.", perche: "Per vedere se le rotte fatte e i furgoni usati sono in linea con il previsto. Tocca il numero per la tabella dei furgoni usati." }} />
            <Dato filtra="AVVISI" titolo="Furgoni da guardare" valore={String(conAvvisi.length)} nota={`${conAvvisi.reduce((a, r) => a + r.avvisi.filter((x) => !x.info).length, 0)} segnalazioni`} guida={{ cosa: "Quanti furgoni hanno almeno una segnalazione, e quante segnalazioni ci sono in tutto.", da: "La telematica dei furgoni (portali Targa e FlottaWeb), scaricata ogni notte. I posti (base, officine, case) vengono dai posti conosciuti della station, dalle case dei lavoratori e dall'elenco delle officine.", come: "Si segnala il furgone che la sera non è alla base o è a casa di un driver, che non parte dalla base, che riparte dopo il rientro, che supera i 140 km/h, che fa quasi il doppio dei km tipici del giorno, che si muove dopo le 22 o prima delle 4, che resta fermo a motore acceso per un'ora o più. Il furgone in officina non conta.", perche: "Sono i furgoni da controllare per primi." }} />
          </div>
          {dati.conTelematica < dati.inFlotta && <p className="text-xs text-slate-500">Solo {dati.conTelematica} dei {dati.inFlotta} furgoni di {dati.station} hanno la telematica: i furgoni usati qui sotto non sono tutti quelli usciti, quindi il confronto con le rotte è indicativo.</p>}
          {evidenzia && (scelta
            ? <p className="text-sm text-slate-700">Evidenziato il furgone <b>{scelta.targa}</b>: il dettaglio della giornata è già aperto.</p>
            : <p className="text-sm text-amber-700">Il furgone {evidenzia} non compare tra quelli con telematica di {dati.station} in questo giorno.</p>)}
          {dati.basi.length > 0 && <p className="text-xs text-slate-500">Base di {dati.station} (ricavata da dove partono i furgoni nel mese): {dati.basi.join(" · ")}.</p>}

          <div id="tabella-furgoni" className="flex scroll-mt-28 flex-wrap gap-2 text-sm">
            {([["USATI", `Usati (${usati.length})`], ["AVVISI", `Da guardare (${conAvvisi.length})`], ["FERMI", `Fermi (${dati.righe.length - usati.length})`], ["TUTTI", `Tutti (${dati.righe.length})`]] as [Filtro, string][]).map(([k, nome]) => (
              <button key={k} className={filtro === k ? "btn-primary" : "btn-secondary"} onClick={() => setFiltro(k)}>{nome}</button>
            ))}
            <span className="self-center"><Guida cosa="La tabella qui sotto: una riga per furgone con partenza, rientro, tempo fuori, km, soste, velocità massima, rifornimenti e segnalazioni. Toccando la riga si apre il dettaglio di guide e soste." da="La telematica dei furgoni (portali Targa e FlottaWeb), scaricata ogni notte." come="Partenza e rientro sono l'inizio della prima guida e la fine dell'ultima. Le soste contate durano almeno 3 minuti e stanno tra la partenza e il rientro. In cima i furgoni con più segnalazioni, poi per ora di partenza." perche="Per ricostruire la giornata di ogni furgone." /></span>
          </div>

          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500">
                <th className="px-3 py-2">Targa</th><th className="px-2 py-2">Partenza</th><th className="px-2 py-2">Rientro</th><th className="px-2 py-2 text-right">Fuori</th><th className="px-2 py-2 text-right">Km</th><th className="px-2 py-2 text-right">Soste</th><th className="px-2 py-2">Sosta più lunga</th><th className="px-2 py-2 text-right">Vel. max</th><th className="px-2 py-2 text-right">Rifornimento</th><th className="px-2 py-2">Da guardare</th>
              </tr></thead>
              <tbody>
                {righe.map((r) => (
                  <Fragment key={r.targa}>
                    <tr id={`furgone-${r.targa}`} className={`cursor-pointer scroll-mt-28 border-t border-slate-100 align-top ${r.targa === sceltaTarga ? "bg-amber-50" : "hover:bg-slate-50"}`} onClick={() => setAperta(aperta === r.targa ? null : r.targa)}>
                      <td className={`whitespace-nowrap px-3 py-1.5 font-medium ${r.targa === sceltaTarga ? "border-l-4 border-l-amber-500" : ""}`}>{aperta === r.targa ? "▾" : "▸"} {r.targa}</td>
                      <td className="px-2 py-1.5 tabular-nums">{r.partenza ?? "—"}</td>
                      <td className="px-2 py-1.5 tabular-nums">{r.rientro ?? "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{r.partenza ? oreMinuti(r.fuoriMin) : "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.km >= 1 ? n0(r.km) : "0"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{r.soste ? `${r.soste} · ${oreMinuti(r.sosteMin)}` : "—"}</td>
                      <td className="px-2 py-1.5">{r.sostaLunga ? <>{oreMinuti(r.sostaLunga.min)} <span className="text-slate-500">alle {r.sostaLunga.da}</span></> : "—"}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.velMax ?? "—"}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{r.rifornimenti ? `${r.litri.toLocaleString("it-IT")} l` : "—"}</td>
                      <td className="px-2 py-1.5">{r.avvisi.length ? <ul className="flex flex-col gap-0.5">{r.avvisi.map((a) => <li key={a.codice} className={a.info ? "text-slate-600" : "text-amber-800"}>{a.testo}</li>)}</ul> : r.km >= 1 ? <span className="text-emerald-700">Niente</span> : <span className="text-slate-400">Fermo</span>}</td>
                    </tr>
                    {aperta === r.targa && <tr className={`border-t border-slate-100 ${r.targa === sceltaTarga ? "bg-amber-50" : "bg-slate-50"}`}><td colSpan={10} className={`px-3 py-3 ${r.targa === sceltaTarga ? "border-l-4 border-l-amber-500" : ""}`}><Dettaglio r={r} noti={noti} segna={segna} /></td></tr>}
                  </Fragment>
                ))}
                {righe.length === 0 && <tr><td colSpan={10} className="px-3 py-4 text-slate-500">Nessun furgone in questo elenco.</td></tr>}
              </tbody>
              {righe.length > 0 && (() => { const soste = sommaDi(righe, (r) => r.soste), litri = sommaDi(righe, (r) => (r.rifornimenti ? r.litri : 0)), vel = Math.max(0, ...righe.map((r) => r.velMax ?? 0)), segn = sommaDi(righe, (r) => r.avvisi.filter((a) => !a.info).length); return (
                <tfoot><tr className="border-t border-slate-200 font-semibold">
                  <td className="whitespace-nowrap px-3 py-1.5">Totale</td><td className="px-2 py-1.5" colSpan={2}>{quante(righe.length, "furgone", "furgoni")}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{oreMinuti(sommaDi(righe, (r) => (r.partenza ? r.fuoriMin : 0)))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{n0(sommaDi(righe, (r) => (r.km >= 1 ? r.km : 0)))}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{soste ? `${soste} · ${oreMinuti(sommaDi(righe, (r) => (r.soste ? r.sosteMin : 0)))}` : "—"}</td>
                  <td className="px-2 py-1.5"></td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{vel ? `la più alta ${vel}` : "—"}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{litri ? `${litri.toLocaleString("it-IT", { maximumFractionDigits: 2 })} l` : "—"}</td>
                  <td className="px-2 py-1.5">{quante(segn, "segnalazione", "segnalazioni")}</td>
                </tr></tfoot>); })()}
            </table>
          </div>

          {dati.luoghi.length > 0 && (
            <section className="card flex flex-col gap-2 p-4">
              <h2 className="text-base font-semibold">Posti conosciuti di {dati.station}<Guida cosa="I posti segnati a mano per questa station: parcheggi, officine e case dei driver." da="Li segni tu dal dettaglio di un furgone, rispondendo alla domanda «Conosci questo posto?»." perche="Servono alle segnalazioni: un parcheggio vale come base, l'officina non è un'anomalia, la casa di un driver resta segnalata con il nome." /></h2>
              <p className="text-sm text-slate-600">Un furgone fermo per la notte in un parcheggio non viene segnalato; in officina compare come «in officina»; a casa di un driver resta segnalato, con il nome.</p>
              <ul className="flex flex-col gap-1 text-sm">
                {dati.luoghi.map((l) => <li key={l.luogo} className="flex flex-wrap items-center gap-2"><span className="w-28 text-slate-500">{l.tipo === "OFFICINA" ? "Officina" : l.tipo === "CASA" ? "Casa di un driver" : "Parcheggio"}</span><span>{l.luogo}{l.nota ? ` · ${l.nota}` : ""}</span><button className="text-xs text-slate-500 underline" onClick={() => segna(l.luogo, "NESSUNO")}>togli</button></li>)}
              </ul>
            </section>
          )}

          <section id="rotte-amazon" className="card flex scroll-mt-28 flex-col gap-2 p-4">
            <h2 className="text-base font-semibold">Rotte Amazon del giorno<Guida cosa={`I driver di ${dati.station} in questo giorno, ognuno con i suoi pacchi.`} da="I file «Addetti alla consegna» di Amazon caricati in Presenze Amazon." come={`Un driver con più di ${PACCHI_ROTTA} pacchi ha fatto una rotta (stessa soglia del controllo delle presenze); con meno, un rescue o un affiancamento. Se un driver è in più file vale l'ultimo caricato.`} perche="Per confrontare il numero di rotte con i furgoni usati: i portali di telematica non dicono chi guidava quale furgone." /></h2>
            {amazon === null ? <p className="text-sm text-slate-500">Leggo l&apos;archivio…</p> : amazon.length === 0 ? (
              <p className="text-sm text-slate-600">Nell&apos;archivio non c&apos;è il CSV «Addetti alla consegna» di {dati.station} per questo giorno. Caricalo da Presenze Amazon e ricompare qui.</p>
            ) : (
              <>
                <p className="text-sm text-slate-600">{rotte.length} driver con una rotta, {amazon.length - rotte.length} con pochi pacchi (rescue o affiancamento). I portali di telematica non dicono chi guidava quale furgone: l&apos;elenco serve per confrontare i numeri.</p>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">{amazon.map((d) => <span key={d.driverId} className={d.pacchi > PACCHI_ROTTA ? "" : "text-slate-500"}>{d.nome} · {d.pacchi} pacchi</span>)}</div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Dettaglio({ r, noti, segna }: { r: RigaGiornata; noti: Set<string>; segna: (luogo: string, tipo: "PARCHEGGIO" | "OFFICINA" | "CASA") => void }) {
  const ignoti = [...new Set([r.finisceA, r.parteDa].filter((l): l is string => !!l && !noti.has(l)))];
  if (!r.tappe.length) return <p className="text-sm text-slate-600">Per questo furgone il portale non dà il dettaglio di guide e soste{r.km >= 1 ? "" : ": è rimasto fermo"}.</p>;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-slate-700">
        <span>Guida: <b>{oreMinuti(r.guidaMin)}</b></span><span>Fermo a motore acceso: <b>{oreMinuti(r.fermoAccesoMin)}</b></span>

        {r.parteDa && <span>Parte da: <b>{r.parteDa}</b></span>}{r.finisceA && <span>La sera è in: <b>{r.finisceA}</b></span>}
      </div>
      {r.rifornimenti > 0 && (
        <div className="text-slate-700">
          <b>Rifornimenti rilevati: {r.litri.toLocaleString("it-IT")} litri</b>
          {r.rifDett?.length ? (
            <ul className="mt-0.5 flex flex-col">{r.rifDett.map((x, i) => <li key={i}><span className="tabular-nums">{x.ora || "ora non rilevata"}</span> · {x.litri.toLocaleString("it-IT")} litri{x.dove ? <span className="text-slate-500"> · {x.dove}</span> : null}</li>)}</ul>
          ) : <span className="text-slate-500"> — ora e posto non ancora scaricati: vai in «Furgoni: il mese» e premi «Scarica ora, luogo e coordinate di … giornate con rifornimenti».</span>}
        </div>
      )}
      {ignoti.map((l) => (
        <div key={l} className="flex flex-wrap items-center gap-2 text-slate-700">
          <span>Conosci <b>{l}</b>?</span>
          <button className="btn-secondary py-0.5 px-2 text-xs" onClick={() => segna(l, "PARCHEGGIO")}>È un nostro parcheggio</button>
          <button className="btn-secondary py-0.5 px-2 text-xs" onClick={() => segna(l, "OFFICINA")}>È un&apos;officina</button>
          <button className="btn-secondary py-0.5 px-2 text-xs" onClick={() => segna(l, "CASA")}>È casa di un driver</button>
        </div>
      ))}
      <ol className="flex flex-col">
        {r.tappe.map((t, i) => (
          <li key={i} className="flex gap-3 border-l-2 py-0.5 pl-3" style={{ borderColor: t.t === "G" ? "#059669" : "#cbd5e1" }}>
            <span className="w-24 shrink-0 tabular-nums text-slate-600">{t.da}–{t.a}</span>
            <span className={t.t === "G" ? "font-medium" : "text-slate-600"}>{t.t === "G" ? `Guida, ${t.km.toLocaleString("it-IT")} km` : `Fermo ${oreMinuti(durataMin(t))}`}{t.dove ? <span className="font-normal text-slate-500"> · {t.t === "G" ? "arriva in " : ""}{t.dove}</span> : null}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
