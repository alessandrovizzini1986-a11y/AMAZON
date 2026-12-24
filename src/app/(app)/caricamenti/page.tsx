import { CaricaQualsiasi } from "./CaricaQualsiasi";
import Link from "next/link";
import { requireGiro } from "@/lib/portale-sync/server";
import { apreFileGls } from "@/lib/gls/accesso";
import { pagineApribili } from "@/components/navModel";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { PallinoSemaforo } from "@/components/Semaforo";
import { BarrePezzi, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { dataLeggibile } from "@/domain/semafori";
import { gma, nonLettiInParole } from "@/domain/completezza";
import { caricamenti, caricamentiSenzaScadenza } from "@/lib/caricamenti";
import { registroCompletezza } from "@/lib/completezza";
import { meseLungo, RegistroCompletezza } from "./Registro";
import { dominiVisibili, eAltri, fileVisibili, gruppiConDati, pl, registroVisibile, sintesiFile, sintesiRegistro, STATI_FILE, statoDi, type StatoFile } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Carica un file — FleetDSP" };

const CHI = { tu: "Lo carichi tu", sessione: "Lo dai a Claude", "da solo": "Si aggiorna da solo" } as const;
const SEZIONI = ["registro", "file"] as const;

/**
 * Un numero di sintesi in testa alla pagina: porta alla sezione che lo spiega. Verso un punto della stessa pagina è un <a>
 * vero (il browser avvisa del cambio di ancora e la sezione chiusa si apre da sola); verso un altro indirizzo è un Link.
 */
function Numero({ href, etichetta, valore, tono = "", children }: { href: string; etichetta: string; valore: number | null; tono?: string; children?: React.ReactNode }) {
  const classe = "flex flex-col gap-0.5 rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken md:p-4";
  const dentro = (
    <>
      <span className="text-sm text-ink-muted">{etichetta}</span>
      <span className={`text-[26px] font-semibold leading-tight tracking-tight tabular-nums md:text-[32px] ${tono}`}>{valore === null ? <span className="text-ink-faint">—</span> : valore.toLocaleString("it-IT")}</span>
      {children}
    </>
  );
  return href.startsWith("#") ? <a href={href} className={classe}>{dentro}</a> : <Link href={href} className={classe}>{dentro}</Link>;
}

export default async function CaricamentiPage({ searchParams }: { searchParams: Promise<{ stato?: string; sezione?: string; chi?: string }> }) {
  // il titolare e, dal 24/12/2026, chi fa il giro del portale: lui vede solo i file e i dati delle pagine che apre
  const user = await requireGiro(), titolare = !!user.superAdmin;
  const chi = { titolare, apribili: pagineApribili(user, await apreFileGls(user)) };
  // il registro si legge una volta sola: dice anche quali file sono indietro
  const [intero, senzaScadenza] = await Promise.all([registroCompletezza(), caricamentiSenzaScadenza()]);
  // da qui in giù solo le righe di chi guarda: anche i numeri in testa e le barre si contano su quelle
  const tutti = fileVisibili([...(await caricamenti(intero)), ...senzaScadenza], chi);
  const registro = registroVisibile(intero, chi), visibili = dominiVisibili(chi);
  const sp = await searchParams;
  const filtro = sp.stato && sp.stato in STATI_FILE ? (sp.stato as StatoFile) : null;
  // «Da dare a Claude» è un filtro sulle stesse righe, non un elenco a parte
  const aClaude = titolare && !filtro && sp.chi === "sessione", nClaude = tutti.filter((x) => x.chi === "sessione").length;
  const scelto = filtro ? STATI_FILE[filtro] : aClaude ? "Da dare a Claude" : null;
  // ?sezione=registro apre il registro, ?sezione=file (o un filtro di stato) apre i file: gli indirizzi di sempre
  const sezione = SEZIONI.find((x) => x === sp.sezione) ?? null;
  const c = filtro ? tutti.filter((x) => statoDi(x) === filtro) : aClaude ? tutti.filter((x) => x.chi === "sessione") : tutti;
  const gruppi = [...new Set(c.map((x) => x.gruppo))];
  const corrente = registro.mostrati.at(-1) ?? registro.oggi.slice(0, 7);
  const sr = sintesiRegistro(registro.righe, corrente, registro.nonLetti), sf = sintesiFile(tutti), parti = gruppiConDati(sr);
  // «nessuno» e «niente manca» si dicono solo se il registro si è letto tutto
  const nonLetti = nonLettiInParole(registro.nonLetti);
  const href = (f: StatoFile | null) => (f && f !== filtro ? `/caricamenti?sezione=file&stato=${f}#elenco` : "/caricamenti?sezione=file#elenco");
  const da = "l'ultimo periodo salvato da ogni caricamento";
  const daRegistro = "il registro di completezza e l'elenco dei file, tutti e due in questa pagina";
  const pillola = (attiva: boolean) => `inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1 text-sm ${attiva ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised hover:border-brand hover:text-brand"}`;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/caricamenti" title="Carica un file" subtitle={titolare ? "Trascinalo qui sotto: il sito capisce dove va. Più giù trovi cosa c'è, cosa manca e dove si carica ogni file." : "Trascinalo qui sotto: il sito capisce dove va. Più giù trovi cosa c'è e cosa manca, per le pagine che apri tu."} />

      <CaricaQualsiasi titolare={titolare} />

      {/* chi non apre nessuna pagina con dati da seguire non legge «zero mancano»: glielo si dice */}
      {parti.length === 0 && <p className="card p-4 text-sm text-ink-muted">Nelle pagine che apri tu non ci sono dati con una scadenza da seguire: qui non posso dirti cosa manca.</p>}
      {parti.length > 0 && <section className="card p-4 md:p-5" aria-label="Cosa c'è e cosa manca">
        <h2 className="mb-1 text-[19px] font-semibold">Cosa c&apos;è e cosa manca<span className="font-normal text-ink-muted"> · oggi, {gma(registro.oggi)}</span><Guida
          cosa={`Quattro numeri sullo stato dei dati ${titolare ? "del sito" : "delle pagine che apri"}: quanti mancano oltre la scadenza (punti ciechi), quanti sono in regola, quanti si aspettano per il mese in corso e quanti file hanno l'ultimo periodo vecchio. Sotto, gli stessi dati divisi per parte del sito.`}
          da={daRegistro}
          come="I primi tre contano le righe del registro di completezza: una riga è un dato per una station (per esempio «Presenze SIC, DLO2»). Punto cieco = riga con almeno un mese oltre la scadenza; in regola = tutte le altre; atteso = il mese in corso non è ancora dovuto. «File indietro» conta i file dell'elenco che dovevano già arrivare: valgono le stesse scadenze del registro, guardando solo l'ultimo periodo dovuto (un buco più vecchio resta un punto cieco, ma non fa di un file un file indietro). Un dato che manca non vale zero: i conti che ne dipendono sono stime."
          perche="Per sapere in una schermata se c'è qualcosa da caricare, prima di aprire le tabelle. Ogni numero apre il suo elenco." /></h2>
        {nonLetti && <p className="mt-2 rounded-control border border-warn bg-warn-soft px-4 py-3 text-sm text-warn">Adesso non riesco a leggere: {nonLetti}. Non so dire se manca qualcosa, e nei numeri qui sotto questi dati non ci sono: riprova tra qualche minuto.</p>}
        <div className="mb-4 mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero href="#punti-ciechi" etichetta="Punti ciechi" valore={sr.ciechi || !nonLetti ? sr.ciechi : null} tono={sr.ciechi ? "text-danger" : "text-ok"}>
            <span className="text-xs text-ink-muted">{sr.ciechi ? <>dati che mancano oltre la scadenza: {sr.datiCiechi.slice(0, 2).join(", ")}{eAltri(sr.datiCiechi.length - 2)}</> : nonLetti ? "non li ho potuti contare tutti" : titolare ? "nessun dato manca oltre la scadenza" : "nessun dato delle tue pagine manca oltre la scadenza"}</span>
          </Numero>
          <Numero href="/caricamenti?sezione=registro#registro-tabelle" etichetta="Dati in regola" valore={sr.inRegola}>
            <span className="text-xs text-ink-muted">su {pl(sr.righe, "riga", "righe")} del registro (un dato per una station)</span>
          </Numero>
          <Numero href="/caricamenti?sezione=registro#registro-tabelle" etichetta={`Attesi per ${meseLungo(corrente)}`} valore={sr.attesi}>
            <span className="text-xs text-ink-muted">non ancora dovuti{sr.utili ? <> · <b className="text-warn">{sr.utili} già utili ora</b> (tracking, dal 20)</> : null}</span>
          </Numero>
          <Numero href={`/caricamenti?sezione=file&stato=${sf.indietro || !sf.mai ? "indietro" : "mai"}#elenco`} etichetta="File indietro" valore={sf.indietro} tono={sf.indietro ? "text-warn" : ""}>
            <span className="text-xs text-ink-muted">{sf.mai ? <>{pl(sf.mai, "mai caricato", "mai caricati")} · </> : null}{sf.dubbio ? <>{pl(sf.dubbio, "non controllato", "non controllati")} · </> : null}{sf.ok} a posto su {pl(sf.conScadenza, "file", "file")} con una scadenza</span>
          </Numero>
        </div>
        <figure className="m-0">
          <figcaption className="mb-2 text-sm font-semibold">Dati in regola e dati che mancano, per parte del sito</figcaption>
          <BarrePezzi largoNome={64} descrizione="Righe del registro di completezza per parte del sito: in regola e oltre la scadenza."
            serie={[{ nome: "In regola", colore: COLORI.blu }, { nome: "Mancano oltre la scadenza", colore: COLORI.rosso }]}
            righe={parti.map((g) => ({ nome: g.gruppo, parti: [g.inRegola, g.ciechi], href: `/caricamenti?sezione=registro#registro-${g.gruppo.toLowerCase()}`, dopo: g.ciechi ? pl(g.ciechi, "manca", "mancano") : g.nonLetti ? "non lo so" : "niente manca" }))} />
          <VediNumeri colonne={["Parte del sito", "Righe", "In regola", "Mancano", `Attesi per ${meseLungo(corrente)}`]}
            righe={parti.map((g) => [g.gruppo, g.righe, g.inRegola, g.ciechi, g.attesi])} totale={["Totale", sr.righe, sr.inRegola, sr.ciechi, sr.attesi]}
            nota="Una riga è un dato per una station. Ogni barra apre la griglia dei mesi di quella parte." />
        </figure>
      </section>}

      {parti.length > 0 && <RegistroCompletezza r={registro} s={sr} aperto={sezione === "registro"} visibili={visibili} titolare={titolare} />}

      {sf.tutti > 0 && <section id="file" className="flex scroll-mt-28 flex-col gap-3">
        <h2 className="text-[19px] font-semibold">File, uno per uno<Guida cosa={`${titolare ? "Tutti i file che alimentano il sito" : "I file che si caricano nelle pagine che apri"}, divisi per parte, con l'ultimo periodo caricato, chi lo carica e dove.`} da={da}
          come={`Per ogni file si legge il mese o il giorno più recente tra i dati salvati. «Indietro» = l'ultimo periodo dovuto non c'è: basta una station senza. Le scadenze sono quelle del registro di completezza; i file che nel registro non ci sono (per esempio il forecast o l'anagrafica) hanno un numero di giorni loro. La scadenza di ogni file è scritta nella riga. «Mai caricati» = il sito non ha nessun dato di quel file. «Senza scadenza» = nessuno ha deciso entro quando deve arrivare: si vede solo fino a dove arriva, e non conta mai tra i file indietro.${titolare ? " «Da dare a Claude» = i file che lavora la sessione, con cosa ti torna indietro." : ""} I pulsanti qui sotto filtrano l'elenco.`}
          perche="Per sapere a colpo d'occhio cosa manca prima di guardare i numeri, e andare alla pagina giusta." /></h2>
        <nav aria-label="Filtra i file per stato" className="flex items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] print:hidden [&::-webkit-scrollbar]:hidden">
          <Link href="/caricamenti?sezione=file#elenco" aria-current={!scelto ? "true" : undefined} className={pillola(!scelto)}>Tutti · {sf.tutti}</Link>
          {(Object.keys(STATI_FILE) as StatoFile[]).filter((f) => f !== "dubbio" || sf.dubbio || filtro === f).map((f) => <Link key={f} href={href(f)} aria-current={filtro === f ? "true" : undefined} className={pillola(filtro === f)}>{STATI_FILE[f]} · {sf[f]}</Link>)}
          {titolare && <Link href={aClaude ? "/caricamenti?sezione=file#elenco" : "/caricamenti?sezione=file&chi=sessione#elenco"} aria-current={aClaude ? "true" : undefined} className={pillola(aClaude)}>Da dare a Claude · {nClaude}</Link>}
        </nav>
        <div id="elenco" className="flex scroll-mt-28 flex-col gap-3">
          {scelto && <p className="text-sm text-ink-muted"><b className="text-ink">{scelto} — {pl(c.length, "file", "file")}</b><Link href="/caricamenti?sezione=file#elenco" className="ml-3 text-brand underline">togli il filtro</Link>{aClaude && <span className="block">Non si caricano nelle pagine: li dai a Claude nella sessione di lavoro. Nella colonna «Dove si carica» c&apos;è cosa ti torna indietro.</span>}</p>}
          {scelto && c.length === 0 && <p className="card p-4 text-sm text-ink-muted">Nessun file in questo stato.</p>}
          {gruppi.map((gr) => {
            const righe = c.filter((x) => x.gruppo === gr);
            const n = sintesiFile(righe);
            return (
              <Esplodi key={gr} id={`file-${gr.toLowerCase()}`} aperto={sezione === "file" || !!scelto} titolo={`${gr}: i file`}
                riassunto={<>{pl(n.tutti, "file", "file")}{scelto ? ` (${scelto.replace(/^./, (x) => x.toLowerCase())})` : ""}{n.conScadenza ? <> · {n.ok} a posto</> : null}{n.indietro ? <> · <b className="text-warn">{n.indietro} indietro</b></> : null}{n.mai ? <> · {pl(n.mai, "mai caricato", "mai caricati")}</> : null}{n.dubbio ? <> · {pl(n.dubbio, "non controllato", "non controllati")}</> : null}{n.senza && filtro !== "senza" ? <> · {n.senza} senza scadenza</> : null}</>}>
                {/* una «i» per riquadro (giro del 18/12/2026): quella di ogni file è diventata la riga piccola sotto il nome e l'elenco chiuso in fondo */}
                <p className="mb-2 text-sm text-ink-muted">Sotto il nome di ogni file c&apos;è a cosa serve.<Guida cosa={`I file della parte "${gr}" del sito, con l'ultimo periodo caricato. Sotto il nome di ogni file c'è a cosa serve.`} da={da} come="Per ogni file si legge il mese o il giorno più recente tra i dati salvati. «Indietro» = l'ultimo periodo dovuto non c'è, anche per una station sola: sotto c'è scritto quale. La scadenza è sotto «Ogni». Il conto preciso di ogni file è in fondo, in «Come si legge ogni file»." perche="Per sapere a colpo d'occhio cosa manca prima di guardare i numeri." /></p>
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Il file e, sotto in piccolo, a cosa serve." da="l'elenco dei file che il sito segue">File</ThSpiegato>
                    <ThSpiegato cosa="Ogni quanto arriva il file e, sotto in piccolo, entro quando deve arrivare." come="La scadenza è quella del registro di completezza; per i file che nel registro non ci sono è un numero di giorni dalla fine dell'ultimo periodo." da="il registro di completezza e l'elenco dei file che il sito segue">Ogni</ThSpiegato>
                    <ThSpiegato cosa="L'ultimo periodo salvato sul sito." come="Il mese o il giorno più recente tra i dati che quel file riempie." da={da}>Caricato fino a</ThSpiegato>
                    <ThSpiegato cosa="A posto, indietro, mai caricato, o senza scadenza." come="Senza scadenza = nessuno ha deciso entro quando deve arrivare: conta solo la data. Indietro = l'ultimo periodo dovuto non c'è, anche per una station sola: sotto c'è scritto quale station e quale periodo. Mai caricato = il sito non ha nessun dato di quel file." da="le scadenze del registro di completezza">Stato</ThSpiegato>
                    <ThSpiegato cosa={titolare ? "Chi lo carica: tu, la sessione di lavoro con Claude, oppure si aggiorna da solo." : "Se lo carichi tu, oppure se si aggiorna da solo."} da="l'elenco dei file che il sito segue">Chi</ThSpiegato>
                    <ThSpiegato cosa="La pagina del sito dove va caricato." da="l'elenco dei file che il sito segue">Dove si carica</ThSpiegato>
                    <th />
                  </tr></thead>
                  <tbody>
                    {righe.map((x) => (
                      <tr key={x.id}>
                        <td className="font-semibold">{x.file}{x.guida.perche && <span className="mt-0.5 block text-xs font-normal leading-snug text-ink-muted">{x.guida.perche}</span>}</td>
                        <td>{x.ogni}{x.scadenza && <span className="block text-xs text-ink-muted">{x.scadenza}</span>}</td>
                        <td className="font-semibold">{x.nonLetto ? <>—<span className="block text-xs font-normal text-ink-muted">non riesco a leggerlo</span></> : dataLeggibile(x.finoA)}</td>
                        <td>{x.senzaScadenza ? <span className="text-xs text-ink-muted">senza scadenza</span> : x.nonControllato ? <span className="text-xs text-ink-muted">non controllato</span> : <PallinoSemaforo livello={x.stato} etichetta={x.stato === "guarda" ? "indietro" : x.stato === "nd" ? "mai caricato" : "a posto"} />}{x.nota && <span className={`mt-0.5 block text-xs leading-snug ${x.stato === "guarda" ? "text-warn" : "text-ink-muted"}`}>{x.nota}</span>}</td>
                        <td className="text-xs">{CHI[x.chi]}</td>
                        <td className="text-xs text-ink-muted">{x.dove}</td>
                        <td>{x.href && <Link className="btn-secondary" href={x.href}>{x.chi === "tu" ? "Carica" : "Apri"}</Link>}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr>
                    <td className="font-semibold">Totale: {pl(n.tutti, "file", "file")}</td><td /><td />
                    <td className="text-xs">{n.ok} a posto · {n.indietro} indietro · {n.mai} mai caricati{n.dubbio ? ` · ${n.dubbio} non controllati` : ""} · {n.senza} senza scadenza</td>
                    <td /><td /><td />
                  </tr></tfoot>
                </table>
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-brand">Come si legge ogni file ({righe.length})</summary>
                  <ul className="mt-2 flex flex-col gap-1.5 text-ink-muted">
                    {righe.map((x) => (
                      <li key={x.id}><b className="text-ink">{x.file}.</b> {x.guida.cosa} Viene da: {x.guida.da}.{x.guida.come ? ` Come si calcola: ${x.guida.come}` : ""}{x.scadenza ? ` Scadenza: ${x.scadenza}.` : ""}</li>
                    ))}
                  </ul>
                </details>
              </Esplodi>
            );
          })}
        </div>
      </section>}
    </div>
  );
}
