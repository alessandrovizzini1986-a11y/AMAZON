import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { CaricoSettimane } from "@/components/CaricoSettimane";
import { CodaDecisioni } from "@/components/CodaDecisioni";
import { codaDecisioni } from "@/lib/coda";
import { oggiRoma } from "@/lib/compliance/dati";
import { meseScritto } from "@/lib/mesi";
import { GIORNI_FILE_MOG } from "@/domain/mog/fileMog";
import { NavIcon } from "@/components/icons";
import { Guida } from "@/components/Guida";
import { bloccato, menuPer, nascostiElenchi } from "@/components/navModel";
import { percorsiCosti, percorsoFattureSettimana, percorsoGlsOra, percorsoMetaMeseOra, percorsoPresenzeOra, percorsoTelepassOra } from "@/lib/percorsi";
import { percorsoFileGlsOra, percorsoGiroOggi, percorsoMattinaGlsOra } from "@/lib/percorsiGiorno";
import { puoGiro } from "@/lib/portale-sync/server";
import { puoCaricareGls } from "@/lib/gls/accesso";
import { daFare, type Percorso } from "@/domain/percorsi/percorso";
import { allerteTariffe, etaMesi, versioniCDL, versioniMog } from "../costi/dati";
import { Esplodi } from "@/components/Esplodi";
import { rispostaDaFare, riassuntoSezioni } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Da fare — FleetDSP" };

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const it = (s: string) => s.split("-").reverse().join("/");

