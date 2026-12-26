import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { Quota } from "@/components/Quota";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { quante, sommaDi } from "@/domain/righeTotale";
import { datiTredicesime, type RigaTredicesima, type StationTredicesime } from "@/lib/personale/tredicesime";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tredicesime — FleetDSP" };

const eur = (x: number | null | undefined) => (x == null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" }) + " €");
const mesi = (x: number | null | undefined) => (x == null ? "—" : x.toLocaleString("it-IT", { maximumFractionDigits: 3, useGrouping: "always" }));
const data = (s: string | null) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "—");
const FONTE = "i PDF delle tredicesime (LUL Zucchetti) salvati a parte dall'archivio dei cedolini";
type Voce = { sezione?: string; codice?: string; descrizione?: string; quantita?: number; unitario?: number; competenza?: number; trattenuta?: number; esclusa?: string };

export default async function TredicesimePage({ searchParams }: { searchParams: Promise<{ anno?: string; station?: string; esito?: string; id?: string }> }) {
  const sp = await searchParams;
  await requireSuperAdmin();
  const d = await datiTredicesime(sp.anno ? Number(sp.anno) : undefined);
  const testa = (sub: string, indietro: [string, string] = ["/personale-buste/archivio", "Cedolini"]) => <PageHeader pagina="/personale-buste/tredicesime" poi="Cedolini" backHref={indietro[0]} backLabel={indietro[1]} title={`Tredicesime${d ? ` ${d.anno}` : ""}`} subtitle={sub} />;
  if (!d) return <div className="flex flex-col gap-5">{testa("Chi ha avuto la tredicesima, per quanti mesi e quanto.")}<p className="text-sm text-ink-muted">Ancora nessuna tredicesima: le carica Claude quando il titolare gli manda i PDF.</p></div>;

  const base = `/personale-buste/tredicesime?anno=${d.anno}`;
  // un cedolino, voce per voce
  if (sp.id) {
    const c = await db.tredicesimaCedolino.findUnique({ where: { id: sp.id }, select: { nome: true, station: true, codice: true, qualifica: true, livello: true, voci: true, totCompetenze: true, totTrattenute: true, netto: true, daControllare: true } });
    if (!c) return <div className="flex flex-col gap-5">{testa("Non trovo questo cedolino.", [base, "Tredicesime"])}</div>;
    const voci = (c.voci as Voce[]).filter((v) => v.competenza || v.trattenuta);
    return (
      <div className="flex flex-col gap-5">
        {testa(`${c.nome} — ${c.station}, codice ${c.codice}${c.qualifica ? `, ${c.qualifica}` : ""}${c.livello ? `, livello ${c.livello}` : ""}`, [`${base}&station=${c.station}#elenco`, `Tredicesime di ${c.station}`])}
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Voci del cedolino di tredicesima<Guida cosa="Le righe con un importo del cedolino di tredicesima di questa persona, come sono scritte nel PDF." da={FONTE} come="Nessun calcolo: competenze e trattenute sono quelle del cedolino. Il netto è competenze meno trattenute, comprese le imposte." perche="Per controllare una tredicesima senza cercare il PDF." /></h2>
          {c.daControllare && <p className="mt-1 text-sm text-warn">Le righe non tornano con i totali: va guardato sul PDF.</p>}
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="Il nome della voce scritto nel cedolino." da="PDF della tredicesima">Voce</ThSpiegato>
              <ThSpiegato className="text-right" cosa="La quantità della voce. Per la tredicesima sono i mesi maturati, già ridotti per il part-time." da="PDF della tredicesima">Quantità</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Importo pagato alla persona." da="PDF della tredicesima">Competenza</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Importo trattenuto alla persona (contributi e altre trattenute)." da="PDF della tredicesima">Trattenuta</ThSpiegato>
            </tr></thead>
            <tbody>
              {voci.map((v, i) => <tr key={i} className={v.esclusa ? "text-ink-muted" : ""}><td>{v.descrizione}{v.esclusa ? ` (${v.esclusa}: non entra nei totali)` : ""}</td><td className="text-right font-mono">{v.quantita ? mesi(v.quantita) : ""}</td><td className="text-right font-mono">{v.competenza ? eur(v.competenza) : ""}</td><td className="text-right font-mono">{v.trattenuta ? eur(v.trattenuta) : ""}</td></tr>)}
            </tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td /><td className="text-right font-mono">{eur(c.totCompetenze)}</td><td className="text-right font-mono">{eur(c.totTrattenute)}</td></tr></tfoot>
          </table></div>
          <p className="mt-2 text-sm">Netto pagato: <b className="font-mono">{eur(c.netto)}</b> <span className="text-xs text-ink-muted">(tolte anche le tasse)</span></p>
        </section>
      </div>
    );
  }

  const amazon = d.station.filter((s) => (DS_FATTURATO as readonly string[]).includes(s.station)), altre = d.station.filter((s) => !(DS_FATTURATO as readonly string[]).includes(s.station));
  const somma = (k: "persone" | "lordo" | "netto" | "inLinea" | "meno" | "piu") => amazon.reduce((a, s) => a + s[k], 0);
  const righeAmazon = d.righe.filter((r) => (DS_FATTURATO as readonly string[]).includes(r.station));
  const diversi = righeAmazon.filter((r) => r.esito === "meno mesi" || r.esito === "più mesi");
  const senzaAmazon = d.senza.filter((s) => (DS_FATTURATO as readonly string[]).includes(s.station));
  const station = sp.station && d.station.some((s) => s.station === sp.station) ? sp.station : "";
  const soloDiversi = sp.esito === "diversi";
  const elenco: RigaTredicesima[] = d.righe.filter((r) => (station ? r.station === station : soloDiversi) && (!soloDiversi || r.esito === "meno mesi" || r.esito === "più mesi"));
  const organicoTesto = d.versioneOrganico ? `l'organico HR di dicembre ${d.anno}` : "l'organico HR di dicembre, che non è ancora caricato";

  const Tabella = ({ righe, totale }: { righe: StationTredicesime[]; totale: boolean }) => (
    <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
      <thead><tr>
        <ThSpiegato cosa="La station scritta sul cedolino (sede di lavoro)." da="PDF della tredicesima">Station</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Persone con un cedolino di tredicesima." come="Un cedolino per persona." da="PDF della tredicesima">Persone</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Persone della station nell'organico HR di dicembre, e quante di loro non hanno la tredicesima." come="Abbinate per codice fiscale o per matricola. «—» = organico non disponibile per questa station." da="file HR di dicembre (Buste paga → Organico e somministrati)">In organico</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Persone con i mesi pagati uguali a quelli attesi." come="Mesi attesi = mesi in forza nell'anno (almeno 15 giorni nel mese) × percentuale di orario. Tolleranza 0,15 mesi." da="cedolino e organico HR">Mesi giusti</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Persone pagate per meno o per più mesi di quelli attesi. È un segnale da guardare: cambi di orario durante l'anno e assenze che non maturano la tredicesima dall'organico non si vedono." come="Mesi del cedolino contro mesi attesi." da="cedolino e organico HR">Mesi che non tornano</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Tredicesima lorda: le voci «Tredicesima» e «Tredicesima E.d.r.»." come="Somma delle due voci di tutti i cedolini della station. Sotto, il peso sul totale delle 7 station." da="PDF della tredicesima">Lordo</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Netto pagato alle persone." come="Somma dei netti dei cedolini." da="PDF della tredicesima">Netto</ThSpiegato>
      </tr></thead>
      <tbody>
        {righe.map((s) => (
          <tr key={s.station}>
            <td><Link className="text-brand hover:underline" href={`${base}&station=${s.station}#elenco`}>{s.station}</Link></td>
            <td className="text-right font-mono">{s.persone}</td>
            <td className="text-right font-mono">{s.organico == null ? "—" : <>{s.organico}{s.senza ? <span className="text-warn"> ({s.senza} senza)</span> : null}</>}</td>
            <td className="text-right font-mono">{s.organico == null ? "—" : s.inLinea}</td>
            <td className="text-right font-mono">{s.organico == null ? "—" : s.meno + s.piu ? <Link className="text-brand hover:underline" href={`${base}&station=${s.station}&esito=diversi#elenco`}>{s.meno + s.piu}</Link> : 0}</td>
            <td className="text-right font-mono">{eur(s.lordo)}{totale && <div><Quota valore={s.lordo} base={somma("lordo")} su="del lordo delle 7 station" /></div>}</td>
            <td className="text-right font-mono">{eur(s.netto)}</td>
          </tr>
        ))}
      </tbody>
      {totale && <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{somma("persone")}</td><td className="text-right font-mono">{d.versioneOrganico ? amazon.reduce((a, s) => a + (s.organico ?? 0), 0) : "—"}</td><td className="text-right font-mono">{d.versioneOrganico ? somma("inLinea") : "—"}</td><td className="text-right font-mono">{d.versioneOrganico ? somma("meno") + somma("piu") : "—"}</td><td className="text-right font-mono">{eur(somma("lordo"))}</td><td className="text-right font-mono">{eur(somma("netto"))}</td></tr></tfoot>}
    </table></div>
  );

  return (
    <div className="flex flex-col gap-5">
      {testa("Chi ha avuto la tredicesima, per quanti mesi e quanto.")}
      {d.anni.length > 1 && <div className="flex flex-wrap gap-2 text-sm print:hidden" role="group" aria-label="Anno">{d.anni.map((a) => <Link key={a} href={`/personale-buste/tredicesime?anno=${a}`} aria-current={a === d.anno ? "true" : undefined} className={`inline-flex h-10 items-center rounded-full border px-4 font-semibold ${a === d.anno ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`}>{a}</Link>)}</div>}
      <p className="text-sm text-ink-muted">Questi importi <b>non si sommano</b> al costo di dicembre: una parte è già contata ogni mese. {d.caricatoIl && <>Caricate il {d.caricatoIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}.</>}</p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <NumeroDettaglio etichetta="Persone Amazon" valore={somma("persone")} href="#station" sotto={`${amazon.length} station`} anteprima={amazon.map((s) => [s.station, String(s.persone)])} guida={{ cosa: "Persone delle 7 station Amazon con un cedolino di tredicesima.", da: FONTE, come: "Un cedolino per persona. GLS è a parte, più sotto.", perche: "Per vedere se la tredicesima è arrivata a tutti." }} />
        <NumeroDettaglio etichetta="Lordo Amazon" valore={eur(somma("lordo"))} href="#station" sotto={`netto ${eur(somma("netto"))}`} anteprima={amazon.map((s) => [s.station, eur(s.lordo)])} guida={{ cosa: "Tredicesima lorda delle 7 station Amazon e, sotto, il netto pagato.", da: FONTE, come: "Lordo = voci «Tredicesima» e «Tredicesima E.d.r.». Netto = netto dei cedolini.", perche: "Sono i soldi usciti a dicembre per la tredicesima. Il costo è già contato mese per mese con il rateo." }} />
        <NumeroDettaglio etichetta="Chi non l'ha avuta" valore={d.versioneOrganico ? senzaAmazon.length : "—"} href="#senza" tono={senzaAmazon.length ? "danger" : undefined} sotto={d.versioneOrganico ? `organico di dicembre ${d.anno}` : "manca il file HR di dicembre"} anteprima={senzaAmazon.slice(0, 5).map((s) => [s.nome, s.station])} totaleRighe={senzaAmazon.length} guida={{ cosa: "Persone presenti nell'organico HR di dicembre che non hanno un cedolino di tredicesima.", da: `${FONTE}; ${organicoTesto}`, come: "Abbinamento per codice fiscale o, se è scritto in modo diverso, per matricola.", perche: "Chi è in forza deve riceverla: chi manca va chiesto all'ufficio paghe." }} />
        <NumeroDettaglio etichetta="Mesi che non tornano" valore={d.versioneOrganico ? diversi.length : "—"} href={`${base}&esito=diversi#elenco`} attivo={soloDiversi && !station} tono={diversi.length ? "warn" : undefined} sotto={d.versioneOrganico ? `${diversi.filter((r) => r.esito === "meno mesi").length} con mesi in meno, ${diversi.filter((r) => r.esito === "più mesi").length} con mesi in più` : undefined} anteprima={diversi.slice(0, 5).map((r) => [r.nome, `${mesi(r.mesi)} su ${mesi(r.attesi)}`])} totaleRighe={diversi.length} guida={{ cosa: "Persone pagate per un numero di mesi diverso da quello atteso.", da: `${FONTE}; ${organicoTesto}`, come: "Mesi attesi = mesi in forza nell'anno (almeno 15 giorni nel mese) × percentuale di orario. Tolleranza 0,15.", perche: "È un segnale da guardare, non un errore certo: cambi di orario durante l'anno e assenze che non maturano la tredicesima dall'organico non si vedono." }} />
      </div>

      <section id="station" className="scroll-mt-4 card p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">Amazon, station per station<Guida cosa="Per ogni station Amazon: quante persone hanno la tredicesima, quante sono in organico, i mesi pagati contro quelli attesi, lordo e netto." da={`${FONTE}; ${organicoTesto}`} come="I mesi attesi sono i mesi in forza nell'anno (almeno 15 giorni nel mese) per la percentuale di orario. Le percentuali piccole sono il peso della station sul lordo delle 7 station." perche="Per controllare la tredicesima prima che lo chieda una persona." /></h2>
        <Tabella righe={amazon} totale />
      </section>

      {altre.length > 0 && (
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">GLS<Guida cosa="Le tredicesime di GLS: solo autisti, team leader e supervisor, come nell'archivio dei cedolini." da={FONTE} come="GLS non è nell'organico HR delle station Amazon: il confronto dei mesi qui non si fa («—» vuol dire dato mancante, non zero)." perche="GLS è un altro cliente: i suoi numeri non si sommano a quelli di Amazon." /></h2>
          <Tabella righe={altre} totale={false} />
        </section>
      )}

      {d.versioneOrganico && (
        <section id="senza" className="scroll-mt-4 card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Chi è in organico e non l&apos;ha avuta<Guida cosa="Le persone dell'organico HR di dicembre senza un cedolino di tredicesima." da={`${FONTE}; ${organicoTesto}`} come="Abbinamento per codice fiscale o per matricola." perche="Chi è in forza deve riceverla." /></h2>
          {senzaAmazon.length === 0 ? <p className="mt-1 text-sm text-ok">✓ Nessuno: tutte le persone dell&apos;organico di dicembre hanno la tredicesima.</p> : (
            <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><ThSpiegato cosa="Cognome e nome dall'organico HR." da="file HR di dicembre">Persona</ThSpiegato><ThSpiegato cosa="Station dell'organico HR." da="file HR di dicembre">Station</ThSpiegato><ThSpiegato cosa="Data di assunzione." da="file HR di dicembre">Assunzione</ThSpiegato><ThSpiegato cosa="Data di cessazione, se c'è." da="file HR di dicembre">Cessazione</ThSpiegato></tr></thead>
              <tbody>{senzaAmazon.map((s) => <tr key={s.station + s.matricola}><td>{s.nome}</td><td>{s.station}</td><td>{data(s.dataAssunzione)}</td><td>{data(s.dataCessazione)}</td></tr>)}</tbody>
              <tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(senzaAmazon.length, "persona", "persone")}</td><td></td><td></td></tr></tfoot>
            </table></div>
          )}
        </section>
      )}

      {(station || soloDiversi) && (
        <section id="elenco" className="scroll-mt-4 card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">{station ? `Tredicesime di ${station}` : "Tutte le station"}{soloDiversi ? ": mesi che non tornano" : ""}<Guida cosa="Una riga per persona: mesi pagati, mesi attesi, lordo e netto. Il nome apre il cedolino voce per voce." da={`${FONTE}; ${organicoTesto}`} come="Mesi pagati = quantità della voce «Tredicesima». Mesi attesi = mesi in forza nell'anno × percentuale di orario." perche="Per rispondere a una persona che chiede della sua tredicesima e per guardare i casi segnalati." /></h2>
          <div className="mt-1 flex flex-wrap gap-2 text-sm print:hidden">
            {station && <Link href={`${base}&station=${station}${soloDiversi ? "" : "&esito=diversi"}#elenco`} className="btn-secondary">{soloDiversi ? "Mostra tutti" : "Solo chi non torna"}</Link>}
            <Link href={`${base}#station`} className="btn-secondary">Chiudi l&apos;elenco</Link>
          </div>
          {elenco.length === 0 ? <p className="mt-2 text-sm text-ink-muted">Niente con questi filtri.</p> : (
            <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Nome scritto sul cedolino. Apre il cedolino voce per voce." da="PDF della tredicesima">Persona</ThSpiegato>
                <ThSpiegato cosa="Station del cedolino." da="PDF della tredicesima">Station</ThSpiegato>
                <ThSpiegato cosa="Data di assunzione scritta sul cedolino." da="PDF della tredicesima">Assunzione</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Percentuale di orario. «pieno» = tempo pieno, «—» = persona non trovata nell'organico." da="file HR di dicembre">Orario</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Mesi di tredicesima pagati, già ridotti per il part-time." come="Quantità della voce «Tredicesima»." da="PDF della tredicesima">Mesi pagati</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Mesi che ci si aspetta." come="Mesi in forza nell'anno (almeno 15 giorni nel mese) × percentuale di orario." da="file HR di dicembre">Mesi attesi</ThSpiegato>
                <ThSpiegato cosa="In linea, meno mesi, più mesi, oppure non confrontabile quando manca uno dei due dati." come="Differenza oltre 0,15 mesi." da="cedolino e organico HR">Esito</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Voci «Tredicesima» e «Tredicesima E.d.r.»." da="PDF della tredicesima">Lordo</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Netto pagato." da="PDF della tredicesima">Netto</ThSpiegato>
              </tr></thead>
              <tbody>
                {elenco.map((r) => (
                  <tr key={r.id}>
                    <td><Link className="text-brand hover:underline" href={`${base}&id=${r.id}`}>{r.nome}</Link>{r.daControllare && <span className="ml-1 text-xs text-warn">da guardare sul PDF</span>}</td>
                    <td>{r.station}</td><td>{data(r.dataAssunzione)}</td>
                    <td className="text-right font-mono">{r.pctPt == null ? "—" : r.pctPt > 0 && r.pctPt < 100 ? `${r.pctPt.toLocaleString("it-IT", { useGrouping: "always" })}%` : "pieno"}</td>
                    <td className="text-right font-mono">{mesi(r.mesi)}</td><td className="text-right font-mono">{mesi(r.attesi)}</td>
                    <td className={r.esito === "meno mesi" || r.esito === "più mesi" ? "text-warn" : r.esito === "non confrontabile" ? "text-ink-muted" : ""}>{r.esito}</td>
                    <td className="text-right font-mono">{eur(r.lordo)}</td><td className="text-right font-mono">{eur(r.netto)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{quante(elenco.length, "persona", "persone")}</td><td></td><td></td><td></td><td></td><td className="text-right font-mono">{eur(sommaDi(elenco, (r) => r.lordo))}</td><td className="text-right font-mono">{eur(sommaDi(elenco, (r) => r.netto))}</td></tr></tfoot>
            </table></div>
          )}
        </section>
      )}
    </div>
  );
}
