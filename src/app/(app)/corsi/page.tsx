import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { CORSI } from "@/content/corsi";
import { chiaveLezione, statoLezioni } from "@/domain/corsi/corsi";
import { puntoCorso, puntoGiro, testaCorsi } from "@/domain/corsi/avanzamento";
import { corsiBloccati, progressoDiTutti, progressoLetto, tuttiIBlocchi } from "./dati";
import { BloccoCorso } from "./BloccoCorso";
import { Guida } from "@/components/Guida";
import { NOME_RUOLO } from "@/domain/ruoli";
import { PASSI_PROVA, PROVA_HREF } from "@/content/provaMattina";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { fraseGiro, giroDaRighe, statoFermate } from "@/domain/corsi/percorso";

export const dynamic = "force-dynamic";
export const metadata = { title: "Corsi — FleetDSP" };

const data = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" });

export default async function CorsiPage() {
  const user = await requireUser();
  const tutor = can(user, "training.admin");
  const [letto, tutti, bloccati, blocchi] = await Promise.all([progressoLetto(user.id), tutor ? progressoDiTutti() : Promise.resolve([]), corsiBloccati(user.id), user.superAdmin ? tuttiIBlocchi() : Promise.resolve(new Set<string>())]);
  // `letto` null = lettura non riuscita: la pagina non dice «da iniziare» a chi magari ha finito tutto. Il giro sicuro
  // esce dalle stesse righe, così non può mancare a metà
  const mio = letto ?? new Map<string, never>();
  const giro = giroDaRighe(GIRO_SICURO.id, [...mio].map(([lezione, r]) => ({ lezione, ...r })));
  const fermateFatte = statoFermate(GIRO_SICURO.fermate, giro.fatte).filter((x) => x === "fatta").length, nFermate = GIRO_SICURO.fermate.length;
  // in testa a che punto è; aperto resta solo il corso su cui ha lavorato per ultimo. I corsi chiusi dal titolare non si contano
  const punti = new Map(CORSI.map((c) => [c.id, puntoCorso(c, mio)]));
  const aperti = CORSI.filter((c) => !bloccati.has(c.id));
  const testa = testaCorsi(letto && [puntoGiro(GIRO_SICURO, giro, mio), ...aperti.map((c) => punti.get(c.id)!)], CORSI.length - aperti.length);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/corsi" title="Corsi" subtitle="Lezioni brevi, una regola alla volta: riparti da dove eri rimasto." />

      <section className="card flex flex-wrap items-center gap-3 p-4 md:p-6" aria-label="A che punto sei">
        <div className="mr-auto min-w-0 max-w-2xl">
          <p className="text-[17px] font-semibold">{testa.frase} <Guida
            cosa="Quanti corsi hai finito, quanti ne hai a metà e quanti devi ancora iniziare, compreso il giro sicuro. Il pulsante porta alla prossima cosa da fare."
            da="Le lezioni che hai superato o provato: il sito le segna da solo."
            come="Finito = tutte le lezioni superate. In corso = almeno una lezione superata o provata. Il giro sicuro è finito quando hai fatto tutte le fermate, superato la verifica e messo le firme sulle Golden Rule; i ripassi dopo non lo riaprono. Un corso che il titolare non ti ha ancora aperto non si conta. Alla fine di ogni lezione c'è il test, a parte e senza il testo davanti: la lezione dopo si apre quando lo superi, e quelle superate restano aperte per ripassare."
            perche="Per ripartire subito. Sotto resta aperto solo il corso su cui hai lavorato per ultimo: gli altri si aprono al tocco."
            fonte={[]}
          /></p>
          {testa.dove && <p className="mt-1 text-sm text-ink-muted">{testa.dove}</p>}
        </div>
        {testa.bottone && <Link href={testa.bottone.href} className="btn-primary">{testa.bottone.testo}</Link>}
      </section>

      {/* il giro sicuro è un percorso a fermate, con le sue pagine: qui c'è la porta */}
      <section className="card flex flex-col gap-3 p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Sicurezza · nuovo</p>
            <h2 className="text-[22px] font-semibold">{GIRO_SICURO.titolo}</h2>
            <p className="mt-1 text-sm text-ink-muted">{GIRO_SICURO.descrizione}</p>
            <p className="mt-1 text-sm text-ink-muted"><b>Per chi:</b> chi lavora in ufficio e nelle station. {nFermate} fermate, circa {GIRO_SICURO.fermate.reduce((s, f) => s + f.minuti, 0)} minuti, anche a pezzi.</p>
          </div>
          <Link href="/corsi/sicurezza" className="btn-primary">{!letto ? "Guarda le fermate" : fermateFatte === 0 ? "Comincia il giro" : fermateFatte < nFermate ? "Riprendi il giro" : "Rivedi le fermate"}</Link>
        </div>
        {letto && <>
          <div className="h-2 overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={nFermate} aria-valuenow={fermateFatte} aria-label="Fermate fatte">
            <div className="h-full bg-brand" style={{ width: `${(fermateFatte / nFermate) * 100}%` }} />
          </div>
          <p className="text-sm">{fraseGiro(nFermate, fermateFatte, !!giro.verifica.superataIl, giro.firme.size, GIRO_SICURO.carte.length)}</p>
        </>}
      </section>

      {can(user, "costi.view") && (
        <section className="card flex flex-wrap items-start justify-between gap-3 p-4 md:p-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">GLS · nuovo</p>
            <h2 className="text-[22px] font-semibold">Il controllo di ogni mattina</h2>
            <p className="mt-1 text-sm text-ink-muted">Una giornata inventata da provare sulla pagina vera, con la guida accanto. Poi dieci casi: quanto costa e cosa si fa.</p>
            <p className="mt-1 text-sm text-ink-muted"><b>Per chi:</b> il titolare e chi segue GLS in ufficio. {PASSI_PROVA.length} tappe, senza voto.</p>
          </div>
          <Link href={PROVA_HREF} className="btn-primary">Apri la visita guidata</Link>
        </section>
      )}

      {CORSI.map((c) => {
        if (bloccati.has(c.id)) return (
          <section key={c.id} className="card flex flex-col gap-2 p-4 md:p-6" aria-disabled="true">
            <h2 className="text-[22px] font-semibold text-ink-faint">{c.titolo}</h2>
            <p className="text-sm text-ink-muted">{c.descrizione}</p>
            <p className="rounded-control bg-surface-sunken px-3 py-2 text-sm"><b>Non ancora aperto.</b> Questo corso te lo apre il titolare quando è il momento.</p>
          </section>
        );
        const superate = new Set(c.lezioni.filter((l) => mio.get(chiaveLezione(c.id, l.slug))?.superataIl).map((l) => l.slug));
        const stati = statoLezioni(c, superate);
        const punto = punti.get(c.id)!;
        const minuti = c.lezioni.reduce((s, l) => s + l.minuti, 0);
        const ultimaSuperata = c.lezioni.map((l) => mio.get(chiaveLezione(c.id, l.slug))?.superataIl ?? "").sort().at(-1) || null;
        const perChi = <p className="mt-1 text-sm text-ink-muted"><b>Per chi:</b> {c.perChi} · {c.lezioni.length} lezioni, circa {minuti} minuti di lettura{c.guida ? ", con i consigli pratici (niente esercizi)" : " più gli esercizi"}.</p>;
        const barra = (
          <div className="h-2 overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={c.lezioni.length} aria-valuenow={superate.size} aria-label="Lezioni superate">
            <div className="h-full bg-brand" style={{ width: `${(superate.size / c.lezioni.length) * 100}%` }} />
          </div>
        );
        const lezioni = (
            <ol className="flex flex-col">
              {c.lezioni.map((l, i) => {
                const st = stati[i], p = mio.get(chiaveLezione(c.id, l.slug));
                const riga = (
                  <>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${st === "superata" ? "bg-ok-soft text-ok" : st === "aperta" ? "bg-brand text-white" : "bg-surface-sunken text-ink-faint"}`}>{st === "superata" ? "✓" : i + 1}</span>
                    <span className="flex-1"><span className={`font-medium ${st === "chiusa" ? "text-ink-faint" : ""}`}>{l.titolo}</span><span className="block text-xs text-ink-muted">{l.obiettivo}</span></span>
                    <span className="whitespace-nowrap text-xs text-ink-muted">{st === "superata" && p?.superataIl ? (c.guida ? `letta il ${data(p.superataIl)}` : `superata il ${data(p.superataIl)}${p.tentativi > 1 ? ` · ${p.tentativi} tentativi` : ""}`) : st === "aperta" ? `${l.minuti} min` : "si apre dopo"}</span>
                  </>
                );
                return (
                  <li key={l.slug} className="border-t border-line first:border-t-0">
                    {st === "chiusa"
                      ? <div className="flex items-center gap-3 px-1 py-3" aria-disabled="true">{riga}{tutor && <Link href={`/corsi/${c.id}/${l.slug}?ripasso=1`} className="text-xs underline">leggila lo stesso</Link>}</div>
                      : <Link href={`/corsi/${c.id}/${l.slug}`} className="flex items-center gap-3 rounded-control px-1 py-3 hover:bg-surface">{riga}</Link>}
                  </li>
                );
              })}
            </ol>
        );
        // ogni corso è una riga che si apre al tocco; aperto da solo c'è quello su cui si sta lavorando
        return (
          <details key={c.id} open={testa.aperto?.id === c.id} className="card group">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 md:px-6 [&::-webkit-details-marker]:hidden">
              <h2 className="min-w-0 text-[17px] font-semibold leading-snug">{c.titolo}</h2>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                {punto.stato === "finito" ? (
                  <>
                    <span className="whitespace-nowrap rounded-full bg-ok-soft px-3 py-1 font-semibold text-ok">Corso completato ✓</span>
                    {ultimaSuperata && <span className="whitespace-nowrap text-xs text-ink-muted">ultima lezione {c.guida ? "letta" : "superata"} il {data(ultimaSuperata)}</span>}
                  </>
                ) : (
                  <>
                    <span className="whitespace-nowrap text-xs text-ink-muted">{punto.stato === "in-corso" ? punto.quanto : `${c.lezioni.length} lezioni, circa ${minuti} minuti`}</span>
                    {/* è un collegamento: porta alla lezione senza aprire la riga */}
                    {letto && punto.prossima && <Link href={punto.prossima.href} aria-label={`${punto.stato === "in-corso" ? "Continua" : "Inizia"}: ${punto.prossima.titolo}`} className="btn-secondary">{punto.stato === "in-corso" ? "Continua" : "Inizia"}</Link>}
                  </>
                )}
                <span className="whitespace-nowrap text-xs font-semibold text-brand"><span className="group-open:hidden">Apri</span><span className="hidden group-open:inline">Chiudi</span> <span aria-hidden className="inline-block transition-transform group-open:rotate-180">▾</span></span>
              </span>
            </summary>
            <div className="flex flex-col gap-4 border-t border-line p-4 md:p-6">
              <div className="max-w-2xl">
                <p className="text-sm text-ink-muted">{c.descrizione}</p>
                {perChi}
              </div>
              {letto && barra}
              {lezioni}
            </div>
          </details>
        );
      })}

      {tutor && (
        <details className="card group">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 md:px-6 [&::-webkit-details-marker]:hidden">
            <h2 className="flex items-center gap-1 text-[19px] font-semibold">A che punto sono gli altri <Guida
              cosa="Per ogni corso e ogni persona: quali lezioni ha superato, quali ha iniziato e quando ha lavorato l'ultima volta."
              da="Gli esercizi fatti nelle lezioni: il sito salva tentativi e lezioni superate di ogni persona."
              come="Casella verde con ✓ = lezione superata; gialla con … = iniziata ma non ancora superata; vuota = mai aperta. Il numero piccolo è quanti tentativi sono serviti. Superate = lezioni verdi sul totale del corso."
              perche="Per chi fa da tutor: vedere chi è indietro senza chiederlo. Il percorso di chi è in formazione è in Training (tutor)."
              fonte={{ href: "/training/admin", nome: "Training (tutor)" }}
            /></h2>
            <span className="whitespace-nowrap text-xs font-semibold text-brand">{tutti.length} persone · {CORSI.length} corsi · <span className="group-open:hidden">Apri</span><span className="hidden group-open:inline">Chiudi</span> <span aria-hidden className="inline-block transition-transform group-open:rotate-180">▾</span></span>
          </summary>
          <div className="overflow-x-auto border-t border-line p-4 md:p-6">
          <p className="mb-3 text-sm text-ink-muted">Il numero piccolo è quanti tentativi sono serviti.{user.superAdmin ? " Nella colonna Accesso puoi tenere chiuso un corso a una persona finché non è il momento." : ""}</p>
          <p className="mb-3 text-sm">Il giro sicuro ha la sua tabella: <Link href="/corsi/sicurezza#chi-ha-fatto-il-giro" className="font-semibold text-brand underline">Il giro sicuro: chi l&apos;ha fatto</Link>.</p>
          {CORSI.map((c) => (
            <table key={c.id} className="table-base text-sm">
              <thead><tr><th>{c.titolo}</th><th>Ruolo</th>{c.lezioni.map((l, i) => <th key={l.slug} title={l.titolo} className="text-center">{i + 1}</th>)}<th className="text-right">Superate</th><th>Ultima attività</th>{user.superAdmin && <th>Accesso</th>}</tr></thead>
              <tbody>
                {tutti.map((u) => {
                  const r = new Map(u.righe.map((x) => [x.lezione, x]));
                  const fatte = c.lezioni.filter((l) => r.get(chiaveLezione(c.id, l.slug))?.superataIl).length;
                  const ultima = u.righe.filter((x) => x.lezione.startsWith(`${c.id}/`)).map((x) => x.ultimoIl).sort().at(-1);
                  return (
                    <tr key={u.id} className={fatte === 0 && !ultima ? "text-ink-faint" : ""}>
                      <td className="font-medium">{u.name}</td><td className="text-xs">{NOME_RUOLO[u.role] ?? u.role}</td>
                      {c.lezioni.map((l) => { const x = r.get(chiaveLezione(c.id, l.slug)); return <td key={l.slug} className={`text-center ${x?.superataIl ? "bg-ok-soft text-ok" : x ? "bg-warn-soft text-warn" : ""}`} title={l.titolo}>{x?.superataIl ? "✓" : x ? "…" : ""}{x && x.tentativi > 1 ? <sup className="ml-0.5">{x.tentativi}</sup> : null}</td>; })}
                      <td className="text-right font-mono">{fatte}/{c.lezioni.length}</td><td className="text-xs">{ultima ? data(ultima) : "mai iniziato"}</td>
                      {user.superAdmin && <td>{u.id === user.id ? "" : <BloccoCorso userId={u.id} corso={c.id} bloccato={blocchi.has(`${u.id}|${c.id}`)} nome={u.name} />}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ))}
          </div>
        </details>
      )}
    </div>
  );
}
