import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader, StatusBadge } from "@/components/ui";
import { NON_GIUSTIFICATIVI, STATIONS } from "@/domain/presenze/regole";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import {
  aggiungiDispatcher, aggiungiGiustificativo, attivaDispatcher, attivaGiustificativo,
  eliminaDispatcher, eliminaGiustificativo, salvaReferenti,
} from "./actions";
import { sintesiConfigurazione } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Configurazione presenze — FleetDSP" };

/** Un numero della testa: tutto il riquadro porta alla sezione che lo spiega (un collegamento a una sezione chiusa la apre). */
function Numero({ etichetta, valore, unita, sotto, href, porta }: { etichetta: string; valore: string; unita?: string; sotto?: React.ReactNode; href: string; porta: string }) {
  return (
    <a href={href} className="flex min-w-0 flex-col rounded-control border border-line bg-surface p-2.5 hover:bg-surface-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:p-3">
      <span className="flex items-baseline justify-between gap-2 text-[13px] font-semibold leading-snug text-ink-muted">{etichetta}<span aria-hidden className="text-brand sm:hidden">→</span></span>
      <span className="mt-0.5 text-[26px] font-bold leading-[1.1] tracking-[-0.02em] tabular-nums text-ink md:text-[32px]">{valore}{unita && <span className="ml-1 text-[0.5em] font-semibold tracking-normal text-ink-muted">{unita}</span>}</span>
      {sotto && <span className="mt-0.5 block min-w-0 break-words text-[13px] leading-snug text-ink-muted sm:mt-1">{sotto}</span>}
      <span className="mt-auto pt-1.5 text-xs font-semibold text-brand max-sm:hidden">{porta} <span aria-hidden>→</span></span>
    </a>
  );
}