/** Da fare: la risposta in testa, le decisioni (titolare), i lavori dai percorsi dei moduli, gli avvisi. Il carico delle settimane e tutte le sezioni sono chiusi, con i numeri nella riga. */
export default async function HomePage() {
  const user = await requireUser();
  if (!can(user, "home.view")) redirect("/");
  // tutto in parallelo: percorsi, avvisi sui costi e incroci dell'organico non dipendono l'uno dall'altro
  const allerte = can(user, "costi.view") ? Promise.all([allerteTariffe(), versioniCDL(), versioniMog()]) : null;
  // la coda delle decisioni si legge una volta sola: serve alla frase in testa e al riquadro. null = non si è letta
  const giorno = oggiRoma(), codaLetta = user.superAdmin ? codaDecisioni(giorno).catch(() => null) : undefined;
  // undefined = non è un lavoro di questa persona; null (o nessun percorso) = la lettura non è riuscita, e si dice
  const letti: { nome: string; href: string; p: Percorso[] | Percorso | null | undefined }[] = await Promise.all([
    puoGiro(user).then(async (si) => ({ nome: "il giro del portale", href: "/portale-amazon", p: si ? await percorsoGiroOggi() : undefined })),
    puoCaricareGls(user).then(async (si) => ({ nome: "i file GLS", href: "/gls/file", p: si ? await percorsoFileGlsOra() : undefined })),
    (user.superAdmin ? percorsoMattinaGlsOra() : Promise.resolve(undefined)).then((p) => ({ nome: "il controllo di ogni mattina di GLS", href: "/gls/mattina", p })),
    (can(user, "fatture.import") ? percorsoFattureSettimana() : Promise.resolve(undefined)).then((p) => ({ nome: "le fatture", href: "/fatture-amazon", p })),
    (can(user, "presenze.run") ? percorsoPresenzeOra() : Promise.resolve(undefined)).then((p) => ({ nome: "le presenze", href: "/presenze", p })),
    (can(user, "telepass.run") ? percorsoTelepassOra() : Promise.resolve(undefined)).then((p) => ({ nome: "Telepass e carburante", href: "/carburante-telepass/telepass", p })),
    (can(user, "costi.run") ? percorsiCosti() : Promise.resolve(undefined)).then((p) => ({ nome: "i costi", href: "/costi", p })),
    percorsoMetaMeseOra(user).then((p) => ({ nome: "la stima di metà mese", href: "/costi/meta-mese", p })),
    // senza indirizzo: ha già solo i passi delle pagine che questa persona apre
    percorsoGlsOra(user).then((p) => ({ nome: "il mese di GLS", href: "", p })),
  ]);
  // le pagine che il super admin ha nascosto a questo utente non si propongono: niente "Vai" verso di loro, e via i percorsi tutti nascosti
  const nascosta = (href?: string) => !!href && bloccato(href.split(/[?#]/)[0], user.nascosti ?? []);
  const tuttiNascosti = (p: Percorso) => { const h = p.passi.filter((x) => x.href); return h.length > 0 && h.every((x) => nascosta(x.href)); };
  const visibili = letti.flatMap((x) => x.p ?? []).filter((p) => !tuttiNascosti(p));
  const nonLetti = letti.filter((x) => (x.p === null || (Array.isArray(x.p) && !x.p.length)) && !nascosta(x.href)).map((x) => x.nome);
  const lista = daFare(visibili);
  // senza un passo da fare ma con qualcosa che il sito non sa: né aperti né fatti
  const aperti = lista.filter((x) => x.prossimo), chiusi = lista.filter((x) => x.completo), incerti = lista.filter((x) => !x.completo && !x.prossimo);
  // un lavoro finito può avere ancora qualcosa di aperto (richieste, anomalie, fatture da prendere): si dice accanto al nome
  const elencoChiusi = chiusi.map((x) => `${x.titolo}${x.resta.length ? ` (resta aperto: ${x.resta.join(", ")})` : ""}`).join(" · ");

  const avvisi: { testo: React.ReactNode; href: string; grave?: boolean }[] = [];
  if (allerte) {
    const [tar, cdl, mog] = await allerte;
    for (const a of tar) avvisi.push({ testo: <>Cambio tariffa {a.voce === "TRASFERTA" ? "trasferta" : a.voce === "TRASFERTA_GLS" ? "trasferta GLS" : "extra domenica"} tra <b>{a.giorni === 1 ? "un giorno" : `${a.giorni} giorni`}</b>: dal {it(a.validaDal!)} {eur(a.precedente ?? 0)} → {eur(a.valore!)} €/giorno</>, href: "/costi/parametri#tariffe", grave: a.allerta === 7 });
    if (!cdl[0]) avvisi.push({ testo: "Manca il file dei costi delle persone (CDL): senza, non posso stimare la busta dei dipendenti", href: "/costi/parametri#anagrafica", grave: true });
    // il file vecchio è già il primo passo di «Chiusura dei costi»: qui solo a chi quel lavoro non lo vede
    else if (etaMesi(cdl[0].mese) > 3 && !visibili.some((p) => p.id === "costi-fine-mese")) avvisi.push({ testo: <>Il file dei costi delle persone (CDL) è di {meseScritto(cdl[0].mese)}: ha più di 3 mesi, chiedi a HR quello nuovo</>, href: "/costi/parametri#anagrafica" });
    if (mog[0] && (Date.now() - Date.parse(mog[0].versione)) / 864e5 > GIORNI_FILE_MOG) avvisi.push({ testo: <>Il file del monte ore (MOG) di Adecco è del {it(mog[0].versione)}: ha più di {GIORNI_FILE_MOG} giorni, chiedi quello nuovo al referente dell'agenzia</>, href: "/costi/parametri#mog" });
  }
  // telefoni da ritirare, contratti in scadenza, anagrafica dei costi e ROL ed ex festività per il super admin stanno nella
  // coda delle decisioni (stessi semafori dei Controlli): qui non si ripetono
  const avvisiVisti = avvisi.filter((a) => !nascosta(a.href));
  const gruppi = menuPer(user.role, nascostiElenchi(user)).map((g) => (g.id === "home" ? { ...g, items: g.items.filter((v) => v.href !== "/home") } : g)).filter((g) => g.items.length > 0);
  const nome = user.name.split(" ")[0];
  const coda = await codaLetta;
  const frase = rispostaDaFare({
    decisioni: coda && { quante: coda.inVista.length + coda.altre.length, urgenti: [...coda.inVista, ...coda.altre].filter((v) => v.gravitaVera === "alta").length, nonLette: coda.nonLette, senzaDato: coda.senzaDato },
    lavoriAperti: aperti.length, lavoriNonLetti: nonLetti.length > 0, resta: chiusi.some((x) => x.resta.length > 0), avvisiUrgenti: avvisiVisti.filter((a) => a.grave).length, incerti: incerti.map((x) => x.titolo),
  });
  const oggi = new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <PageHeader eyebrow={`Oggi · Da fare · ${oggi}`} title={`Ciao ${nome}, ecco cosa c'è da fare`} />
        <p className="text-base font-semibold">{frase.map((x, i) => x.href?.startsWith("/") ? <Link key={i} href={x.href} className="text-brand underline">{x.testo}</Link> : x.href ? <a key={i} href={x.href} className={`underline ${x.urgente ? "text-danger" : "text-brand"}`}>{x.testo}</a> : <span key={i} className={x.urgente ? "text-danger" : ""}>{x.testo}</span>)}</p>
      </div>
      {/* coda delle decisioni (prompt «sito intelligente», fase 4): prima di tutto, solo per il super admin; i dati mancanti
          sono voci della coda (punti ciechi), per questo qui non c'è l'avviso dei dati mancanti di Cruscotto e Controlli */}
      {coda && <CodaDecisioni oggi={giorno} c={coda} />}

      <section aria-labelledby="dafare" data-tour="dafare">
        <h2 id="dafare" className="mb-3 scroll-mt-28 text-[19px] font-semibold">Lavori di oggi, della settimana e del mese {aperti.length > 0 && <span className="ml-1 rounded-full bg-brand px-2 py-0.5 align-middle text-xs font-semibold text-white">{aperti.length}</span>}<Guida cosa="I lavori di oggi, della settimana e del mese: quanti passi hai già fatto e qual è il prossimo." da="Quello che è già stato caricato nel sito, e si aggiorna da solo: giro del portale, file di GLS, fatture, presenze, Telepass e carburante, costi, mese di GLS e, quando è il momento, stima di metà mese. Vedi solo i lavori delle pagine che usi." come="Per ogni lavoro si contano i passi obbligatori fatti sul totale; quelli facoltativi non contano. Il numero accanto al titolo è quanti lavori sono ancora aperti. Per i file di GLS si guardano solo gli ultimi 7 giorni di lavoro." perche="Per sapere da dove cominciare: il pulsante porta dritto al passo da fare." /></h2>
        {nonLetti.length > 0 && <p role="status" className="mb-3 rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Non riesco a leggere a che punto {nonLetti.length === 1 ? "è questo lavoro" : "sono questi lavori"}: {nonLetti.join(", ")}. Ricarica la pagina.</p>}
        {lista.length === 0 ? nonLetti.length > 0 ? null : (
          <p className="rounded-control bg-surface px-4 py-3 text-sm text-ink-muted">Nessun lavoro a scadenza tra le pagine che usi.</p>
        ) : aperti.length === 0 ? chiusi.length > 0 && (
          <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">✓ Questi lavori sono tutti fatti: {elencoChiusi}.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {aperti.map((x) => (
              <article key={x.id} className="card flex flex-col gap-2 p-4 md:p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{x.titolo}</h3>
                  {/* un lavoro di un passo solo non ha un conto da mostrare */}
                  {x.obbligatori > 1 && <span className="shrink-0 text-xs text-ink-muted">{x.fatti} di {x.obbligatori} passi</span>}
                </div>
                {x.obbligatori > 1 && <div className="h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden><div className="h-full rounded-full bg-brand" style={{ width: `${(x.fatti / x.obbligatori) * 100}%` }} /></div>}
                {x.prossimo && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="text-ink-muted">Da fare:</span>
                    {x.prossimo.href && !nascosta(x.prossimo.href) ? <Link href={x.prossimo.href} className="btn-secondary min-w-0 px-3 py-1.5 text-left text-sm">{x.prossimo.titolo} <span aria-hidden>→</span></Link> : <span>{x.prossimo.titolo}</span>}
                    {x.prossimo.nota && <span className="text-ink-muted">{x.prossimo.nota}</span>}
                  </div>
                )}
                {x.resta.length > 0 && <p className="text-xs text-ink-muted">Resta aperto: {x.resta.join(", ")}.</p>}
                {x.nonSo && <p className="text-xs text-ink-muted">{x.nonSo}</p>}
              </article>
            ))}
          </div>
        )}
        {aperti.length > 0 && chiusi.length > 0 && <p className="mt-3 text-sm text-ok">✓ Già fatto: {elencoChiusi}</p>}
        {incerti.map((x) => <p key={x.id} className="mt-3 rounded-control bg-surface px-4 py-3 text-sm"><b>{x.titolo}</b>: i passi che vedo sono fatti. {x.nonSo}{x.resta.length > 0 && ` Resta aperto: ${x.resta.join(", ")}.`}</p>)}
      </section>

      {avvisiVisti.length > 0 && (
        <section aria-labelledby="avvisi" data-tour="avvisi">
          <h2 id="avvisi" className="mb-3 scroll-mt-28 text-[19px] font-semibold">Avvisi<Guida cosa={`Tre cose dei costi: una tariffa che sta per cambiare, il file dei costi delle persone (CDL) che manca o ha più di 3 mesi, il file MOG di Adecco con più di ${GIORNI_FILE_MOG} giorni.`} da="Costo del personale Amazon → Parametri: le tariffe, l'anagrafica CDL e il file MOG caricati nel sito." come="Si ricalcolano ogni volta che apri la pagina: rosso = urgente, giallo = da guardare. Il file CDL vecchio, se vedi il lavoro «Chiusura dei costi», è il suo primo passo e qui non si ripete." perche="Per non scoprire una scadenza quando è già passata." /></h2>
          <ul className="flex flex-col gap-2">
            {avvisiVisti.map((a, i) => (
              <li key={i} className={`flex flex-wrap items-center justify-between gap-2 rounded-control px-4 py-3 text-sm ${a.grave ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"}`}>
                <span>{a.testo}</span><Link href={a.href} className="font-semibold underline">Vai ai parametri <span aria-hidden>→</span></Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {user.superAdmin && <CaricoSettimane />}
      <Esplodi id="sezioni" titolo="Tutte le sezioni" riassunto={riassuntoSezioni(gruppi)}>
        <p className="mb-3 text-sm text-ink-muted">Le altre pagine si trovano con la ricerca.<Guida cosa="Le pagine principali del sito, divise negli stessi gruppi del menu. Quelle che si aprono da dentro un'altra pagina non sono in questo elenco: si trovano con la ricerca." da="Il menu del sito: ci sono solo le pagine consentite al tuo ruolo e non nascoste per te." perche="Per arrivare a qualsiasi pagina da qui, con una riga che dice a cosa serve." /></p>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {gruppi.map((g) => (
            <div key={g.id} data-tour={`gruppo-${g.id}`} className="min-w-0 rounded-control border border-line p-4">
              <h3 className="mb-2 flex items-center gap-2 font-semibold"><NavIcon name={g.icon} className="h-4 w-4 text-brand" />{g.label}</h3>
              <ul className="flex flex-col">
                {g.items.map((v) => (
                  <li key={v.href}><Link href={v.href} className="flex min-h-[44px] flex-col justify-center rounded-control px-2 py-1.5 hover:bg-surface [@media(pointer:coarse)]:!flex [@media(pointer:coarse)]:!items-stretch">
                    <span className="font-medium text-brand">{v.label}</span>{v.descr && <span className="text-xs text-ink-muted">{v.descr}</span>}
                  </Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Esplodi>
    </div>
  );
}
