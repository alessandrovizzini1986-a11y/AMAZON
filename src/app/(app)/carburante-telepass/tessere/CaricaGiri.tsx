"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { fogliDelFile, leggiFoglio } from "@/lib/fatture/xlsxStream";
import { FOGLIO_GIRI, GIRI_DAL, lettoreGiri, type EsitoGiornale } from "@/domain/carburante/giornale";
import { erroreSalvando } from "@/lib/erroreClient";
import { salvaGiri, stationDeiGiri } from "./actions";

const it = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
type Attesa = { nomeFile: string; e: EsitoGiornale; station: string | null; giaFinoAl: string | null };
/** Si mandano al sito gli ultimi due mesi del foglio: quelli prima ci sono già e non cambiano. */
const dalMese = (a: string) => { const d = new Date(Date.UTC(Number(a.slice(0, 4)), Number(a.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10); return d < GIRI_DAL ? GIRI_DAL : d; };

/**
 * Carica il foglio dei giri di una station. Il file si apre nel browser e non lascia il computer: del foglio «GDB» si
 * leggono solo giorno, furgone, km, tessera e Telepass. Nomi e PIN restano nel file. La station la decide il sito dalle tessere.
 */
export function CaricaGiri() {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false), [msg, setMsg] = useState(""), [errore, setErrore] = useState("");
  const [attesa, setAttesa] = useState<Attesa | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!attesa);

  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(""); setErrore(""); setAttesa(null);
    try {
      const dati = new Uint8Array(await f.arrayBuffer());
      if (!(await fogliDelFile(dati)).includes(FOGLIO_GIRI)) { setErrore(`«${f.name}» non ha il foglio «${FOGLIO_GIRI}»: serve il file dei giri della station («Giornale di bordo» o «Attività day by day»).`); return; }
      const tutto = lettoreGiri(GIRI_DAL);
      await leggiFoglio(dati, FOGLIO_GIRI, { interiLunghi: true, onCelle: (c) => tutto.riga(c) });
      const t = tutto.fine();
      if (!t) { setErrore(`In «${f.name}» il foglio «${FOGLIO_GIRI}» non ha le colonne Data, Targa, Partenza, Arrivo e PAN.`); return; }
      if (!t.giri.length || !t.a) { setErrore(`In «${f.name}» non c'è nessun giro dal ${it(GIRI_DAL)} in avanti.`); return; }
      const dal = dalMese(t.a), giri = t.giri.filter((g) => g.giorno >= dal);
      const e: EsitoGiornale = { ...t, giri, da: dal > (t.da ?? dal) ? giri.map((g) => g.giorno).sort()[0] ?? dal : t.da };
      const s = await stationDeiGiri(giri.map((g) => g.pan).filter(Boolean));
      setAttesa({ nomeFile: f.name, e, station: s.station, giaFinoAl: s.giaFinoAl });
    } catch { setErrore(`Non riesco a leggere «${f.name}». Serve il file Excel dei giri della station.`); } finally { setLavoro(false); }
  };

  const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" });
  const salva = async () => {
    if (!attesa || lavoro) return;
    setLavoro(true); setErrore("");
    try {
      const r = await salvaGiri(attesa.e.giri);
      if (!r.ok) { setErrore(r.errore); return; }
      setMsg(`Salvato ✓ ${r.station}: ${r.giri.toLocaleString("it-IT", { useGrouping: "always" })} giri dal ${it(r.da)} al ${it(r.a)}.${r.tessereCorrette + r.targheCorrette ? ` Ho corretto gli errori di scrittura: ${n(r.tessereCorrette)} tessere e ${n(r.targheCorrette)} targhe.` : ""}`); setAttesa(null); router.refresh();
    } catch (e) { setErrore(erroreSalvando(e)); } finally { setLavoro(false); }
  };

  return (
    <div className="flex flex-col gap-3">
      <Dropzone compatta riservato archivio={false} condividi={false} titolo="Trascina qui il foglio dei giri di una station" accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={carica}
        testo={<>Il file dei giri di una station Amazon («Giornale di bordo» o «Attività day by day»), uno alla volta. Quando lo carichi leggo solo giorno, furgone, km, tessera e Telepass: nomi e PIN restano nel file.</>} />
      {msg && <p className="rounded-control border border-ok/40 bg-ok-soft px-3 py-2 text-sm">{msg}</p>}
      {errore && <p className="rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{errore}</p>}
      {attesa && (
        <div ref={daConfermare} tabIndex={-1} className="flex scroll-mt-24 flex-col gap-2 rounded-control border-2 border-warn bg-surface p-3 outline-none">
          <NonAncoraSalvato bottone="Conferma e salva" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={lavoro || !attesa.station} onClick={salva}>{lavoro ? "Salvo i giri…" : "Conferma e salva"}</button>
            <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setAttesa(null)}>Annulla</button>
          </div>
          {attesa.station
            ? <p className="text-sm"><b>{attesa.nomeFile}</b>: è il foglio di <b>{attesa.station}</b>. {n(attesa.e.giri.length)} giri dal {it(attesa.e.da)} al {it(attesa.e.a)}.{attesa.giaFinoAl ? ` Nel sito i giri di ${attesa.station} arrivano al ${it(attesa.giaFinoAl)}: i giorni di questo file li sostituisco.` : ` Di ${attesa.station} nel sito non c'è ancora niente.`}</p>
            : <p className="text-sm font-medium text-danger">Non capisco di che station è «{attesa.nomeFile}»: le tessere scritte non sono, per la maggior parte, di una station sola. Non si può salvare.</p>}
          <ul className="list-disc pl-5 text-sm">
            <li>Giri senza la tessera scritta: <b>{n(attesa.e.giri.filter((g) => !g.pan).length)}</b>. Lì guardo se è uscito il furgone.</li>
            <li>Giri con il Telepass scritto: {n(attesa.e.giri.filter((g) => g.telepass).length)}.</li>
            {attesa.e.panRovinati > 0 && <li>Tessere scritte come numero, con le ultime cifre perse da Excel (in tutto il file): {n(attesa.e.panRovinati)}. Valgono come non scritte.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
