import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { RIPASSI, fraseGiro, giroFinito, statoFermate } from "@/domain/corsi/percorso";
import { avanzamentoDiTutti, contesto, statoGiro } from "@/lib/corsi/sicurezza";
import { VersioneScelta } from "./VersioneScelta";

export const dynamic = "force-dynamic";
export const metadata = { title: "Il giro sicuro — FleetDSP" };

const P = GIRO_SICURO;
const data = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit" });

/** Il furgoncino che segna dove sei arrivato. */
const Furgone = () => (
  <svg viewBox="0 0 44 26" className="h-6 w-10 motion-safe:animate-bounce" aria-hidden="true">
    <rect x="1" y="3" width="28" height="16" rx="3" fill="var(--color-brand)" /><path d="M29 8 h8 l6 6 v5 h-14 z" fill="var(--color-brand-dark)" /><path d="M31 10 h5 l3 4 h-8 z" fill="#cfe6ff" />
    <circle cx="10" cy="21" r="4" fill="#27303f" /><circle cx="34" cy="21" r="4" fill="#27303f" />
  </svg>
);

export default async function GiroSicuroPage() {
  const user = await requireUser();
  const tutor = !!user.superAdmin || can(user, "training.admin");
  const [s, c, tutti] = await Promise.all([statoGiro(user.id), contesto(user), tutor ? avanzamentoDiTutti() : Promise.resolve([])]);
  const stati = statoFermate(P.fermate, s.fatte), finito = giroFinito(P.fermate, s.fatte);
  const n = P.fermate.length, fatte = stati.filter((x) => x === "fatta").length, carte = P.carte.length;
  const cartePrese = P.carte.filter((k) => P.fermate.some((f) => f.carte?.includes(k.id) && s.fatte.has(f.slug))).length;
  const prossima = P.fermate[stati.indexOf("aperta")];
  const minuti = P.fermate.reduce((a, f) => a + f.minuti, 0);
  const completo = finito && !!s.verifica.superataIl && s.firme.size >= carte;
  const giorniDa = s.verifica.superataIl ? (Date.now() - Date.parse(s.verifica.superataIl)) / 86_400_000 : 0;
  const ripassoPronto = RIPASSI.findIndex((g, i) => !!s.verifica.superataIl && giorniDa >= g && !s.ripassi.get(i)?.fattoIl);
  const chiHaFinito = tutti.filter((u) => u.fermate === u.su && u.verifica && u.firme === u.carte).length;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageHeader pagina="/corsi/sicurezza" title={P.titolo} subtitle={`${P.descrizione} Circa ${minuti} minuti in tutto, anche a pezzi.`} backHref="/corsi" backLabel="Tutti i corsi" />
      <p className="rounded-control bg-surface-sunken px-4 py-3 text-sm">
        Viene dalla riunione QHSE del 17 dicembre 2026 e dalle sei Golden Rule nuove. <b>Non sostituisce la formazione obbligatoria</b> né la spiegazione a voce in squadra: serve a far restare in mente le cose che contano.
      </p>

      <section className="card flex flex-col gap-3 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <p className="mr-auto text-[17px] font-semibold" role="status">{fraseGiro(n, fatte, !!s.verifica.superataIl, s.firme.size, carte)}</p>
          {c.sceglie && <VersioneScelta versione={c.versione} />}
        </div>
        <div className="flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={fatte} aria-label="Fermate fatte">
          {stati.map((st, i) => <span key={i} className={`h-2 flex-1 rounded-full ${st === "fatta" ? "bg-ok" : st === "aperta" ? "bg-brand" : "bg-surface-sunken"}`} />)}
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-surface-sunken px-3 py-1"><b>{fatte}</b> di {n} fermate</span>
          <Link href="/corsi/sicurezza/carte" className="rounded-full bg-surface-sunken px-3 py-1 underline"><b>{cartePrese}</b> di {carte} carte nel mazzo</Link>
          <span className="rounded-full bg-surface-sunken px-3 py-1"><b>{s.firme.size}</b> di {carte} firme</span>
        </div>
        {prossima && <Link href={`/corsi/sicurezza/${prossima.slug}`} className="btn-primary self-start">{fatte ? "Riparti" : "Parti"}: {prossima.titolo}</Link>}
        {finito && !completo && <Link href="/corsi/sicurezza/verifica" className="btn-primary self-start">{s.verifica.superataIl ? "Firma le Golden Rule" : "Vai alla verifica"}</Link>}
        {completo && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm font-semibold text-ok">Giro completo: fermate, verifica e firme. Le carte restano nel mazzo.</p>}
        {ripassoPronto >= 0 && <Link href={`/corsi/sicurezza/ripasso?n=${ripassoPronto}`} className="btn-secondary self-start">Ripasso lampo: tre domande</Link>}
      </section>

      <ol className="flex flex-col">
        {P.fermate.map((f, i) => {
          const st = stati[i], qui = st === "aperta";
          const dentro = (
            <>
              <span className="relative flex w-10 shrink-0 flex-col items-center self-stretch">
                <span className={`z-10 flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${st === "fatta" ? "bg-ok text-white" : qui ? "bg-brand text-white" : "bg-surface-sunken text-ink-faint"}`}>{st === "fatta" ? "✓" : i + 1}</span>
                <span className={`w-0 flex-1 border-l-2 border-dashed ${st === "fatta" ? "border-ok" : "border-line"}`} aria-hidden="true" />
              </span>
              <span className="flex-1 pb-5">
                <span className={`flex items-center gap-2 font-semibold ${st === "chiusa" ? "text-ink-faint" : ""}`}>{f.titolo}{qui && <Furgone />}</span>
                <span className="block text-sm text-ink-muted">{f.breve}{f.coordina ? " · per chi coordina" : ""} · {f.minuti} min{f.carte?.length ? ` · ${f.carte.length > 1 ? "due carte" : "una carta"}` : ""}</span>
              </span>
            </>
          );
          return (
            <li key={f.slug}>
              {st === "chiusa" ? <div className="flex gap-3 px-1" aria-disabled="true">{dentro}</div> : <Link href={`/corsi/sicurezza/${f.slug}`} className="flex gap-3 rounded-control px-1 hover:bg-surface">{dentro}</Link>}
            </li>
          );
        })}
        <li>
          {finito
            ? <Link href="/corsi/sicurezza/verifica" className="flex gap-3 rounded-control px-1 hover:bg-surface"><span className={`flex h-9 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${completo ? "bg-ok text-white" : "bg-brand text-white"}`}>{completo ? "✓" : "?"}</span><span className="flex-1"><span className="font-semibold">Arrivo: verifica e firme</span><span className="block text-sm text-ink-muted">12 domande, ne bastano 10 · poi «ho ricevuto, letto e compreso» per le sei Golden Rule</span></span></Link>
            : <div className="flex gap-3 px-1" aria-disabled="true"><span className="flex h-9 w-10 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-sm font-bold text-ink-faint">?</span><span className="flex-1"><span className="font-semibold text-ink-faint">Arrivo: verifica e firme</span><span className="block text-sm text-ink-muted">Si apre quando hai fatto tutte le fermate. Le domande sono solo qui.</span></span></div>}
        </li>
      </ol>

      {tutor && (
        <section id="chi-ha-fatto-il-giro" className="card scroll-mt-28 overflow-x-auto p-4 md:p-6">
          <h2 className="flex items-center gap-1 text-[19px] font-semibold">Chi ha fatto il giro <Guida
            cosa="Per ogni persona che usa il sito: fermate fatte, verifica, firme sulle Golden Rule e ripassi."
            da="L'avanzamento che il sito salva quando si consegna una fermata, si supera la verifica o si firma una Golden Rule."
            come={`Giro completo = ${n} fermate, verifica superata e ${carte} firme. L'ultima riga conta le persone arrivate a ogni traguardo.`}
            perche="È la prova che il messaggio è arrivato: HSE chiede di consegnare, spiegare, verificare e far firmare."
            fonte={{ href: "/corsi", nome: "Corsi" }}
          /></h2>
          <p className="mb-3 text-sm text-ink-muted">Lo vedono il titolare e chi fa da tutor. Giro completo: <b>{chiHaFinito}</b> su {tutti.length}.</p>
          <table className="table-base text-sm">
            <thead><tr>
              <th>Persona</th>
              <ThSpiegato className="text-right" cosa="Fermate consegnate sul totale." da="Avanzamento del giro.">Fermate</ThSpiegato>
              <ThSpiegato cosa="Giorno in cui ha superato la verifica finale (10 risposte giuste su 12)." da="Avanzamento del giro.">Verifica</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Golden Rule firmate («ho ricevuto, letto e compreso») sul totale." da="Avanzamento del giro.">Firme</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Ripassi a distanza fatti: arrivano dopo 2, 7 e 30 giorni dalla verifica." da="Avanzamento del giro.">Ripassi</ThSpiegato>
              <th>Ultima volta</th>
            </tr></thead>
            <tbody>
              {tutti.map((u) => (
                <tr key={u.id} className={u.ultima ? "" : "text-ink-faint"}>
                  <td className="font-medium">{u.nome}</td><td className="text-right font-mono">{u.fermate}/{u.su}</td><td>{u.verifica ? data(u.verifica) : "—"}</td>
                  <td className="text-right font-mono">{u.firme}/{u.carte}</td><td className="text-right font-mono">{u.ripassi}/{RIPASSI.length}</td><td className="text-xs">{u.ultima ? data(u.ultima) : "mai iniziato"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold">
              <td>Totale: {tutti.length} persone</td><td className="text-right font-mono">{tutti.filter((u) => u.fermate === u.su).length} arrivate</td><td>{tutti.filter((u) => u.verifica).length} superate</td>
              <td className="text-right font-mono">{tutti.filter((u) => u.firme === u.carte).length} complete</td><td className="text-right font-mono">{tutti.reduce((a, u) => a + u.ripassi, 0)}</td><td>{tutti.filter((u) => u.ultima).length} hanno iniziato</td>
            </tr></tfoot>
          </table>
        </section>
      )}
    </div>
  );
}
