import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { PallinoSemaforo } from "@/components/Semaforo";
import { semaforiTenuti } from "@/lib/semafori";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { AvvisoDatiMancanti } from "@/components/AvvisoDatiMancanti";
import { fraseControlli } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tutti i controlli — FleetDSP" };

const LIVELLI = { rosso: "Da sistemare", guarda: "Da guardare", ok: "A posto", nd: "Senza dato" } as const;
type LivelloFiltro = keyof typeof LIVELLI;

export default async function ControlliPage({ searchParams }: { searchParams: Promise<{ livello?: string }> }) {
  await requireSuperAdmin();
  const { s, alle } = await semaforiTenuti();
  const sp = await searchParams;
  const filtro = sp.livello && sp.livello in LIVELLI ? (sp.livello as LivelloFiltro) : null;
  const di = (l: string) => s.filter((x) => x.livello === l);
  const n = (l: string) => di(l).length;
  const righe = filtro ? di(filtro) : s;
  // i dati che mancano oltre la scadenza sono già uno dei controlli: qui solo il collegamento, senza contarli due volte
  const ciechi = s.find((x) => x.id === "punti-ciechi")?.casi ?? null;
  const frase = fraseControlli(s.map((x) => x.livello));
  const anteprima = (l: string): [string, string][] => di(l).slice(0, 12).map((x) => [x.titolo, x.casi === null || x.casi === undefined ? "—" : `${x.casi} casi`]);
  const tocca = " Tocca il numero per vedere solo questi controlli nella tabella.";
  const tessere: { l: LivelloFiltro; v: number; t?: "danger" | "warn" | "ok"; g: { cosa: string; da: string; come: string; perche?: string } }[] = [
    { l: "rosso", v: n("rosso"), t: "danger", g: { cosa: "Controlli gravi con almeno un caso aperto.", da: "le sezioni del sito che fanno ogni controllo", come: "Conta i controlli segnati come gravi (soldi pagati in più, mezzi usati senza permesso, documenti scaduti) con casi sopra zero." + tocca, perche: "Sono le cose da guardare per prime." } },
    { l: "guarda", v: n("guarda"), t: "warn", g: { cosa: "Controlli con casi aperti che sono segnali, non errori certi.", da: "le sezioni del sito che fanno ogni controllo", come: "Conta i controlli non gravi con casi sopra zero." + tocca, perche: "Vanno aperti e valutati caso per caso." } },
    { l: "ok", v: n("ok"), t: "ok", g: { cosa: "Controlli senza nessun caso aperto.", da: "le sezioni del sito che fanno ogni controllo", come: "Conta i controlli con zero casi." + tocca } },
    { l: "nd", v: n("nd"), g: { cosa: "Controlli che non si possono fare perché manca un file o un dato.", da: "le sezioni del sito che fanno ogni controllo", come: "Conta i controlli il cui dato non è stato trovato." + tocca, perche: "Quale file manca lo vedi in «Carica un file»." } },
  ];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/controlli" title="Tutti i controlli" subtitle={`Conti fatti alle ${new Date(alle).toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" })}`} />
      <p className={`-mt-3 text-base font-semibold ${frase.tuttoOk ? "text-ok" : ""}`}>{frase.testo}{ciechi ? <span className="font-normal"> Mancano dati che dovevano già esserci: <Link className="text-brand underline" href="/caricamenti?sezione=registro#punti-ciechi">vedi quali ({ciechi})</Link>. I numeri che ne dipendono sono stime.</span> : ciechi === null ? <span className="font-normal"> Non sono riuscito a leggere tutto il registro di completezza: non so dire se manca qualche dato.</span> : null}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tessere.map((t) => <NumeroDettaglio key={t.l} etichetta={LIVELLI[t.l]} valore={t.v} href={filtro === t.l ? "/controlli#elenco" : `/controlli?livello=${t.l}#elenco`} attivo={filtro === t.l} anteprima={t.v <= 15 ? anteprima(t.l) : undefined} totaleRighe={t.v} tono={t.v ? t.t : undefined} guida={t.g} />)}
      </div>
      <AvvisoDatiMancanti />
      <p className="text-sm">I totali di persone e mezzi cambiano da una pagina all&apos;altra perché contano cose diverse: <Link className="text-brand underline" href="/controlli/totali">Totali a confronto</Link> li mette uno accanto all&apos;altro e spiega le differenze.</p>
      <section id="elenco" className="card scroll-mt-4 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">I controlli{filtro ? ` · ${LIVELLI[filtro]} — ${righe.length}` : ""}{filtro && <Link href="/controlli#elenco" className="ml-3 text-sm font-normal text-brand underline">togli il filtro</Link>}<Guida cosa="Una riga per ogni controllo che il sito sa fare, con il numero di casi aperti oggi." da="Ogni numero viene dalla pagina che fa quel controllo: qui non si rifà nessun conto." come="Rosso = controllo grave con casi aperti; giallo = segnali da valutare; verde = nessun caso; grigio = manca il dato. Tocca il numero dei casi per aprire il controllo. I conti si rifanno quando cambiano i dati, al più tardi dopo un'ora." perche="Per non dover ricordare dove sta ogni controllo: si parte da qui." /></h2>
        <div className="mt-2">
          <table className="table-base text-sm">
            <thead><tr><th>Controllo</th><th>Dove</th><th className="text-right">Casi aperti</th><th>Stato</th><th>In breve</th><th /></tr></thead>
            <tbody>
              {righe.map((x) => (
                <tr key={x.id}>
                  <td className="font-semibold"><Link className="text-brand underline" href={x.href}>{x.titolo}</Link><Guida {...x.guida} /></td>
                  <td>{x.gruppo}</td>
                  <td className={`text-right font-mono text-base font-bold ${x.livello === "rosso" ? "text-danger" : x.livello === "guarda" ? "text-amber-700" : ""}`}><Link className="hover:underline" href={x.href} aria-label={`${x.titolo}: ${x.casi ?? "nessun dato"}. Apri il controllo`}>{x.casi ?? "—"}</Link></td>
                  <td><PallinoSemaforo livello={x.livello} /></td>
                  <td className="text-xs text-ink-muted">{x.dettaglio}{x.copertura && <span className="mt-0.5 block text-[11px] text-ink-faint">Su: {x.copertura}</span>}</td>
                  <td><Link className="btn-secondary" href={x.href}>Apri</Link></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{righe.length} {righe.length === 1 ? "controllo" : "controlli"}</td><td /><td colSpan={3}>{(Object.keys(LIVELLI) as LivelloFiltro[]).filter((l) => righe.some((x) => x.livello === l)).map((l) => `${LIVELLI[l]}: ${righe.filter((x) => x.livello === l).length}`).join(" · ")}</td></tr></tfoot>
          </table>
        </div>
      </section>
      <p className="text-sm text-ink-muted">Un controllo è grigio? Quale file manca lo vedi in <Link className="text-brand underline" href="/caricamenti">Carica un file</Link>.</p>
    </div>
  );
}
