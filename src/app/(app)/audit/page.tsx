import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, SourceNote, EmptyState } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import Link from "next/link";
import { Guida } from "@/components/Guida";
import { nomeAzione } from "@/domain/azioni";
import { NOME_DATO, descriviMeta } from "@/domain/registroLeggibile";

/** Pagina del sito dove si vede l'oggetto toccato, per i tipi di dato che ne hanno una. */
const PAGINA_DI: Record<string, string> = { AppConfig: "/config", User: "/users", RichiestaSviluppo: "/richieste", PortaleCredenziale: "/portali", Segnalibro: "/segnalibri", FileCondiviso: "/archivio", TrainingExtra: "/training/admin" };

/** Righe mostrate subito; con "Mostra fino a 200 righe" (?tutte=1) si arriva alle ultime 200, come prima. */
const RIGHE_SUBITO = 50;
const RIGHE_MASSIMO = 200;

export const dynamic = "force-dynamic";

/** Un codice che il sito dà da solo alle righe: a chi legge non dice niente (nei «dati tecnici» e nell'indirizzo resta). */
const CODICE_INTERNO = /^c[a-z0-9]{20,}$/;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ entity?: string; action?: string; user?: string; tutte?: string; dal?: string; al?: string; prima?: string; id?: string; esatta?: string }>;
}) {
  await requireRole("ADMIN");
  const params = await searchParams;
  const giorno = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const dal = giorno(params.dal), al = giorno(params.al);
  const prima = params.prima && !Number.isNaN(Date.parse(params.prima)) ? new Date(params.prima) : undefined;

  const where = {
    ...(params.entity ? { entity: params.entity } : {}),
    ...(params.id ? { entityId: params.id } : {}),
    // esatta=1 (dai link di Uso del sito): solo quell'operazione, non quelle che la contengono (costi.payroll ≠ costi.payrollGls)
    ...(params.action ? { action: params.esatta === "1" ? params.action : { contains: params.action } } : {}),
    ...(params.user ? { user: { email: { contains: params.user } } } : {}),
    ...(dal || al || prima ? { createdAt: { ...(dal ? { gte: new Date(`${dal}T00:00:00Z`) } : {}), ...(al || prima ? { lt: prima ?? new Date(Date.parse(`${al}T00:00:00Z`) + 864e5) } : {}) } } : {}),
  };

  const tutte = params.tutte === "1";
  const [lette, entities] = await Promise.all([
    db.auditLog.findMany({
      where,
      include: { user: { select: { email: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: "desc" },
      // una riga in più del necessario: dice se ce ne sono altre da mostrare
      take: tutte ? RIGHE_MASSIMO : RIGHE_SUBITO + 1,
    }),
    // solo l'elenco dei tipi, senza contarli: il conto su tutta la tabella rallentava a ogni apertura
    db.auditLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
  ]);

  const rows = tutte ? lette : lette.slice(0, RIGHE_SUBITO);
  const altre = !tutte && lette.length > RIGHE_SUBITO;
  const filtri = { ...(params.entity ? { entity: params.entity } : {}), ...(params.id ? { id: params.id } : {}), ...(params.action ? { action: params.action, ...(params.esatta === "1" ? { esatta: "1" } : {}) } : {}), ...(params.user ? { user: params.user } : {}), ...(dal ? { dal } : {}), ...(al ? { al } : {}) };
  const qsTutte = new URLSearchParams({ ...filtri, ...(prima ? { prima: prima.toISOString() } : {}), tutte: "1" }).toString();
  // pagina successiva: le righe più vecchie dell'ultima mostrata
  const piuVecchie = tutte && lette.length === RIGHE_MASSIMO ? new URLSearchParams({ ...filtri, prima: lette[lette.length - 1].createdAt.toISOString(), tutte: "1" }).toString() : null;

  return (
    <div>
      <PageHeader
        pagina="/audit"
        title="Chi ha fatto cosa"
        subtitle="Ogni cosa fatta sul sito, con il nome e l'ora."
      />

      <form className="mb-4 flex flex-wrap gap-2" method="get">
        <select className="input max-w-52" name="entity" defaultValue={params.entity ?? ""}>
          <option value="">Tutto</option>
          {entities.map((e) => <option key={e.entity} value={e.entity}>{NOME_DATO[e.entity] ?? e.entity}</option>)}
        </select>
        <input className="input max-w-52" name="action" aria-label="Cosa cerchi" placeholder="Cosa cerchi? Per esempio costi" defaultValue={params.action ?? ""} />
        <input className="input max-w-52" name="user" aria-label="Chi" placeholder="Di chi? Scrivi l'email" defaultValue={params.user ?? ""} />
        <label className="flex items-center gap-1 text-sm text-ink-soft">dal <input type="date" className="input" name="dal" defaultValue={dal ?? ""} /></label>
        <label className="flex items-center gap-1 text-sm text-ink-soft">al <input type="date" className="input" name="al" defaultValue={al ?? ""} /></label>
        {tutte && <input type="hidden" name="tutte" value="1" />}
        {params.id && <input type="hidden" name="id" value={params.id} />}
        {params.esatta === "1" && <label className="flex items-center gap-1 text-sm text-ink-soft"><input type="checkbox" name="esatta" value="1" defaultChecked /> solo questa operazione</label>}
        <button className="btn-secondary">Cerca</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState message="Con questi filtri non trovo niente. Prova con una parola più corta o con altre date." />
      ) : (
        <div className="card overflow-x-auto">
          <div className="flex items-center gap-1 px-3 pt-3 text-sm font-semibold">Operazioni <Guida
            cosa="Le operazioni fatte sul sito, dalla più recente: chi, quando, che cosa e su quale dato. Tocca i dettagli per leggerli tutti."
            da="Il registro che il sito scrive da solo a ogni caricamento, salvataggio o modifica."
            come="Si vedono le ultime righe che rispettano i filtri; con «Mostra le più vecchie» si va indietro di 200 righe alla volta."
            perche="Serve a capire chi ha cambiato un dato e quando, se un numero non torna."
          /></div>
          <table className="table-base">
            <thead>
              <tr><th>Quando</th><th>Chi</th><th>Cosa ha fatto</th><th>Su cosa</th><th>Dettagli</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-xs">{fmtDateTime(r.createdAt)}</td>
                  <td className="text-xs">{r.user ? `${r.user.firstName} ${r.user.lastName}` : "il sito, da solo"}</td>
                  <td className="text-xs" title={r.action}>{nomeAzione(r.action)}</td>
                  <td className="text-xs">{PAGINA_DI[r.entity] ? <Link href={PAGINA_DI[r.entity]} className="underline" title={r.entity}>{NOME_DATO[r.entity] ?? r.entity}</Link> : <span title={r.entity}>{NOME_DATO[r.entity] ?? r.entity}</span>}{r.entityId && !CODICE_INTERNO.test(r.entityId) ? <span className="break-all text-ink-faint" title={r.entityId}> · {r.entityId}</span> : null}</td>
                  <td className="max-w-md text-xs">{r.meta ? (() => {
                    const voci = descriviMeta(r.meta);
                    return (
                      <details>
                        <summary className="cursor-pointer">{voci.slice(0, 3).map((v) => `${v.etichetta}: ${v.valore}`).join(" · ")}{voci.length > 3 ? " …" : ""}</summary>
                        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">{voci.map((v) => <div key={v.etichetta} className="contents"><dt className="text-ink-muted">{v.etichetta}</dt><dd className="break-words">{v.valore}</dd></div>)}</dl>
                        <details className="mt-1"><summary className="cursor-pointer text-ink-faint">dati tecnici</summary><pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-surface-sunken p-2 text-xs">{JSON.stringify(r.meta, null, 2)}</pre></details>
                      </details>
                    );
                  })() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {altre && (
            <div className="border-t border-line p-3 text-center">
              <Link href={`/audit?${qsTutte}`} className="btn-secondary">Mostra fino a {RIGHE_MASSIMO} righe</Link>
            </div>
          )}
          {piuVecchie && (
            <div className="border-t border-line p-3 text-center">
              <Link href={`/audit?${piuVecchie}`} className="btn-secondary">Mostra le più vecchie</Link>
            </div>
          )}
          <div className="px-3 pb-3">
            <SourceNote>al massimo {tutte ? RIGHE_MASSIMO : RIGHE_SUBITO} righe per volta</SourceNote>
          </div>
        </div>
      )}
    </div>
  );
}
