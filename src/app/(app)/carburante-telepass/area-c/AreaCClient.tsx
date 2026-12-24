"use client";

import { Guida } from "@/components/Guida";
import { Aggiornato } from "@/components/Aggiornato";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { csvAreaC, leggiAreaC, TITOLI, titoloVoce, type ControlloAreaC, type TipoVoce } from "@/domain/telepass/areaC";
import { Dropzone } from "@/components/Dropzone";
import { Esplodi } from "@/components/Esplodi";
import { caricaAreaC } from "./actions";

const giorno = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");
const data = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Rome" });
const TIPI: TipoVoce[] = ["RESTITUITO_ATTIVA", "FLOTTA_SPENTA", "SENZA_DISPOSITIVO", "SCONOSCIUTA_ATTIVA"];
const GUIDA_DA = "lo scarico Area C del portale Telepass, confrontato con i mezzi del sito";
const GUIDA_TIPO: Record<TipoVoce, { cosa: string; perche: string }> = {
  RESTITUITO_ATTIVA: { cosa: "Le targhe di mezzi già restituiti che nello scarico hanno ancora l'Area C attiva.", perche: "Togliendole si libera un posto sul dispositivo per un mezzo che ne è senza." },
  FLOTTA_SPENTA: { cosa: "I mezzi in flotta, delle station che entrano in Area C, con la targa su un dispositivo ma con l'Area C non attiva.", perche: "Senza Area C attiva l'ingresso diventa una multa." },
  SENZA_DISPOSITIVO: { cosa: "I mezzi in flotta, delle station che entrano in Area C, la cui targa non c'è nello scarico di Telepass.", perche: "Questi mezzi non hanno l'Area C: va attivata su un dispositivo che ha posto." },
  SCONOSCIUTA_ATTIVA: { cosa: "Le targhe con l'Area C attiva che non corrispondono a nessun mezzo del sito.", perche: "Bisogna capire di chi sono: auto della sede o mezzi mai inseriti nel sito." },
};
const COLORE: Record<TipoVoce, string> = { RESTITUITO_ATTIVA: "text-red-700", FLOTTA_SPENTA: "text-amber-800", SENZA_DISPOSITIVO: "text-amber-800", SCONOSCIUTA_ATTIVA: "text-ink" };

/**
 * Il caricamento dello scarico: una riga in fondo alla pagina (titolare 18/12/2026: il caricamento non sta in mezzo).
 * Il file si salva subito, senza anteprima: l'esito si legge qui e i numeri in testa si aggiornano da soli.
 */
export function CaricaAreaC() {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);
  // la zona sta in fondo: lettura, errore ed esito si portano in vista da soli (anche con il file arrivato da un'altra pagina)
  const zona = useRef<HTMLElement>(null);
  const daVedere = lavoro || !!errore || !!fatto;
  useEffect(() => { if (daVedere) zona.current?.scrollIntoView({ block: "nearest" }); }, [daVedere]);

  const carica = async (files: File[]) => {
    if (!files.length) return;
    setLavoro(true); setErrore(null); setFatto(null);
    try {
      const righe = leggiAreaC(await files[0].text());
      const r = await caricaAreaC({ nomeFile: files[0].name, righe });
      setFatto(`${files[0].name}: lette ${r.righe} righe.`);
      router.refresh();
    } catch (e) {
      setErrore(e instanceof Error ? e.message : "Errore durante la lettura del file");
    } finally {
      setLavoro(false);
    }
  };

  return (
    <section ref={zona} id="carica" aria-label="Carica lo scarico Area C" className="flex scroll-mt-28 flex-col gap-3">
      <Dropzone compatta
        titolo="Trascina qui lo scarico Area C di Telepass" tipi={["areac"]}
        testo={<>Il file <code>telepass_areaC_tutte_*.csv</code> scaricato dal portale Telepass: targa di ogni dispositivo e se l&apos;Area C è attiva. Sostituisce lo scarico precedente; tra i dati il sito tiene una riga per dispositivo.</>}
        accept=".csv" lavoro={lavoro} onFiles={carica}
      />
      {errore && <p role="alert" className="rounded-control bg-red-50 px-3 py-2 text-sm text-red-800">{errore}</p>}
      {fatto && <p role="status" className="rounded-control bg-green-50 px-3 py-2 text-sm text-green-800">{fatto}</p>}
    </section>
  );
}

