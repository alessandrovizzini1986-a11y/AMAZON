import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { oggiRoma } from "@/lib/compliance/dati";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { TabellaCorta } from "@/components/TabellaCorta";
import { NumeroGrande, Riquadro } from "@/components/panoramica/Pezzi";
import { BarreClassifica } from "@/components/panoramica/Grafici";
import { assentiIl, fraseAssenti, freschezza, meseCoperto, nonAncoraInBusta, confrontoTracking, NOME_TIPO, STATION_CERTIFICATI, type RigaConfronto } from "@/domain/personale/certificati";
import { controlloGiorniMese, mesiGiorniTracking, mesiTracking, registroCertificati, ultimoMeseInBusta } from "@/lib/personale/certificati";
import { giorniInParole, totaleGiorni, type RigaGiorni } from "@/domain/personale/malattiaTracking";
import { db } from "@/lib/db";
import { CaricaRegistro } from "./CaricaRegistro";

export const dynamic = "force-dynamic";
export const metadata = { title: "Certificati di malattia — FleetDSP" };

const DA = "il registro dei certificati di malattia dell'azienda (file «Malattie …»), di cui il sito tiene solo le righe delle nostre station";
const it = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const gm = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : "—");
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const meseNome = (m: string) => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const persone = (n: number) => `${n} ${n === 1 ? "persona" : "persone"}`;

/** Le due liste del confronto con il tracking hanno le stesse colonne. */
function TabellaConfronto({ righe, vuoto }: { righe: RigaConfronto[]; vuoto: string }) {
  return (
    <TabellaCorta righe={righe.length}><div className="overflow-x-auto">
      <table className="table text-sm" data-tabella-intera>
        <thead><tr>
          <ThSpiegato cosa="la persona, come è scritta nel tracking" da="Presenze Amazon → Fine mese">Persona</ThSpiegato>
          <ThSpiegato cosa="la station del tracking" da="Presenze Amazon → Fine mese">Station</ThSpiegato>
          <ThSpiegato className="text-right" cosa="le ore di malattia segnate nel tracking del mese" da="il tracking salvato con Fine mese">Ore di malattia</ThSpiegato>
          <ThSpiegato className="text-right" cosa="i giorni di calendario del mese coperti da un certificato (riposi compresi)" come="unione dei giorni di tutti i certificati della persona che toccano il mese" da={DA}>Giorni certificati</ThSpiegato>
        </tr></thead>
        <tbody>
          {righe.map((r) => <tr key={r.cf}><td>{r.nome}</td><td>{r.station}</td><td className="text-right tabular-nums">{r.oreMalattia}</td><td className="text-right tabular-nums">{r.giorniCertificati}</td></tr>)}
          {!righe.length && <tr><td colSpan={4} className="text-ok">{vuoto}</td></tr>}
        </tbody>
        {righe.length > 0 && <tfoot><tr className="font-bold"><td>Totale</td><td>{persone(righe.length)}</td><td className="text-right tabular-nums">{Math.round(righe.reduce((a, r) => a + r.oreMalattia, 0) * 10) / 10}</td><td className="text-right tabular-nums">{righe.reduce((a, r) => a + r.giorniCertificati, 0)}</td></tr></tfoot>}
      </table>
    </div></TabellaCorta>
  );
}

