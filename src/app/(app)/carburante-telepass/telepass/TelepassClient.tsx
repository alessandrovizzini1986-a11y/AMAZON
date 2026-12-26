"use client";

import { Guida } from "@/components/Guida";
import { Aggiornato } from "@/components/Aggiornato";
import { avvisa } from "@/lib/avvisi";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MESI, ordinaStation } from "@/domain/telepass/comune";
import { elaboraTelepass, NOMI_VOCI, sommaVoci, type EsitoTelepass, type VociTelepass } from "@/domain/telepass/telepass";
import { ThSpiegato } from "@/components/ThSpiegato";
import { leggiFile, PAGINA } from "@/lib/telepass/riconosci";
import { scarica } from "@/lib/presenze/excelUtil";
import { salvaTelepassRun } from "../actions";
import type { RmppSalvato, RunRiga, ZtlSalvato } from "../dati";
import { caricaRmpp, caricaZtl } from "../ztl";
import { fogliDiFile, leggiFileZtl } from "@/lib/telepass/ztl";
import { leggiRmpp, meseRmpp, riepilogoRmpp } from "@/domain/telepass/rmpp";
import { avvisoRmpp } from "./sintesi";
import { nonEFileZtl, ztlDelMese } from "@/domain/costi/fo";
import { Dropzone } from "@/components/Dropzone";
import { Griglia } from "../Griglia";
import { Storico } from "../Storico";
import { Spiega } from "@/components/Spiega";
import { Aiuto } from "@/components/Aiuto";
import { useAvvisoUscita } from "@/components/Percorso";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";
import { etichettaMese } from "@/lib/mesi";

const ELENCO = "/carburante-telepass/anagrafiche";
/** Il titolo di quella pagina: `nomeVoce` dà il nome della sezione. */
const NOME_ELENCO = "Fuel card e Telepass";
const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });

