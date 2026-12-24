import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { CONFIG_DEFAULTS, ensureConfigDefaults } from "@/lib/config";
import { perGruppo } from "@/domain/impostazioni";
import { IMPOSTAZIONI_PRESENZE, puoAprire } from "@/components/navModel";
import { Esplodi } from "@/components/Esplodi";
import Link from "next/link";
import { PageHeader, SourceNote } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { updateConfigAction } from "./actions";
import { Guida } from "@/components/Guida";
import { RigaConfig } from "./RigaConfig";
import { headers } from "next/headers";
import { codiceConnettoreDal } from "@/lib/connettore/codice";
import { ConnettoreClaude } from "./ConnettoreClaude";

export const dynamic = "force-dynamic";

/** Le impostazioni che si cambiano dove si usano: qui solo il collegamento, per chi quella pagina la può aprire. */
const ALTROVE: { href: string; nome: string; cosa: string; soloSuper?: boolean }[] = [
  { href: "/presenze/configurazione", nome: IMPOSTAZIONI_PRESENZE, cosa: "giustificativi, dispatcher, referenti" },
  { href: "/costi/parametri", nome: "Costo del personale Amazon", cosa: "tariffe, coefficienti, festivi, file MOG, anagrafica CDL" },
  { href: "/incentivi-peak#impostazioni", nome: "Premi di Natale da Amazon", cosa: "regole della stagione, CR e correzioni", soloSuper: true },
  { href: "/compliance?vista=GESTIONE", nome: "Documenti da mandare", cosa: "elenco dei documenti, chi li fornisce, scadenze" },
  { href: "/telematica", nome: "Collegamento GPS", cosa: "prova dell'accesso ai due portali della telematica" },
  { href: "/users", nome: "Utenti e accessi", cosa: "chi entra, ruolo, password e voci che vede" },
];

export default async function ConfigPage({ searchParams }: { searchParams: Promise<{ salvato?: string; errore?: string; chiave?: string }> }) {
  const user = await requireRole("ADMIN");
  const q = await searchParams;
  await ensureConfigDefaults(); // ripristina eventuali chiavi mancanti

  const configs = await db.appConfig.findMany({ orderBy: { key: "asc" } });
  const ids = [...new Set(configs.map((c) => c.updatedById).filter((x): x is string => !!x))];
  const chi = new Map((ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, firstName: true, lastName: true } }) : []).map((u) => [u.id, `${u.firstName} ${u.lastName}`]));

  const gruppi = perGruppo(configs, CONFIG_DEFAULTS);
  // dopo un salvataggio riuscito o sbagliato il gruppo di quella riga si riapre da solo
  const toccata = q.salvato ?? q.chiave;
  const parole = (k: string) => (Object.hasOwn(CONFIG_DEFAULTS, k) ? `${CONFIG_DEFAULTS[k].nome} (${k})` : k);
  const altrove = ALTROVE.filter((x) => (!x.soloSuper || user.superAdmin) && puoAprire(user, x.href.split(/[?#]/)[0]));

  const dal = user.superAdmin ? await codiceConnettoreDal() : null;
  const indirizzo = `https://${(await headers()).get("host") ?? ""}/api/mcp`;

  return (
    <div className="max-w-4xl">
      <PageHeader
        pagina="/config"
        title="Configurazione"
        subtitle="Soglie, termini e coefficienti usati dal sito: si cambiano qui, senza toccare il programma. Ogni modifica resta scritta in «Chi ha fatto cosa»."
        action={<a href="/portali" className="btn-secondary">Portali fornitori</a>}
      />
      {q.salvato && <p className="mb-3 rounded border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-800">Salvato: {parole(q.salvato)}. Vale da subito.</p>}
      {q.errore && <p className="mb-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-800">Non salvato{q.chiave ? `, ${parole(q.chiave)}` : ""}: {q.errore}</p>}
      {user.superAdmin && <ConnettoreClaude indirizzo={indirizzo} dal={dal ? fmtDateTime(dal) : null} />}
      <div className="mb-2 flex items-center gap-1 text-sm font-semibold">Impostazioni <Guida
        cosa="Le impostazioni divise per argomento: tocca un gruppo per aprirlo. Ogni riga è un valore che il sito usa nei calcoli, negli avvisi o nei controlli: nome (in piccolo quello tecnico), a cosa serve, valore attuale, chi l'ha cambiato e quando."
        da="Le impostazioni salvate nel sito; se ne manca una, all'apertura della pagina si crea con il valore di partenza."
        come="Mentre scrivi un valore nuovo, sotto la riga compare cosa cambierebbe: utenti aggiunti e tolti con il nome, station che non esistono, e per le soglie l'effetto sui dati di oggi (per esempio quante notti o quante rotte). Un valore sbagliato non si salva. Il valore salvato vale da subito."
        perche="Per cambiare una soglia o un termine senza chiedere una modifica al programma."
        fonte={{ href: "/audit?entity=AppConfig", nome: "Storico delle modifiche" }}
      /></div>
      <div className="space-y-3">
        {gruppi.map((g) => (
          <Esplodi key={g.gruppo} titolo={g.gruppo} riassunto={g.righe.map((c) => c.nome).join(" · ")} aperto={g.righe.some((c) => c.key === toccata)}>
            <div className="flex flex-col divide-y divide-line">
              {g.righe.map((c) => (
                <form key={c.key} action={updateConfigAction.bind(null, c.key)} className="flex flex-wrap items-center gap-3 py-4">
                  <div className="min-w-0 flex-[1_1_16rem]">
                    <div className="text-sm font-semibold">{c.nome}</div>
                    {c.nome !== c.key && <div className="break-all font-mono text-[11px] text-ink-faint">{c.key}</div>}
                    <div className="text-xs text-ink-muted">{Object.hasOwn(CONFIG_DEFAULTS, c.key) ? CONFIG_DEFAULTS[c.key].description : c.description}</div>
                    <div className="mt-0.5 text-[11px] text-ink-faint">
                      ultima modifica {fmtDateTime(c.updatedAt)}{c.updatedById ? ` di ${chi.get(c.updatedById) ?? "utente non più presente"}` : ""} · <a href={`/audit?entity=AppConfig&id=${encodeURIComponent(c.key)}`} className="underline">storico</a>
                    </div>
                  </div>
                  <RigaConfig chiave={c.key} valore={c.value} />
                </form>
              ))}
            </div>
          </Esplodi>
        ))}
      </div>
      {altrove.length > 0 && (
        <section className="mt-6">
          <h2 className="text-base font-semibold">Le altre impostazioni stanno nella loro pagina</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {altrove.map((x) => <li key={x.href}><Link className="inline-flex min-h-[36px] items-center text-brand underline" href={x.href}>{x.nome}</Link> <span className="text-ink-muted">{x.cosa}</span></li>)}
          </ul>
        </section>
      )}
      <SourceNote>impostazioni del sito: le modifiche valgono da subito su avvisi, scadenze e riconciliazioni</SourceNote>
    </div>
  );
}