/** Le tre liste del confronto giorno per giorno: persona, station, i giorni e, dove serve, cosa dice il tracking. */
function TabellaGiorni({ righe, mese, vuoto, cosa = false }: { righe: RigaGiorni[]; mese: string; vuoto: string; cosa?: boolean }) {
  const nomeMese = MESI[Number(mese.slice(5, 7)) - 1];
  return (
    <TabellaCorta righe={righe.length}><div className="overflow-x-auto">
      <table className="table text-sm" data-tabella-intera>
        <thead><tr>
          <ThSpiegato cosa="la station del tracking" da="i file del tracking letti in un controllo delle presenze">Station</ThSpiegato>
          <ThSpiegato cosa="la persona, come è scritta nel tracking" da="i file del tracking">Persona</ThSpiegato>
          <ThSpiegato cosa="i giorni del mese a cui si riferisce la riga" come="i giorni di fila sono scritti come intervallo (3–5)" da={`i file del tracking e ${DA}`}>Giorni di {nomeMese}</ThSpiegato>
          <ThSpiegato className="text-right" cosa="quanti giorni sono" da="conto dei giorni della riga">Quanti</ThSpiegato>
          {cosa && <ThSpiegato cosa="cosa c'è scritto nel tracking in quei giorni" da="i file del tracking">Nel tracking</ThSpiegato>}
        </tr></thead>
        <tbody>
          {righe.map((r) => <tr key={r.cf + r.station}><td className="font-semibold">{r.station}</td><td>{r.nome}</td><td className="tabular-nums">{giorniInParole(r.giorni)}</td><td className="text-right tabular-nums">{r.giorni.length}</td>{cosa && <td>{r.cosa}</td>}</tr>)}
          {!righe.length && <tr><td colSpan={cosa ? 5 : 4} className="text-ok">{vuoto}</td></tr>}
        </tbody>
        {righe.length > 0 && <tfoot><tr className="font-bold"><td>Totale</td><td>{persone(righe.length)}</td><td></td><td className="text-right tabular-nums">{totaleGiorni(righe)}</td>{cosa && <td></td>}</tr></tfoot>}
      </table>
    </div></TabellaCorta>
  );
}

/**
 * Persone → Assenze e infortuni → Certificati di malattia (titolare 19/12/2026). Dati sulla salute: solo super admin.
 * In testa chi è assente oggi e cosa non è ancora in busta; il resto si apre; il caricamento è in fondo.
 */