export function TelepassClient({ mappa, runs, canRun, ztl: ztlSalvato, rmpp: rmppSalvato }: { mappa: Record<string, string>; runs: RunRiga[]; canRun: boolean; ztl: ZtlSalvato | null; /** null = il sito non è riuscito a leggere i file RMPP salvati */ rmpp: RmppSalvato[] | null }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState<React.ReactNode>(null);
  const [e, setE] = useState<(EsitoTelepass & { origine: string; hash: string }) | null>(null);
  const [salvata, setSalvata] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroreSalva, setErroreSalva] = useState<string | null>(null);
  useAvvisoUscita(canRun && !!e && !salvata);
  const [ztl, setZtl] = useState(ztlSalvato);
  const [msgZtl, setMsgZtl] = useState("");
  const nMappa = Object.keys(mappa).length;
  const caricaFileZtl = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setMsgZtl("");
    try {
      const permessi = await leggiFileZtl(f);
      if (!permessi.length) { setMsgZtl(nonEFileZtl(f.name)); return; }
      await caricaZtl({ nomeFile: f.name, permessi });
      setZtl({ nome: f.name, il: new Date().toISOString(), permessi });
    } catch (x) { setMsgZtl(erroreSalvando(x)); }
  };
  const [rmpp, setRmpp] = useState(rmppSalvato ?? []);
  const [rmppLetto] = useState(rmppSalvato !== null);
  const [msgRmpp, setMsgRmpp] = useState("");
  const caricaFileRmpp = async (files: File[]) => {
    setMsgRmpp("");
    for (const f of files) {
      try {
        const letto = leggiRmpp(await fogliDiFile(f));
        if (!letto?.righe.length) { setMsgRmpp(`${f.name}: non trovo l'elenco dei pedaggi non pagati (servono le colonne N. RAPPORTO e TARGA).`); continue; }
        const mese = meseRmpp(f.name, letto.foglio);
        if (!mese) { setMsgRmpp(`${f.name}: non capisco di che mese è. Chiamalo per esempio RMPP_NOVEMBRE_26.xlsx e trascinalo di nuovo.`); continue; }
        const { righe } = await caricaRmpp({ mese, nomeFile: f.name, righe: letto.righe });
        setRmpp((x) => [{ mese, nome: f.name, il: new Date().toISOString(), righe }, ...x.filter((y) => y.mese !== mese)].sort((a, b) => b.mese.localeCompare(a.mese)));
      } catch (x) { setMsgRmpp(erroreSalvando(x)); }
    }
  };
  const meseIso = e ? `${e.anno}-${String(e.mese).padStart(2, "0")}` : null;
  const ztlMese = ztl && meseIso ? ztl.permessi.filter((x) => x.richiesta?.startsWith(meseIso)) : [];
  const rmppMese = rmpp.find((x) => x.mese === meseIso) ?? null;
  const rieRmpp = rmppMese ? riepilogoRmpp(rmppMese.righe) : null;
  // gli RMPP (pedaggi non pagati) entrano nel totale solo se il loro file c'è: se manca si dice prima, e si chiede al salvataggio
  const manca = e ? avvisoRmpp(rmppMese ? "C'È" : rmppLetto ? "MANCA" : "NON_LETTO", `${MESI[e.mese]} ${e.anno}`) : null;
  const meseDelFile = e ? `${MESI[e.mese].toLowerCase()} ${e.anno}` : "";
  const giaFatto = e ? runs.find((r) => r.anno === e.anno && r.mese === e.mese) : undefined;

  const carica = async (files: File[]) => {
    if (!files.length) return;
    setLavoro(true); setErrore(null); setE(null); setSalvata(false); setErroreSalva(null);
    try {
      const f = await leggiFile(files[0]);
      if (f.tipo !== "TELEPASS") {
        setErrore(<>{f.nome} è un {PAGINA[f.tipo].descr}: va nella pagina <Link className="font-semibold underline" href={PAGINA[f.tipo].href}>{PAGINA[f.tipo].nome}</Link>.</>);
        return;
      }
      await new Promise((r) => setTimeout(r, 0));
      setE({ ...elaboraTelepass(f.tabella, new Map(Object.entries(mappa))), origine: f.nome, hash: f.hash });
    } catch (x) {
      setErrore(erroreLeggendo(x));
    } finally {
      setLavoro(false);
    }
  };

  // il totale di ogni station diviso in pedaggi, Area C e altro; gli RMPP del mese sono pedaggi non pagati e si aggiungono ai pedaggi
  const voci: Record<string, VociTelepass> = e ? Object.fromEntries([...new Set([...Object.keys(e.voci), ...Object.keys(rieRmpp?.perStation ?? {})])].sort(ordinaStation)
    .map((st) => [st, sommaVoci([e.voci[st] ?? { pedaggi: 0, areaC: 0, altro: 0 }, { pedaggi: -(rieRmpp?.perStation[st] ?? 0), areaC: 0, altro: 0 }])])) : {};
  const totVoci = sommaVoci(Object.values(voci));

  const genera = async () => { if (e) { setLavoro(true); try { await scarica((await import("@/lib/telepass/excelTelepass")).excelTelepass(e, ztlMese, rmppMese?.righe ?? []), e.nomeFile); } finally { setLavoro(false); } } };
  const salva = async () => {
    if (!e || salvando || (manca && !confirm(manca.domanda))) return;
    setSalvando(true); setErroreSalva(null);
    try { await salvaTelepassRun({
      nomeFile: e.origine, hash: e.hash, anno: e.anno, mese: e.mese, righe: e.righe.length, fuoriMese: e.fuoriMese,
      nonMappati: e.nonMappati.length, ricondotti: e.ricondotti.length,
      // gli RMPP del mese si aggiungono ai pedaggi (negativi, chiave "RMPP"), come nei file storici
      totale: Math.round((e.totale - (rieRmpp ? Object.values(rieRmpp.perStation).reduce((a, v) => a + v, 0) : 0)) * 100) / 100,
      totali: rieRmpp ? Object.fromEntries([...new Set([...Object.keys(e.totali), ...Object.keys(rieRmpp.perStation)])].map((st) => [st, { ...(e.totali[st] ?? {}), ...(rieRmpp.perStation[st] ? { RMPP: -rieRmpp.perStation[st] } : {}) }])) : e.totali,
      anomalie: e.anomalie.map((a) => ({ ...a })),
      voci, accessiAreaC: e.accessiAreaC,
    }); } catch (x) { setErroreSalva(erroreSalvando(x)); return; } finally { setSalvando(false); }
    setSalvata(true);
    avvisa(`Telepass di ${meseDelFile} salvato`);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      {nMappa === 0 && (
        <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">L&apos;elenco dei Telepass è vuoto. Caricalo prima in <Link className="font-semibold underline" href={ELENCO}>{NOME_ELENCO}</Link>, se no il sito non sa di quale station è ogni passaggio.</p>
      )}
      {canRun && (
        <Dropzone titolo="Trascina qui il CSV Telepass" tipi={["telepass"]} aiuto="telepass.elabora" accept=".csv" lavoro={lavoro} onFiles={carica}
          testo={<>Telepass Business → Transazioni → Esporta CSV (<code>_lista_transazioni_….csv</code>). Il mese lo capisco dal file.</>} />
      )}
      {canRun && (
        <div id="ztl" className="scroll-mt-28"><Dropzone compatta titolo="File ZTL Rimini/Cesena (facoltativo)" aiuto="costi.ztl" accept=".xlsx" lavoro={false} onFiles={caricaFileZtl}
          testo={ztl ? <>Salvato: <b>{ztl.nome}</b>, {ztl.permessi.length} permessi, caricato <Aggiornato il={ztl.il} prefisso="" />. Quelli chiesti nel mese vanno nell&apos;Excel. Ne trascini uno nuovo? Vale quello.</> : <><code>TARGHE_ZTL_RIMINI_CESENA.xlsx</code>. Si carica una volta e resta salvato: i permessi chiesti nel mese vanno nell&apos;Excel.</>} /></div>
      )}
      {msgZtl && <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">{msgZtl}</p>}
      {canRun && (
        <Dropzone compatta titolo="File RMPP del mese (facoltativo)" tipi={["rmpp"]} aiuto="telepass.rmpp" accept=".xlsx" lavoro={false} onFiles={caricaFileRmpp}
          testo={<>I pedaggi non pagati del mese: <code>RMPP_NOVEMBRE_26.xlsx</code>, anche più mesi insieme. Se un mese c&apos;è già, vale il file nuovo. {rmpp.length ? <>Salvati: {rmpp.slice(0, 6).map((x) => `${etichettaMese(x.mese)} (${x.righe.length})`).join(", ")}{rmpp.length > 6 ? "…" : ""}.</> : rmppLetto ? "Nessun mese salvato." : "Non riesco a leggere i mesi salvati: ricarica la pagina."}</>} />
      )}
      {msgRmpp && <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">{msgRmpp}</p>}
      {errore && <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">{errore}</p>}

      {e && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi l="Mese" v={`${MESI[e.mese]} ${e.anno}`} guida={{ cosa: "Il mese del file caricato.", da: "il file Telepass del mese", perche: "Per controllare di aver caricato il file del mese giusto prima di salvare." }} />
            <Kpi k="telepass.transazioni" l="Passaggi" v={e.righe.length.toLocaleString("it-IT", { useGrouping: "always" })} />
            <Kpi k="telepass.totale" l="Totale €" v={eur(e.totale)} />
            <Kpi k="telepass.nonMappati" l="Telepass senza station" v={String(e.nonMappati.length)} rosso={e.nonMappati.length > 0} />
            <Kpi k="telepass.ricondotti" l="Telepass contati su GLS" v={String(e.ricondotti.length)} giallo={e.ricondotti.length > 0} />
          </section>

          {(e.nonMappati.length > 0 || e.ricondotti.length > 0 || e.fuoriMese > 0) && (
            <section className="card border-warn p-4 md:p-5">
              <h2 className="mb-1 text-[19px] font-semibold">Da guardare prima di salvare<Guida cosa={"I Telepass del file di cui il sito non sa bene la station, con il numero di passaggi."} da={`il file Telepass del mese, confrontato con l'elenco dei Telepass in ${NOME_ELENCO}`} perche={"Finché restano, quei pedaggi non sono sulla station giusta."} /></h2>
              <p className="mb-3 text-sm text-ink-muted">Correggi la station in <Link className="font-semibold text-brand" href={ELENCO}>{NOME_ELENCO}</Link>, poi trascina di nuovo qui il file.</p>
              <table className="table-base text-sm">
                <thead><tr><th>Cosa</th><th>Telepass</th><th>Passaggi</th><th>Nota</th></tr></thead>
                <tbody>{e.anomalie.map((a, i) => <tr key={i}><td>{a.tipo}</td><td className="font-mono">{a.chiave}</td><td>{a.n}</td><td className="text-ink-muted">{a.nota}{e.ricondotti.find((r) => r.codice === a.chiave) ? ` · ${eur(e.ricondotti.find((r) => r.codice === a.chiave)!.importo)} €` : ""}</td></tr>)}</tbody>
              </table>
            </section>
          )}

          <section className="card p-4 md:p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="mr-auto text-[19px] font-semibold">Quanto ha speso ogni station, settimana per settimana<Guida cosa={"La spesa Telepass del mese per station e per settimana."} da={`il file Telepass del mese; di quale station è ogni Telepass lo dice ${NOME_ELENCO}`} come={"Somma degli importi. Le settimane sono quelle di Excel, che iniziano la domenica."} perche={"Sono gli stessi numeri dell'Excel e quelli che il sito usa come costo dei pedaggi."} /></h2>
              {canRun && <button type="button" className="btn-primary h-10" disabled={salvata || salvando} onClick={salva}>{salvata ? "Salvato ✓" : salvando ? "Salvo…" : `Salva il Telepass di ${MESI[e.mese].toLowerCase()}`}</button>}
              <button type="button" className="btn-secondary h-10" disabled={lavoro} onClick={genera}>Scarica in Excel</button> <Aiuto k="telepass.excel" />
            </div>
            {erroreSalva && <p className="mb-2 rounded-control bg-warn-soft px-4 py-3 text-sm text-warn" role="alert">{erroreSalva}</p>}
            {canRun && !salvata && manca && <p className="mb-2 text-sm text-warn">{manca.riga}</p>}
            {giaFatto && !salvata && <p className="mb-2 text-sm text-warn">{MESI[e.mese]} {e.anno} è già salvato dal {new Date(giaFatto.eseguitoIl).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })} ({giaFatto.eseguitoDa}). Se salvi, vale questo.</p>}
            <Griglia titolo="Station" settimane={e.settimane} stazioni={e.stazioni} totali={e.totali} perStation={e.perStation} totale={e.totale} />
            <p className="mt-2 text-xs text-ink-faint">Nell&apos;Excel ci sono anche i pedaggi non pagati e i permessi ZTL. RMPP: {!rmppMese ? (rmppLetto ? "vuoto, manca il file del mese" : "vuoto, non riesco a leggere i file salvati: ricarica la pagina") : `${rmppMese.righe.length} rapporti = ${eur(rieRmpp!.totale)} € (${Object.entries(rieRmpp!.perStation).map(([st, v]) => `${st} ${eur(v)}`).join(", ")})`}.{rieRmpp && rieRmpp.senzaStation.length > 0 && <b className="text-warn"> {rieRmpp.senzaStation.length} RMPP senza station ({[...new Set(rieRmpp.senzaStation.map((x) => x.targa))].join(", ")}): non sono nel totale. Correggi la colonna DS nel file e ricaricalo.</b>}{rieRmpp && rieRmpp.doppi.length > 0 && <b className="text-warn"> RMPP scritti due volte: {rieRmpp.doppi.join(", ")}.</b>} ZTL: {!ztl ? "vuoto, manca il file" : ztlMese.length ? `${ztlMese.length} permessi chiesti nel mese = ${eur(ztlDelMese(ztlMese, meseIso!).importo)} € su DER2` : `nessun permesso chiesto in questo mese in ${ztl.nome}`}.</p>
          </section>

          <section className="card overflow-x-auto p-4 md:p-5">
            <h2 className="mb-1 text-[19px] font-semibold">Pedaggi, Area C e altro per station<Guida cosa={"Il totale del mese di ogni station diviso in tre voci: pedaggi autostradali, accessi all'Area C di Milano, altro (parcheggi convenzionati, traghetti)."} da={"il file Telepass del mese: la colonna Movimento dice di che voce è ogni riga; gli accessi Area C sono quelli pagati con la targa. Gli RMPP del mese, pedaggi non pagati, si aggiungono ai pedaggi."} come={"Somma degli importi di ogni voce. Area C: ogni accesso vale 7,50 € e va a DLO4 (regola del 3/11/2026). Pedaggi + Area C + altro = totale della station."} perche={"Per sapere quanto costa l'Area C mese per mese senza aspettare la contabilità. Quando salvi, il sito tiene anche l'elenco degli accessi Area C (giorno e targa: si paga una volta al giorno)."} /></h2>
            <p className="mb-3 text-sm text-ink-muted">{e.accessiAreaC.length} accessi Area C nel file{e.areaC.importiCorretti ? `, di cui ${e.areaC.importiCorretti} con un importo diverso da 7,50 € portato a 7,50 €` : ""}.</p>
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="La station a cui va il costo, dall'elenco dei Telepass.">Station</ThSpiegato>
                <ThSpiegato cosa="Pedaggi autostradali del mese, con gli RMPP." come="Somma delle transazioni con Movimento «Pedaggio» più gli RMPP del mese." da="file Telepass e file RMPP">{NOMI_VOCI.pedaggi} €</ThSpiegato>
                <ThSpiegato cosa="Accessi all'Area C di Milano." come="Numero di accessi × 7,50 €." da="file Telepass, righe pagate con la targa">{NOMI_VOCI.areaC} €</ThSpiegato>
                <ThSpiegato cosa="Le altre transazioni: parcheggi convenzionati, traghetti." come="Somma delle transazioni che non sono pedaggi né Area C." da="file Telepass">{NOMI_VOCI.altro} €</ThSpiegato>
                <ThSpiegato cosa="Il costo Telepass della station nel mese." come="Pedaggi + Area C + altro." da="file Telepass e file RMPP">Totale €</ThSpiegato>
              </tr></thead>
              <tbody>
                {Object.entries(voci).map(([st, v]) => (
                  <tr key={st}><td className="font-semibold">{st}</td><td className="font-mono">{eur(v.pedaggi)}</td><td className="font-mono">{v.areaC ? eur(v.areaC) : "—"}</td><td className="font-mono">{v.altro ? eur(v.altro) : "—"}</td><td className="font-mono font-semibold">{eur(v.pedaggi + v.areaC + v.altro)}</td></tr>
                ))}
                <tr className="font-semibold"><td>Totale</td><td className="font-mono">{eur(totVoci.pedaggi)}</td><td className="font-mono">{eur(totVoci.areaC)}</td><td className="font-mono">{eur(totVoci.altro)}</td><td className="font-mono">{eur(totVoci.pedaggi + totVoci.areaC + totVoci.altro)}</td></tr>
              </tbody>
            </table>
          </section>
        </>
      )}

      <Storico runs={runs} etichettaRighe="Passaggi" />
    </div>
  );
}

function Kpi({ l, v, rosso, giallo, k, guida }: { l: string; v: string; rosso?: boolean; giallo?: boolean; k?: string; guida?: { cosa: string; da: string; come?: string; perche?: string } }) {
  return (
    <div className={`card p-4 ${rosso ? "border-danger bg-danger-soft" : giallo ? "border-warn bg-warn-soft" : ""}`}>
      <div className="text-xs font-medium text-ink-muted">{l}{k && <Spiega k={k} />}{guida && <Guida {...guida} />}</div>
      <div className={`text-2xl font-bold ${rosso ? "text-danger" : giallo ? "text-warn" : ""}`}>{v}</div>
    </div>
  );
}