/** Il controllo dello scarico del portale Telepass contro la flotta del sito: una sezione da aprire, con un elenco per tipo di targa da sistemare. */
export function ControlloScarico({ canEdit, controllo, ultimo }: { canEdit: boolean; controllo: ControlloAreaC | null; ultimo: { nomeFile: string; da: string; il: string } | null }) {
  const scarica = () => {
    if (!controllo) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csvAreaC(controllo)], { type: "text/csv;charset=utf-8" }));
    a.download = `AreaC_da_sistemare_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  const conta = (t: TipoVoce) => (controllo ? controllo.voci.filter((v) => v.tipo === t).length : 0);

  return (
    <Esplodi id="controllo" titolo="Targhe da sistemare sul portale Telepass"
      riassunto={controllo ? <>{controllo.voci.length ? <><b>{controllo.voci.length}</b> da sistemare</> : "Tutto a posto"} · {controllo.inFlottaAttive} in flotta con l&apos;Area C attiva{ultimo ? <> · scarico del {data(ultimo.il)}</> : null}</> : "Nessuno scarico del portale Telepass caricato."}>
      <h3 className="mb-1 font-semibold">Lo scarico del portale contro la flotta del sito<Guida
        cosa={"Il confronto tra lo scarico Area C del portale Telepass e i mezzi del sito: targhe restituite che hanno ancora l'Area C attiva e mezzi che entrano a Milano senza attivazione."}
        da={GUIDA_DA}
        come={"Le station che entrano in Area C sono quelle dove almeno metà della flotta ha l'Area C attiva: i controlli sui mezzi in flotta guardano solo quelle. I dispositivi di altri centri di costo si ignorano."}
        perche={"Una targa restituita ancora attiva occupa un posto sul dispositivo; un mezzo senza Area C attiva che entra a Milano prende una multa."} /></h3>
      {!controllo && <p className="text-sm text-ink-muted">Nessuno scarico caricato. Scaricalo dal portale Telepass e {canEdit ? <>caricalo <a className="text-brand underline" href="#carica">in fondo alla pagina</a>.</> : "chiedi a chi tiene le anagrafiche Telepass di caricarlo."}</p>}
      {controllo && ultimo && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-muted">
            Scarico <b>{ultimo.nomeFile}</b>, caricato da {ultimo.da}, <Aggiornato il={ultimo.il} prefisso="" vecchioDopo={30} />. {controllo.righe} dispositivi con una targa, di cui {controllo.ignorate} di altri centri di costo (ignorati).
            {" "}Station che entrano in Area C: <b>{controllo.stationAreaC.join(", ") || "nessuna"}</b> (almeno metà della flotta ha l&apos;Area C attiva): i controlli sui mezzi in flotta guardano solo queste.
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-control border border-line bg-surface p-3"><div className="text-xs text-ink-muted">In flotta con Area C attiva<Guida cosa={"Quanti mezzi in flotta hanno la targa su un dispositivo con l'Area C attiva."} da={"lo scarico Area C del portale Telepass, confrontato con i mezzi del sito"} come={"Si contano le targhe dello scarico con Area C attiva che corrispondono a un mezzo in flotta."} perche={"Sono i mezzi a posto: non c'è niente da fare."} /></div><div className="text-2xl font-semibold text-green-700">{controllo.inFlottaAttive}</div><div className="text-xs text-ink-muted">a posto</div></div>
            {TIPI.map((t) => { const n = conta(t); const dentro = <><div className="text-xs text-ink-muted">{titoloVoce(t, controllo.stationAreaC)}<Guida cosa={GUIDA_TIPO[t].cosa} da={GUIDA_DA} perche={GUIDA_TIPO[t].perche} /></div><div className={`text-2xl font-semibold ${n ? COLORE[t] : "text-green-700"}`}>{n}</div></>; return (
              n ? <a key={t} href={`#${t}`} className="rounded-control border border-line bg-surface p-3 hover:border-brand">{dentro}</a> : <div key={t} className="rounded-control border border-line bg-surface p-3">{dentro}</div>
            ); })}
          </div>
          <div><button type="button" className="btn-secondary text-sm" onClick={scarica} disabled={!controllo.voci.length}>Scarica l&apos;elenco (CSV)</button></div>
          {TIPI.map((t) => { const voci = controllo.voci.filter((v) => v.tipo === t); if (!voci.length) return null; return (
            <Esplodi key={t} dentro id={t} titolo={titoloVoce(t, controllo.stationAreaC)} riassunto={voci.length === 1 ? "1 targa" : `${voci.length} targhe`}>
              <h4 className="text-sm font-semibold">Cosa fare<Guida cosa={GUIDA_TIPO[t].cosa} da={GUIDA_DA} perche={GUIDA_TIPO[t].perche} /></h4>
              <p className="mb-2 text-sm text-ink-muted">{TITOLI[t].fare}</p>
              <div className="overflow-x-auto"><table className="table-base text-sm">
                <thead><tr><th>Targa</th>{t !== "SENZA_DISPOSITIVO" && <><th>Dispositivo</th><th>Station del dispositivo</th></>}{t !== "SCONOSCIUTA_ATTIVA" && <><th>Station del mezzo</th><th>Noleggiatore</th></>}{t === "RESTITUITO_ATTIVA" && <th>Fine contratto</th>}{t === "SCONOSCIUTA_ATTIVA" && <><th>Centro di costo</th><th>Modello</th></>}<th>Nota</th></tr></thead>
                <tbody>
                  {voci.map((v) => (
                    <tr key={v.targa + (v.dispositivo ?? "")}>
                      <td className="font-mono font-semibold">{v.targa}</td>
                      {t !== "SENZA_DISPOSITIVO" && <><td className="font-mono">{v.dispositivo}</td><td>{v.stationDispositivo ?? "—"}</td></>}
                      {t !== "SCONOSCIUTA_ATTIVA" && <><td>{v.stationMezzo}{v.statoMezzo && !["ATTIVO", "DISMESSO"].includes(v.statoMezzo) ? ` (${v.statoMezzo.toLowerCase().replace("_", " ")})` : ""}</td><td>{v.noleggiatore ?? "—"}</td></>}
                      {t === "RESTITUITO_ATTIVA" && <td>{giorno(v.fineContratto)}</td>}
                      {t === "SCONOSCIUTA_ATTIVA" && <><td>{v.centroCosto || "—"}</td><td>{v.modello || "—"}</td></>}
                      <td>{v.simile ? <span className="text-amber-800">quasi uguale a <b className="font-mono">{v.simile}</b>: da controllare</span> : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </Esplodi>
          ); })}
          {!controllo.voci.length && <p className="rounded-control bg-green-50 px-3 py-2 text-sm text-green-800">Tutto a posto: nessuna targa da sistemare.</p>}
        </div>
      )}
    </Esplodi>
  );
}