export default async function CertificatiPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams, oggi = oggiRoma();
  const [reg, mesiSalvati, mesiGiorni, ultimoBusta] = await Promise.all([registroCertificati(), mesiTracking(4), mesiGiorniTracking(4), ultimoMeseInBusta()]);
  // i mesi da scegliere: quelli con i giorni del tracking (letti in un controllo delle presenze) e quelli salvati con Fine mese
  const mesi = [...new Set([...mesiGiorni, ...mesiSalvati])].sort().reverse().slice(0, 5);
  const { certificati, file, copertura: cop } = reg;
  const fr = freschezza(cop.finoAl, oggi);
  const assenti = assentiIl(certificati, oggi);
  const st = STATION_CERTIFICATI.filter((s) => certificati.some((c) => c.station === s));
  const inArrivo = nonAncoraInBusta(certificati, ultimoBusta);
  const mese = mesi.includes(sp.mese ?? "") ? sp.mese! : mesi[0] ?? null;
  const coperto = mese ? meseCoperto(cop.tratti, mese) : false;
  // giorno per giorno, se il sito ha i giorni del tracking di quel mese: è il confronto buono. Altrimenti restano le ore del mese
  const gg = mese ? await controlloGiorniMese(mese) : null;
  const tracking = mese && !gg ? await db.trackingPersonaMese.findMany({ where: { mese, gruppo: "SIC" }, select: { cf: true, nome: true, station: true, oreMalattia: true } }) : [];
  const conf = mese && !gg ? confrontoTracking(tracking, certificati.filter((c) => c.station !== "GLS"), mese) : null;

  const carica = (
    <section id="carica" className="scroll-mt-28">
      <CaricaRegistro finoAl={cop.finoAl} />
    </section>
  );

  if (!certificati.length) return (
    <>
      <PageHeader pagina="/personale-assenze/certificati" title="Certificati di malattia" subtitle="Il registro dei certificati di malattia: chi è assente oggi, cosa non è ancora in busta, e il confronto con il tracking." backHref="/personale-assenze" backLabel="Malattie e infortuni" />
      <div className="card mb-4 p-5 text-sm text-ink-muted">Nel sito non c&apos;è ancora nessun certificato. Trascina qui sotto l&apos;ultimo file «Malattie …» del mese.</div>
      {carica}
    </>
  );

  return (
    <>
      <PageHeader pagina="/personale-assenze/certificati" title="Certificati di malattia" backHref="/personale-assenze" backLabel="Malattie e infortuni"
        subtitle={fr.fresco ? fraseAssenti(assenti.length, cop.finoAl!, oggi) : `Il registro è fermo ai certificati rilasciati il ${it(cop.finoAl)} (${fr.giorni} giorni fa): chi è assente oggi non si può dire con certezza. Carica il file più recente.`} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <NumeroGrande etichetta="In malattia oggi" valore={assenti.length || fr.giorni === 0 ? String(assenti.length) : null} unita={assenti.length === 1 ? "persona" : assenti.length || fr.giorni === 0 ? "persone" : undefined} href="#oggi" vai="Vedi chi"
          info={fr.giorni === 0 ? undefined : { stato: "parziale", periodo: `registro al ${it(cop.finoAl)}`, fonte: "registro dei certificati", nota: "Mancano i certificati degli ultimi giorni" }}
          sotto={fr.giorni === 0 ? "certificati arrivati fino a oggi" : `certificati fino al ${gm(cop.finoAl)}: chi si è ammalato dopo non c'è`}
          guida={<Guida cosa="le persone delle nostre station che oggi hanno un certificato di malattia in corso" da={DA} come="per ogni persona vale l'ultimo certificato che copre oggi (dall'inizio alla fine scritte sul certificato)" perche="per sapere chi manca oggi e fino a quando, prima di guardare le rotte" />} />
        <NumeroGrande etichetta="Malattie non ancora in busta" valore={String(inArrivo.certificati.length)} href="#in-arrivo" vai="Vedi per station"
          sotto={ultimoBusta ? `cominciate dopo ${meseNome(ultimoBusta)}, l'ultimo mese che le buste coprono` : "nessuna busta in archivio"}
          guida={<Guida cosa="le malattie nuove (certificati di inizio) cominciate dopo l'ultimo mese coperto dalle buste" da={`${DA} e l'archivio dei cedolini`} come="certificati di tipo «inizio» con la data d'inizio dopo l'ultimo mese del calendario delle buste" perche="è quello che troverai nelle prossime buste: carenze da pagare e, dove la riduzione è applicata, riduzioni" />} />
        {gg ? (
          <NumeroGrande etichetta={`Tracking di ${meseNome(mese!)}: giorni di malattia senza certificato`} valore={String(gg.senzaCertificato.length)} unita={gg.senzaCertificato.length === 1 ? "persona" : "persone"} href="#tracking" vai="Vedi il confronto"
            info={gg.copertura.stationSenzaTracking.length || gg.copertura.nonGiudicabili ? { stato: "parziale", periodo: meseNome(mese!), fonte: "tracking e registro dei certificati", nota: [gg.copertura.stationSenzaTracking.length ? `manca il tracking di ${gg.copertura.stationSenzaTracking.join(", ")}` : "", gg.copertura.nonGiudicabili ? `${gg.copertura.nonGiudicabili} giorni di malattia non si possono ancora giudicare (il registro arriva al ${it(cop.finoAl)})` : ""].filter(Boolean).join("; ") } : undefined}
            sotto={`${totaleGiorni(gg.senzaCertificato)} giorni · ${gg.lavoroConCertificato.length} con giorni lavorati durante un certificato · ${gg.altraAssenza.length} con ferie o permesso al posto della malattia`}
            guida={<Guida cosa="le persone che nel tracking hanno giorni di malattia non coperti da nessun certificato" da={`${DA} e i giorni del tracking letti dai file delle presenze`} come="per persona (codice fiscale) e giorno: malattia nel tracking e nessun certificato che copre quel giorno. Si giudicano solo i giorni per cui il registro ha i certificati rilasciati quel giorno e il giorno dopo" perche="una malattia senza certificato non è una malattia: va chiarita prima che il mese vada in busta" />} />
        ) : (
        <NumeroGrande etichetta={mese ? `Tracking di ${meseNome(mese)}: malattia senza certificato` : "Tracking contro certificati"} valore={conf ? String(conf.senzaCertificato.length) : null} unita={conf ? (conf.senzaCertificato.length === 1 ? "persona" : "persone") : undefined} href="#tracking" vai="Vedi il confronto"
          info={conf && !coperto ? { stato: "parziale", periodo: meseNome(mese!), fonte: "registro dei certificati", nota: "Il registro non copre tutto il mese: un certificato può mancare solo perché non è stato caricato" } : undefined}
          sotto={conf ? `${conf.senzaOre.length} con certificato e zero ore di malattia` : "nessun tracking salvato"}
          guida={<Guida cosa="le persone con ore di malattia nel tracking del mese e nessun certificato che tocca quel mese" da={`${DA} e il tracking salvato con Presenze Amazon → Fine mese`} come="per persona (codice fiscale): ore di malattia nel tracking maggiori di zero e nessun certificato tra il primo e l'ultimo giorno del mese" perche="una malattia senza certificato non è una malattia: va chiarita prima che il mese vada in busta" />} />
        )}
        <NumeroGrande etichetta="Certificati nel registro" valore={certificati.length.toLocaleString("it-IT")} href="#registro" vai="Vedi il registro"
          sotto={`${persone(new Set(certificati.map((c) => c.cf)).size)} · dal ${gm(cop.dal)} al ${gm(cop.finoAl)}`}
          guida={<Guida cosa="i certificati delle nostre station salvati nel sito" da={DA} come="un certificato = un numero di certificato INPS; i file sono cumulativi e lo stesso certificato si salva una volta sola" perche="per sapere quanto è completo il registro" />} />
      </div>

      {cop.buchi.length > 0 && (
        <div className="mt-4 rounded-control border border-warn/40 bg-warn-soft p-3 text-sm">
          <b>Il registro ha {cop.buchi.length === 1 ? "un buco" : `${cop.buchi.length} buchi`}:</b> mancano i certificati rilasciati {cop.buchi.map((b) => (b.da === b.a ? `il ${it(b.da)}` : `dal ${it(b.da)} al ${it(b.a)}`)).join("; ")}. Di solito è l&apos;ultima versione di un mese che non è stata caricata.
        </div>
      )}

      <Riquadro className="mt-4" domanda="Dove sono gli assenti di oggi?" risposta={assenti.length ? `${persone(assenti.length)} in ${new Set(assenti.map((a) => a.station)).size} station${fr.giorni === 0 ? "" : `, con i certificati arrivati fino al ${gm(cop.finoAl)}`}.` : fraseAssenti(0, cop.finoAl!, oggi)}
        guida={<Guida cosa="una barra per station: le persone in malattia oggi" da={DA} come="persone con un certificato in corso oggi, per station dell'appalto" perche="per vedere a colpo d'occhio dove manca gente" />}>
        <BarreClassifica righe={st.map((s) => ({ nome: s, valore: assenti.filter((a) => a.station === s).length, href: "#oggi" }))} formato="numero" descrizione="Persone in malattia oggi per station" />
      </Riquadro>

      <div className="mt-4 space-y-4">
        <Esplodi id="oggi" titolo="Chi è in malattia oggi" riassunto={assenti.length ? `${persone(assenti.length)} · rientri previsti: ${assenti.filter((a) => a.fino === oggi).length} oggi è l'ultimo giorno` : fr.giorni === 0 ? "nessuno" : `nessuno tra i certificati arrivati fino al ${gm(cop.finoAl)}`}>
          <div className="mb-2 text-sm text-ink-muted">Una riga per persona.<Guida cosa="chi ha un certificato in corso oggi, da quando è assente e fino a quando arriva il certificato" da={DA} come="«Dal» è l'inizio della malattia contando i certificati attaccati; «Fino al» è l'ultimo giorno dell'ultimo certificato: può arrivare una continuazione" perche="per organizzare le rotte dei prossimi giorni" /></div>
          <TabellaCorta righe={assenti.length}><div className="overflow-x-auto">
            <table className="table text-sm" data-tabella-intera>
              <thead><tr>
                <ThSpiegato cosa="la station dell'appalto scritto sul certificato" da={DA}>Station</ThSpiegato>
                <ThSpiegato cosa="la persona" da={DA}>Persona</ThSpiegato>
                <ThSpiegato cosa="il primo giorno di assenza" come="inizio del primo certificato della catena" da={DA}>Dal</ThSpiegato>
                <ThSpiegato cosa="l'ultimo giorno coperto dal certificato" come="fine dell'ultimo certificato; vuoto = senza data di fine" da={DA}>Fino al</ThSpiegato>
                <ThSpiegato cosa="il tipo dell'ultimo certificato: inizio, continuazione o ricaduta" da={DA}>Certificato</ThSpiegato>
              </tr></thead>
              <tbody>
                {assenti.map((a) => <tr key={a.cf}><td className="font-semibold">{a.station}</td><td>{a.nome}</td><td className="tabular-nums">{it(a.dal)}</td><td className="tabular-nums">{a.fino ? it(a.fino) : "senza data"}</td><td>{NOME_TIPO[a.tipo]}</td></tr>)}
                {!assenti.length && <tr><td colSpan={5} className="text-ok">Nessuno risulta in malattia oggi.</td></tr>}
              </tbody>
              {assenti.length > 0 && <tfoot><tr className="font-bold"><td>Totale</td><td colSpan={4}>{persone(assenti.length)}</td></tr></tfoot>}
            </table>
          </div></TabellaCorta>
        </Esplodi>

        <Esplodi id="in-arrivo" titolo="Malattie non ancora in busta, per station" riassunto={`${inArrivo.certificati.length} malattie nuove${ultimoBusta ? ` dopo ${meseNome(ultimoBusta)}` : ""}: le troverai nelle prossime buste`}>
          <div className="mb-2 text-sm text-ink-muted">Solo i certificati di inizio: una continuazione non è una malattia nuova.<Guida cosa="le malattie cominciate dopo l'ultimo mese coperto dalle buste, per station" da={`${DA} e l'archivio dei cedolini`} come="«Brevi» = prognosi sotto i 7 giorni, quelle che la regola dell'art. 54 bis può contare (se cominciano a ridosso di un riposo: lo dirà il calendario della busta)" perche="per sapere in anticipo quante carenze arrivano e, dove la riduzione è applicata, aspettarsi le riduzioni" /></div>
          <div className="overflow-x-auto">
            <table className="table text-sm" data-tabella-intera>
              <thead><tr>
                <ThSpiegato cosa="la station" da={DA}>Station</ThSpiegato>
                <ThSpiegato className="text-right" cosa="le malattie nuove non ancora in busta" come="certificati di inizio" da={DA}>Malattie nuove</ThSpiegato>
                <ThSpiegato className="text-right" cosa="quelle con prognosi sotto i 7 giorni" come="dal primo all'ultimo giorno del certificato" da={DA}>Di cui brevi</ThSpiegato>
                <ThSpiegato className="text-right" cosa="le persone a cui appartengono" da={DA}>Persone</ThSpiegato>
              </tr></thead>
              <tbody>{inArrivo.station.map((s) => <tr key={s.station}><td className="font-semibold">{s.station}</td><td className="text-right tabular-nums">{s.certificati}</td><td className="text-right tabular-nums">{s.brevi}</td><td className="text-right tabular-nums">{s.persone}</td></tr>)}</tbody>
              <tfoot><tr className="font-bold"><td>Totale</td><td className="text-right tabular-nums">{inArrivo.certificati.length}</td><td className="text-right tabular-nums">{inArrivo.station.reduce((a, s) => a + s.brevi, 0)}</td><td className="text-right tabular-nums">{new Set(inArrivo.certificati.map((c) => c.cf)).size}</td></tr></tfoot>
            </table>
          </div>
          <p className="mt-2 text-sm">La riduzione della carenza dal quarto evento è in <Link className="font-semibold text-brand underline" href={`/personale-buste/controlli?vista=carenza&station=tutte&anno=${oggi.slice(0, 4)}`}>Controlli sulle buste → Carenza di malattia</Link>.</p>
        </Esplodi>

        <Esplodi id="tracking" aperto={!!sp.mese} titolo="Tracking contro certificati" riassunto={gg ? `${meseNome(mese!)}, giorno per giorno: ${gg.senzaCertificato.length} con malattia senza certificato, ${gg.lavoroConCertificato.length} con giorni lavorati durante un certificato, ${gg.altraAssenza.length} con ferie o permesso al posto della malattia` : conf ? `${meseNome(mese!)}: ${conf.conMalattia} persone con malattia nel tracking, ${conf.senzaCertificato.length} senza certificato, ${conf.senzaOre.length} con certificato e zero ore` : "nessun tracking nel sito"}>
          <div className="mb-2 text-sm text-ink-muted">Solo le 7 station Amazon, dipendenti SIC.{gg ? " Giorno per giorno: il sito ha i giorni del tracking di questo mese." : " Per questo mese il sito ha solo le ore del tracking salvato con Fine mese: il confronto giorno per giorno arriva quando qualcuno fa un controllo delle presenze del mese (di solito la Verifica tracking)."}<Guida cosa="il tracking del mese contro i certificati, persona per persona e giorno per giorno" da={`${DA} e i file del tracking: quando si fa un controllo delle presenze il browser manda al sito i giorni di ogni persona (lavoro, malattia, ferie…), il file resta nel browser`} come="si abbinano per codice fiscale. Tre liste: giorni di malattia nel tracking senza un certificato che li copre; giorni di solo lavoro dentro un certificato (il giorno in cui la malattia comincia non conta: si può aver lavorato prima della visita); ferie, ROL o permessi in giorni coperti da un certificato. Riposi e giorni vuoti non si segnalano" perche="per correggere il tracking, o chiedere il certificato, prima che il mese vada in busta. Sono segnali da verificare, non errori certi" /></div>
          {mesi.length > 1 && <p className="mb-3 flex flex-wrap gap-2 text-sm">{mesi.map((m) => <Link key={m} href={`?mese=${m}#tracking`} className={`rounded-full border px-3 py-1 ${m === mese ? "border-brand bg-brand text-white" : "border-line"}`}>{meseNome(m)}</Link>)}</p>}
          {gg && (<>
            {(gg.copertura.stationSenzaTracking.length > 0 || gg.copertura.nonGiudicabili > 0 || gg.copertura.senzaCf > 0) && (
              <p className="mb-3 rounded-control border border-warn/40 bg-warn-soft p-2 text-sm">
                {[gg.copertura.stationSenzaTracking.length ? `Manca il tracking di ${gg.copertura.stationSenzaTracking.join(", ")}: per quelle station il confronto non c'è.` : "",
                  gg.copertura.nonGiudicabili ? `${gg.copertura.nonGiudicabili} giorni di malattia non si possono giudicare: il registro dei certificati arriva al ${it(cop.finoAl)}${cop.buchi.length ? " e ha giorni che mancano" : ""}, il loro certificato può non essere ancora arrivato.` : "",
                  gg.copertura.senzaCf ? `${persone(gg.copertura.senzaCf)} nel tracking senza codice fiscale: non si possono abbinare ai certificati.` : ""].filter(Boolean).join(" ")}
              </p>
            )}
            <h3 className="mb-1 text-sm font-bold">Malattia nel tracking, nessun certificato per quei giorni</h3>
            <TabellaGiorni righe={gg.senzaCertificato} mese={mese!} vuoto="Tutti i giorni di malattia del tracking hanno un certificato." />
            <h3 className="mb-1 mt-4 text-sm font-bold">Giorni lavorati durante un certificato</h3>
            <TabellaGiorni righe={gg.lavoroConCertificato} mese={mese!} vuoto="Nessuno risulta al lavoro in un giorno coperto da un certificato." />
            <h3 className="mb-1 mt-4 text-sm font-bold">Ferie o permesso nel tracking, ma c&apos;è un certificato</h3>
            <TabellaGiorni righe={gg.altraAssenza} mese={mese!} vuoto="Nessun giorno di ferie o permesso coperto da un certificato." cosa />
            <h3 className="mb-1 mt-4 text-sm font-bold">Su cosa è fatto il confronto</h3>
            <div className="overflow-x-auto">
              <table className="table text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="la station" da="i file del tracking">Station</ThSpiegato>
                  <ThSpiegato className="text-right" cosa="le persone del tracking con il codice fiscale" da="il file del tracking della station">Persone</ThSpiegato>
                  <ThSpiegato cosa="l'ultimo giorno compilato nel file del tracking" come="l'ultimo giorno con almeno un'ora scritta" da="il file del tracking">Tracking fino al</ThSpiegato>
                  <ThSpiegato cosa="quando il sito ha ricevuto i giorni di questo tracking" come="li manda il browser a ogni controllo delle presenze del mese; vale l'ultimo file letto" da="i controlli delle presenze">Letto il</ThSpiegato>
                </tr></thead>
                <tbody>{gg.copertura.station.map((x) => { const f = gg.file.find((y) => y.station === x.station); return <tr key={x.station}><td className="font-semibold">{x.station}</td><td className="text-right tabular-nums">{x.persone}</td><td className="tabular-nums">{it(x.finoAl)}</td><td className="tabular-nums">{f ? f.aggiornatoIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" }) : "—"}</td></tr>; })}</tbody>
                <tfoot><tr className="font-bold"><td>Totale</td><td className="text-right tabular-nums">{gg.copertura.persone}</td><td></td><td></td></tr></tfoot>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-muted">Nel tracking di queste station: {persone(gg.copertura.conMalattia)} con almeno un giorno di malattia, {gg.copertura.giorniMalattia} giorni di malattia in tutto.</p>
          </>)}
          {!gg && conf && !coperto && <p className="mb-3 rounded-control border border-warn/40 bg-warn-soft p-2 text-sm">Il registro non copre tutto {meseNome(mese!)} (arriva dal {it(cop.dal)} al {it(cop.finoAl)}{cop.buchi.length ? ", con buchi" : ""}): «senza certificato» può voler dire solo che quel certificato non è stato caricato.</p>}
          {!gg && conf && (<>
            <h3 className="mb-1 text-sm font-bold">Malattia nel tracking, nessun certificato nel registro</h3>
            <TabellaConfronto righe={conf.senzaCertificato} vuoto="Tutte le malattie del tracking hanno un certificato." />
            <h3 className="mb-1 mt-4 text-sm font-bold">Certificato nel mese, zero ore di malattia nel tracking</h3>
            <TabellaConfronto righe={conf.senzaOre} vuoto="Ogni certificato ha la sua malattia nel tracking." />
          </>)}
        </Esplodi>

        <Esplodi id="registro" titolo="Il registro: cosa c'è dentro" riassunto={`${certificati.length.toLocaleString("it-IT")} certificati dal ${it(cop.dal)} al ${it(cop.finoAl)} · ${file.length} file caricati${cop.buchi.length ? ` · ${cop.buchi.length} ${cop.buchi.length === 1 ? "buco" : "buchi"}` : ""}`}>
          <div className="mb-2 text-sm text-ink-muted">Per station e per tipo di certificato.<Guida cosa="quanti certificati ha il sito per station e per tipo, e i file da cui arrivano" da={DA} come="il tipo è quello scritto sul certificato: inizio, continuazione, ricaduta. I ricoveri nel file quasi non compaiono" perche="per controllare che il registro sia completo" /></div>
          <div className="overflow-x-auto">
            <table className="table text-sm" data-tabella-intera>
              <thead><tr>
                <ThSpiegato cosa="la station" da={DA}>Station</ThSpiegato>
                <ThSpiegato className="text-right" cosa="certificati che aprono una malattia nuova" da={DA}>Inizio</ThSpiegato>
                <ThSpiegato className="text-right" cosa="certificati che allungano una malattia in corso" da={DA}>Continuazione</ThSpiegato>
                <ThSpiegato className="text-right" cosa="la stessa malattia che riprende entro 30 giorni" da={DA}>Ricaduta</ThSpiegato>
                <ThSpiegato className="text-right" cosa="ricoveri e certificati senza tipo" da={DA}>Altro</ThSpiegato>
                <ThSpiegato className="text-right" cosa="tutti i certificati della station" da={DA}>Totale</ThSpiegato>
                <ThSpiegato className="text-right" cosa="le persone a cui appartengono" da={DA}>Persone</ThSpiegato>
              </tr></thead>
              <tbody>{st.map((s) => { const x = certificati.filter((c) => c.station === s), n = (t: string[]) => x.filter((c) => t.includes(c.tipo)).length; return (
                <tr key={s}><td className="font-semibold">{s}</td><td className="text-right tabular-nums">{n(["INIZIO"])}</td><td className="text-right tabular-nums">{n(["CONT"])}</td><td className="text-right tabular-nums">{n(["RICAD"])}</td><td className="text-right tabular-nums">{n(["RICOVERO", ""])}</td><td className="text-right font-semibold tabular-nums">{x.length}</td><td className="text-right tabular-nums">{new Set(x.map((c) => c.cf)).size}</td></tr>); })}</tbody>
              <tfoot><tr className="font-bold"><td>Totale</td>{[["INIZIO"], ["CONT"], ["RICAD"], ["RICOVERO", ""]].map((t) => <td key={t[0]} className="text-right tabular-nums">{certificati.filter((c) => t.includes(c.tipo)).length}</td>)}<td className="text-right tabular-nums">{certificati.length}</td><td className="text-right tabular-nums">{new Set(certificati.map((c) => c.cf)).size}</td></tr></tfoot>
            </table>
          </div>
          <h3 className="mb-1 mt-4 text-sm font-bold">File caricati</h3>
          <ul className="space-y-1 text-sm">{file.map((f) => <li key={f.id}><b>{f.nomeFile}</b>: certificati rilasciati dal {it(f.rilascioDa)} al {it(f.rilascioA)}, {f.righe} nostri ({f.nuovi} nuovi), caricato da {f.caricatoDa} il {f.caricatoIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}</li>)}</ul>
        </Esplodi>

        {carica}
      </div>
    </>
  );
}
