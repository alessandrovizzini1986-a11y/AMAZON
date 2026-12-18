"use client";

import { Guida } from "@/components/Guida";
import { Aggiornato } from "@/components/Aggiornato";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { csvAreaC, leggiAreaC, TITOLI, titoloVoce, type ControlloAreaC, type TipoVoce } from "@/domain/telepass/areaC";
import { Dropzone } from "@/components/Dropzone";
import { caricaAreaC } from "./actions";

const giorno = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");
const quando = (iso: string) => new Date(iso).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });
const TIPI: TipoVoce[] = ["RESTITUITO_ATTIVA", "FLOTTA_SPENTA", "SENZA_DISPOSITIVO", "SCONOSCIUTA_ATTIVA"];
const GUIDA_DA = "lo scarico Area C del portale Telepass, confrontato con i mezzi del sito";
const GUIDA_TIPO: Record<TipoVoce, { cosa: string; perche: string }> = {
  RESTITUITO_ATTIVA: { cosa: "Le targhe di mezzi già restituiti che nello scarico hanno ancora l'Area C attiva.", perche: "Togliendole si libera un posto sul dispositivo per un mezzo che ne è senza." },
  FLOTTA_SPENTA: { cosa: "I mezzi in flotta, delle station che entrano in Area C, con la targa su un dispositivo ma con l'Area C non attiva.", perche: "Senza Area C attiva l'ingresso diventa una multa." },
  SENZA_DISPOSITIVO: { cosa: "I mezzi in flotta, delle station che entrano in Area C, la cui targa non c'è nello scarico di Telepass.", perche: "Questi mezzi non hanno l'Area C: va attivata su un dispositivo che ha posto." },
  SCONOSCIUTA_ATTIVA: { cosa: "Le targhe con l'Area C attiva che non corrispondono a nessun mezzo del sito.", perche: "Bisogna capire di chi sono: auto della sede o mezzi mai inseriti nel sito." },
};
const COLORE: Record<TipoVoce, string> = { RESTITUITO_ATTIVA: "text-red-700", FLOTTA_SPENTA: "text-amber-800", SENZA_DISPOSITIVO: "text-amber-800", SCONOSCIUTA_ATTIVA: "text-ink" };

export function AreaCClient({ canEdit, controllo, ultimo }: { canEdit: boolean; controllo: ControlloAreaC | null; ultimo: { nomeFile: string; da: string; il: string } | null }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);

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
  const scarica = () => {
    if (!controllo) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csvAreaC(controllo)], { type: "text/csv;charset=utf-8" }));
    a.download = `AreaC_da_sistemare_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="flex flex-col gap-6">
      {canEdit && (
        <Dropzone compatta
          titolo="Trascina qui lo scarico Area C di Telepass" tipi={["areac"]}
          testo={<>Il file <code>telepass_areaC_tutte_*.csv</code> scaricato dal portale Telepass: targa di ogni dispositivo e se l&apos;Area C è attiva. Sostituisce lo scarico precedente; sul sito restano solo le righe, non il file.</>}
          accept=".csv" lavoro={lavoro} onFiles={carica}
        />
      )}
      {errore && <p role="alert" className="rounded-control bg-red-50 px-3 py-2 text-sm text-red-800">{errore}</p>}
      {fatto && <p role="status" className="rounded-control bg-green-50 px-3 py-2 text-sm text-green-800">{fatto}</p>}
      {!controllo && <p className="card p-4 text-sm text-ink-muted">Nessuno scarico caricato. Scaricalo dal portale Telepass e trascinalo qui sopra.</p>}
      {controllo && ultimo && (
        <>
          <p className="text-sm text-ink-muted">
            Scarico <b>{ultimo.nomeFile}</b>, caricato da {ultimo.da}, <Aggiornato il={ultimo.il} prefisso="" vecchioDopo={30} />. {controllo.righe} dispositivi con una targa, di cui {controllo.ignorate} di altri centri di costo (ignorati).
            {" "}Station che entrano in Area C: <b>{controllo.stationAreaC.join(", ") || "nessuna"}</b> (almeno metà della flotta ha l&apos;Area C attiva): i controlli sui mezzi in flotta guardano solo queste.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="card p-3"><div className="text-xs text-ink-muted">In flotta con Area C attiva<Guida cosa={"Quanti mezzi in flotta hanno la targa su un dispositivo con l'Area C attiva."} da={"lo scarico Area C del portale Telepass, confrontato con i mezzi del sito"} come={"Si contano le targhe dello scarico con Area C attiva che corrispondono a un mezzo in flotta."} perche={"Sono i mezzi a posto: non c'è niente da fare."} /></div><div className="text-2xl font-semibold text-green-700">{controllo.inFlottaAttive}</div><div className="text-xs text-ink-muted">a posto</div></div>
            {TIPI.map((t) => { const n = controllo.voci.filter((v) => v.tipo === t).length; return (
              <a key={t} href={`#${t}`} className="card p-3 hover:border-brand"><div className="text-xs text-ink-muted">{titoloVoce(t, controllo.stationAreaC)}<Guida cosa={GUIDA_TIPO[t].cosa} da={GUIDA_DA} perche={GUIDA_TIPO[t].perche} /></div><div className={`text-2xl font-semibold ${n ? COLORE[t] : "text-green-700"}`}>{n}</div></a>
            ); })}
          </div>
          <div><button type="button" className="btn-secondary text-sm" onClick={scarica} disabled={!controllo.voci.length}>Scarica l&apos;elenco (CSV)</button></div>
          {TIPI.map((t) => { const voci = controllo.voci.filter((v) => v.tipo === t); if (!voci.length) return null; return (
            <section key={t} id={t} className="card overflow-x-auto p-3">
              <h2 className="font-semibold">{titoloVoce(t, controllo.stationAreaC)} <span className="font-normal text-ink-muted">({voci.length})</span><Guida cosa={GUIDA_TIPO[t].cosa} da={GUIDA_DA} perche={GUIDA_TIPO[t].perche} /></h2>
              <p className="mb-2 text-sm text-ink-muted">{TITOLI[t].fare}</p>
              <table className="table-base text-sm">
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
              </table>
            </section>
          ); })}
          {!controllo.voci.length && <p className="card p-4 text-sm text-green-800">Tutto a posto: nessuna targa da sistemare.</p>}
        </>
      )}
    </div>
  );
}
