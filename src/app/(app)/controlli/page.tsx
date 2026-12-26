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
export const metadata = { title: "Cosa non torna — FleetDSP" };

const LIVELLI = { rosso: "Da sistemare", guarda: "Da guardare", ok: "A posto", nd: "Senza dato" } as const;
type LivelloFiltro = keyof typeof LIVELLI;
/** Su cosa ha lavorato un controllo sta nella sua «i»; resta in vista solo se dentro ci sono righe senza il dato. */
const conSenzaDato = (copertura: string) => /\bsenza (?!casi)|\bmanca|non giudicabil|da controllare|non ancora|solo nel|solo da una/i.test(copertura);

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
  const anteprima = (l: string): [string, string][] => di(l).slice(0, 12).map((x) => [x.titolo, x.casi === null || x.casi === undefined ? "—" : `${x.casi} ${x.casi === 1 ? "caso" : "casi"}`]);
  const tocca = " Tocca il numero per vedere solo questi.";
  const tessere: { l: LivelloFiltro; v: number; sotto?: string; t?: "danger" | "warn" | "ok"; g: { cosa: string; da: string; come: string; perche?: string } }[] = [
    { l: "rosso", v: n("rosso"), sotto: "cose gravi", t: "danger", g: { cosa: "I controlli gravi con almeno un caso.", da: "La pagina che fa ogni controllo.", come: "Gravi = soldi pagati in più, furgoni usati senza permesso, documenti scaduti." + tocca, perche: "Sono le cose da guardare per prime." } },
    { l: "guarda", v: n("guarda"), sotto: "forse un errore, forse no", t: "warn", g: { cosa: "Controlli con dei casi che sono segnali, non errori certi.", da: "La pagina che fa ogni controllo.", come: "Si contano i controlli, non i casi." + tocca, perche: "Vanno guardati uno per uno." } },
    { l: "ok", v: n("ok"), t: "ok", g: { cosa: "Controlli senza nessun caso.", da: "La pagina che fa ogni controllo.", come: "Si contano i controlli." + tocca } },
    { l: "nd", v: n("nd"), g: { cosa: "Controlli che non si possono fare perché manca un file o un dato.", da: "La pagina che fa ogni controllo.", come: "Si contano i controlli." + tocca, perche: "Quale file manca lo vedi in «Carica un file»." } },
  ];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/controlli" title="Cosa non torna" subtitle="I controlli che il sito fa da solo su soldi, persone e furgoni." />
      <p className={`text-base font-semibold ${frase.tuttoOk ? "text-ok" : ""}`}>{frase.testo}{ciechi ? <span className="font-normal"> Manca qualche dato che doveva già esserci, e i numeri che ne dipendono sono stime: <Link className="text-brand underline" href="/caricamenti?sezione=registro#punti-ciechi">vedi quali</Link>.</span> : ciechi === null ? <span className="font-normal"> Non so se manca qualche dato: adesso non riesco a leggerlo.</span> : null}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tessere.map((t) => <NumeroDettaglio key={t.l} etichetta={LIVELLI[t.l]} valore={t.v} sotto={t.v ? t.sotto : undefined} href={filtro === t.l ? "/controlli#elenco" : `/controlli?livello=${t.l}#elenco`} attivo={filtro === t.l} anteprima={t.v <= 15 ? anteprima(t.l) : undefined} totaleRighe={t.v} tono={t.v ? t.t : undefined} guida={t.g} />)}
      </div>
      <AvvisoDatiMancanti />
      <section id="elenco" className="card scroll-mt-4 p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">I controlli{filtro ? ` · ${LIVELLI[filtro].toLowerCase()} (${righe.length})` : ""}{filtro && <Link href="/controlli#elenco" className="ml-3 text-sm font-normal text-brand underline">togli il filtro</Link>}<Guida cosa="Una riga per ogni controllo, con i casi di oggi." da="La pagina che fa quel controllo." come="Rosso = da sistemare; giallo = da guardare; verde = a posto; grigio = manca il dato. Su cosa ha lavorato ogni controllo è scritto nella sua «i». I conti si rifanno quando cambiano i dati, al più tardi dopo un'ora." perche="Per non dover ricordare dove sta ogni controllo." /></h2>
        <div className="mt-2">
          <table className="table-base text-sm">
            <thead><tr><th>Controllo</th><th>Dove</th><th className="text-right">Casi</th><th>Stato</th><th>In breve</th><th /></tr></thead>
            <tbody>
              {righe.map((x) => (
                <tr key={x.id}>
                  <td className="font-semibold"><Link className="text-brand underline" href={x.href}>{x.titolo}</Link><Guida {...x.guida} come={x.copertura && !conSenzaDato(x.copertura) ? `${x.guida.come ? `${x.guida.come} ` : ""}Controllati adesso: ${x.copertura}.` : x.guida.come} /></td>
                  <td>{x.gruppo}</td>
                  <td className={`text-right font-mono text-base font-bold ${x.livello === "rosso" ? "text-danger" : x.livello === "guarda" ? "text-amber-700" : ""}`}><Link className="hover:underline" href={x.href} aria-label={`${x.titolo}: ${x.casi ?? "nessun dato"}. Apri il controllo`}>{x.casi ?? "—"}</Link></td>
                  <td><PallinoSemaforo livello={x.livello} /></td>
                  <td className="text-xs text-ink-muted">{x.dettaglio}{x.copertura && conSenzaDato(x.copertura) && <span className="mt-0.5 block">Controllati: {x.copertura}</span>}</td>
                  <td><Link className="btn-secondary" href={x.href}>Guarda →</Link></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{righe.length} {righe.length === 1 ? "controllo" : "controlli"}</td><td /><td colSpan={3}>{(Object.keys(LIVELLI) as LivelloFiltro[]).filter((l) => righe.some((x) => x.livello === l)).map((l) => `${LIVELLI[l]}: ${righe.filter((x) => x.livello === l).length}`).join(" · ")}</td></tr></tfoot>
          </table>
        </div>
      </section>
      <p className="text-sm text-ink-muted">Conti delle {new Date(alle).toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" })}. Un controllo è grigio? Quale file manca lo vedi in <Link className="text-brand underline" href="/caricamenti">Carica un file</Link>. Lo stesso totale cambia da una pagina all&apos;altra? Il perché è in <Link className="text-brand underline" href="/controlli/totali">Totali a confronto</Link>.</p>
    </div>
  );
}