export default async function ConfigurazionePresenzePage() {
  const user = await requireUser();
  assertCan(user, "presenze.config");
  const [referenti, dispatcher, giustificativi] = await Promise.all([
    db.presenzeReferente.findMany(),
    db.presenzeDispatcher.findMany({ orderBy: [{ cognome: "asc" }, { nome: "asc" }] }),
    db.presenzeGiustificativo.findMany({ orderBy: { codice: "asc" } }),
  ]);
  const ref = Object.fromEntries(referenti.map((r) => [r.station, r.nome]));
  const s = sintesiConfigurazione(STATIONS, referenti, dispatcher, giustificativi);
  const spenti = (n: number, uno: string, tanti: string) => (n ? ` · ${n} ${n === 1 ? uno : tanti}` : "");
  const quanti = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Persone · Presenze · solo admin"
        title="Configurazione dei controlli"
        subtitle="Referenti da salutare nei messaggi Teams, dispatcher esclusi dagli alert e codici della riga RIPOSO che giustificano il giorno. Le modifiche valgono dal prossimo controllo."
      />

      <section className="card -mt-3 p-4 md:p-5" aria-label="La configurazione in sintesi">
        <h2 className="mb-2.5 text-[17px] font-semibold leading-snug md:text-[19px]">La configurazione in sintesi<Guida
          cosa="Quattro numeri su quello che i controlli delle presenze usano oggi: referenti, dispatcher, addetti ai mezzi e giustificativi. Ognuno apre la sua sezione qui sotto, dove si modifica."
          da="Gli elenchi tenuti in questa pagina dagli amministratori."
          come="Referenti = station con un nome scritto, sulle 7 station. Dispatcher e addetti ai mezzi = persone attive dell'elenco. Giustificativi = codici attivi. Quelli disattivati restano in elenco ma i controlli non li usano."
          perche="Per vedere in una schermata se la configurazione è completa, prima di aprire gli elenchi." /></h2>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          <Numero href="#referenti" porta="Apri i referenti" etichetta="Station con un referente" valore={String(s.conReferente)} unita={`su ${STATIONS.length}`}
            sotto={s.senzaReferente.length ? <>senza nome: <b className="font-semibold text-ink">{s.senzaReferente.join(", ")}</b></> : "tutte hanno un nome"} />
          <Numero href="#dispatcher" porta="Apri l'elenco" etichetta="Dispatcher attivi" valore={String(s.dispatcherAttivi)}
            sotto={<>esclusi da ogni alert{spenti(s.dispatcherSpenti, "disattivato", "disattivati")}</>} />
          <Numero href="#dispatcher" porta="Apri l'elenco" etichetta="Addetti ai mezzi attivi" valore={String(s.mezziAttivi)}
            sotto={<>non si chiede «cosa ha fatto?»{spenti(s.mezziSpenti, "disattivato", "disattivati")}</>} />
          <Numero href="#giustificativi" porta="Apri i codici" etichetta="Giustificativi attivi" valore={String(s.giustificativiAttivi)}
            sotto={<>codici della riga RIPOSO{spenti(s.giustificativiSpenti, "disattivato", "disattivati")}</>} />
        </div>
      </section>

      <Esplodi id="referenti" titolo="Referenti Ops per station"
        riassunto={s.senzaReferente.length ? <>{s.conReferente} station su {STATIONS.length} hanno un nome · mancano <b>{s.senzaReferente.join(", ")}</b></> : `Tutte le ${STATIONS.length} station hanno un nome.`}>
        <p className="mb-3 text-sm text-ink-muted">Il messaggio inizia con &quot;Ciao &lt;nome&gt;&quot;; se il campo è vuoto, solo &quot;Ciao&quot;.<Guida cosa="Per ogni station, il nome della persona da salutare nei messaggi Teams." da="I nomi scritti in questa pagina dagli amministratori." perche="Così i messaggi dei controlli escono già con il saluto giusto." /></p>
        <form action={salvaReferenti} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {STATIONS.map((st) => (
            <label key={st} className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-ink-muted">{st}
              <input className="input h-10" name={st} defaultValue={ref[st] ?? ""} placeholder="es. Marco" maxLength={80} />
            </label>
          ))}
          <div className="flex items-end gap-2"><button className="btn-primary h-10">Salva referenti</button> <Aiuto k="presenze.config.referenti" /></div>
        </form>
      </Esplodi>

      <Esplodi id="dispatcher" titolo="Dispatcher e addetti ai mezzi"
        riassunto={dispatcher.length ? <>{s.dispatcherAttivi} dispatcher e {quanti(s.mezziAttivi, "addetto", "addetti")} ai mezzi, attivi{spenti(s.dispatcherSpenti + s.mezziSpenti, "disattivato", "disattivati")} · {quanti(dispatcher.length, "persona", "persone")} in elenco</> : "Elenco vuoto: nessuno è escluso dagli alert."}>
        <p className="mb-3 text-sm text-ink-muted"><b>Dispatcher</b>: esclusi da ogni alert del controllo con Amazon (nessuna trasferta dovuta). <b>Addetto ai mezzi</b>: sposta i furgoni, quindi Amazon non lo vede in rotta per mestiere: non si chiede più «cosa ha fatto?» (+1 e H), gli altri controlli restano. Riconosciuti per nome e cognome, in qualsiasi ordine e senza accenti, in tutte le station (la station qui è solo un promemoria).<Guida cosa="Le persone che non guidano in rotta: dispatcher e addetti ai mezzi. Nei numeri contano solo quelle attive." da="L'elenco tenuto in questa pagina dagli amministratori." come="I controlli le riconoscono per nome e cognome, in qualsiasi ordine e senza accenti, in tutte le station." perche="Senza questo elenco i controlli con Amazon le segnalerebbero ogni volta per niente." /></p>
        <form action={aggiungiDispatcher} className="mb-4 flex flex-wrap items-end gap-3">
          <input className="input h-10 w-full sm:w-48" name="cognome" placeholder="Cognome *" required minLength={2} aria-label="Cognome" />
          <input className="input h-10 w-full sm:w-48" name="nome" placeholder="Nome *" required minLength={2} aria-label="Nome" />
          <select className="input h-10 w-full sm:w-52" name="station" defaultValue="" aria-label="Station (facoltativa)">
            <option value="">Station (facoltativa)</option>
            {STATIONS.map((st) => <option key={st}>{st}</option>)}
          </select>
          <select className="input h-10 w-full sm:w-48" name="ruolo" defaultValue="DISPATCHER" aria-label="Ruolo">
            <option value="DISPATCHER">Dispatcher</option>
            <option value="MEZZI">Addetto ai mezzi</option>
          </select>
          <span className="flex items-center gap-2"><button className="btn-primary h-10">Aggiungi</button> <Aiuto k="presenze.config.lista" /></span>
        </form>
        {dispatcher.length === 0 ? <p className="text-sm text-ink-muted">Nessuna persona in elenco.</p> : (
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Il cognome, come è scritto nel tracking." come="I controlli non guardano maiuscole, accenti e ordine tra nome e cognome.">Cognome</ThSpiegato>
                <ThSpiegato cosa="Il nome, come è scritto nel tracking.">Nome</ThSpiegato>
                <ThSpiegato cosa="Dispatcher = escluso da ogni alert del controllo con Amazon. Addetto ai mezzi = non si chiede «cosa ha fatto?» quando Amazon non lo vede in rotta; gli altri controlli restano.">Ruolo</ThSpiegato>
                <ThSpiegato cosa="La station dove lavora di solito. È solo un promemoria: la persona è riconosciuta in tutte le station.">Station</ThSpiegato>
                <ThSpiegato cosa="Attivo = i controlli lo usano. Disattivato = resta in elenco ma i controlli lo trattano come tutti gli altri.">Stato</ThSpiegato>
                <th><span className="sr-only">Azioni</span></th>
              </tr></thead>
              <tbody>
                {dispatcher.map((d) => (
                  <tr key={d.id}>
                    <td className="font-semibold">{d.cognome}</td><td>{d.nome}</td><td>{d.ruolo === "MEZZI" ? "Addetto ai mezzi" : "Dispatcher"}</td><td>{d.station ?? "—"}</td>
                    <td><StatusBadge tone={d.attivo ? "ok" : "neutral"}>{d.attivo ? "attivo" : "disattivato"}</StatusBadge></td>
                    <td>
                      <div className="flex gap-2">
                        <form action={attivaDispatcher.bind(null, d.id)}><button className="btn-secondary px-2 py-1 text-xs">{d.attivo ? "Disattiva" : "Riattiva"}</button></form>
                        <form action={eliminaDispatcher.bind(null, d.id)}><button className="btn-secondary px-2 py-1 text-xs text-danger">Elimina</button></form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td>Totale</td>
                  <td>{quanti(dispatcher.length, "persona", "persone")}</td>
                  <td>{s.dispatcherAttivi + s.dispatcherSpenti} dispatcher · {quanti(s.mezziAttivi + s.mezziSpenti, "addetto", "addetti")} ai mezzi</td>
                  <td></td>
                  <td>{quanti(s.dispatcherAttivi + s.mezziAttivi, "attivo", "attivi")}{spenti(s.dispatcherSpenti + s.mezziSpenti, "disattivato", "disattivati")}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Esplodi>

      <Esplodi id="giustificativi" titolo="Giustificativi della riga RIPOSO"
        riassunto={giustificativi.length ? <>{quanti(s.giustificativiAttivi, "codice attivo", "codici attivi")}{spenti(s.giustificativiSpenti, "disattivato", "disattivati")}</> : "Nessun codice: nessun giorno è giustificato dalla riga RIPOSO."}>
        <p className="mb-3 text-sm text-ink-muted">Se nella riga RIPOSO (o in un commento della cella) c&apos;è uno di questi codici, il giorno non va in alert. Non sono giustificativi: {NON_GIUSTIFICATIVI.join(", ")}.<Guida cosa="I codici che, scritti nella riga RIPOSO del tracking, giustificano il giorno. Nei numeri contano solo quelli attivi." da="L'elenco tenuto in questa pagina dagli amministratori." come="Se nella riga RIPOSO o in un commento della cella c'è uno di questi codici, il giorno non va in alert." perche="Per non chiedere agli Ops conto di giorni che hanno già una spiegazione." /></p>
        <form action={aggiungiGiustificativo} className="mb-4 flex flex-wrap items-end gap-3">
          <input className="input h-10 w-full uppercase sm:w-40" name="codice" placeholder="Codice *" required pattern="[A-Za-z0-9]{1,20}" title="Solo lettere e numeri, senza spazi" aria-label="Codice" />
          <input className="input h-10 w-full sm:w-72" name="descrizione" placeholder="Descrizione" maxLength={100} aria-label="Descrizione" />
          <span className="flex items-center gap-2"><button className="btn-primary h-10">Aggiungi</button> <Aiuto k="presenze.config.lista" /></span>
        </form>
        {giustificativi.length === 0 ? <p className="text-sm text-ink-muted">Nessun codice in elenco.</p> : (
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Il codice da scrivere nella riga RIPOSO del tracking, o in un commento della cella." come="Solo lettere e numeri, senza spazi; maiuscole e minuscole sono uguali.">Codice</ThSpiegato>
                <ThSpiegato cosa="Cosa vuol dire il codice, in parole.">Descrizione</ThSpiegato>
                <ThSpiegato cosa="Attivo = giustifica il giorno. Disattivato = resta in elenco ma il giorno va in alert lo stesso.">Stato</ThSpiegato>
                <th><span className="sr-only">Azioni</span></th>
              </tr></thead>
              <tbody>
                {giustificativi.map((g) => (
                  <tr key={g.codice}>
                    <td className="font-mono font-semibold">{g.codice}</td><td>{g.descrizione}</td>
                    <td><StatusBadge tone={g.attivo ? "ok" : "neutral"}>{g.attivo ? "attivo" : "disattivato"}</StatusBadge></td>
                    <td>
                      <div className="flex gap-2">
                        <form action={attivaGiustificativo.bind(null, g.codice)}><button className="btn-secondary px-2 py-1 text-xs">{g.attivo ? "Disattiva" : "Riattiva"}</button></form>
                        <form action={eliminaGiustificativo.bind(null, g.codice)}><button className="btn-secondary px-2 py-1 text-xs text-danger">Elimina</button></form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td>Totale</td>
                  <td>{quanti(giustificativi.length, "codice", "codici")}</td>
                  <td>{quanti(s.giustificativiAttivi, "attivo", "attivi")}{spenti(s.giustificativiSpenti, "disattivato", "disattivati")}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Esplodi>
    </div>
  );
}
