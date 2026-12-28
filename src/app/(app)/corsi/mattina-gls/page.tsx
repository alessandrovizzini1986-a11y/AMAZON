import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { apreFileGls } from "@/lib/gls/accesso";
import { PageHeader } from "@/components/ui";
import { CASI, PASSI_PROVA, PROVA_HREF } from "@/content/provaMattina";
import { Casi } from "./Casi";
import { Prova } from "./Prova";

export const dynamic = "force-dynamic";
export const metadata = { title: "Impara il controllo di ogni mattina — FleetDSP" };

const PARTI = [{ id: "", nome: "Chi fa cosa" }, { id: "prova", nome: "Prova una giornata" }, { id: "casi", nome: "Dieci casi" }] as const;
const href = (id: string) => (id ? `${PROVA_HREF}?parte=${id}` : PROVA_HREF);
const PAROLE: [string, string][] = [
  ["Sede", "Il deposito GLS di Castel Maggiore, dove lavoriamo."],
  ["Resa", "Quanti pacchi consegnati su cento. Il contratto conta anche quelli rimasti in deposito, e ne chiede 95 ogni mese."],
  ["Palmare", "L'apparecchio dell'autista. Il suo numero dice di quale giro si parla."],
  ["Esito", "Com'è finita una consegna o un ritiro. Lo scrive l'autista sul palmare. Se manca, GLS può multarci."],
  ["Giacenza", "Il pacco che non si può consegnare aspetta in sede. Va aperta, così chi ha spedito dice cosa fare."],
  ["NAP", "Il foglio firmato che prova che al ritiro ci siamo andati, anche se non è riuscito: niente da prendere, cliente assente, merce non pronta."],
  ["Ticket", "La segnalazione su ServiceNow, il sistema di GLS. Se la causa è esterna, senza ticket non conta."],
  ["Mandato", "Il file con cui GLS conta il lavoro. Si carica ogni giorno; le penali sono solo in quello del mese intero."],
  ["Stampa", "Il file di GLS con l'esito di ogni consegna, o di ogni ritiro. È la nostra prova."],
  ["Express 12", "Un pacco da consegnare entro le 12."],
  ["Exchange", "Si consegna un pacco e se ne ritira un altro, nello stesso momento."],
];

/**
 * Il giro guidato del controllo di ogni mattina di GLS (titolare 27/12/2026): come gira il lavoro, una giornata inventata da provare
 * sulla pagina vera, dieci casi con il conto. La apre l'ufficio (`costi.view`) e chi segue le penali: i numeri veri li vedono solo loro due, il titolare e chi segue le penali. Qui è tutto finto.
 */
export default async function MattinaGlsProva({ searchParams }: { searchParams: Promise<{ parte?: string }> }) {
  const user = await requireUser();
  const segue = can(user, "gls.penali"), apre = segue || !!user.superAdmin;
  if (!segue && !can(user, "costi.view")) redirect("/");
  const { parte: chiesta } = await searchParams, parte = PARTI.find((p) => p.id === chiesta)?.id ?? "", file = parte ? false : await apreFileGls(user);
  const vai = (h: string, testo: string) => <Link href={h} className="font-semibold text-brand underline">{testo}</Link>;
  const GIRO: { quando: string; chi: string; cosa: React.ReactNode }[] = [
    { quando: "La sera", chi: "La sede", cosa: "Chiude gli esiti, apre le giacenze e chiede il perché di ogni «non consegnata»." },
    { quando: "La mattina dopo", chi: "Chi carica i file", cosa: <>Mette sul sito i file di ieri: mandato, consegne, ritiri, pannello, log e report.{file && <> {vai("/gls/file", "Carica i file GLS")}</>}</> },
    { quando: "Subito dopo", chi: "Chi segue le penali", cosa: <>Guarda la resa, sente la sede, scrive il perché e chiude la giornata. Sono cinque passi, sempre gli stessi, sulla stessa pagina.{apre && <> {vai("/gls/mattina", "Controllo di ogni mattina")}</>}</> },
    { quando: "Una volta al mese, con le penali", chi: "Chi segue le penali", cosa: <>Il sito dice quali penali non tornano con i nostri file. Prepara la lettera, con la prova.{apre && <> {vai("/costi/gls/mandati/contesta", "Contesta le penali GLS")}</>}</> },
    { quando: "A fine mese", chi: "Chi segue le penali", cosa: "Scarica l'Excel e rifà i conti: ogni riga dice il file di GLS da cui viene." },
  ];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina={PROVA_HREF} title="Impara il controllo di ogni mattina" subtitle="Come si tengono d'occhio resa e penali di GLS, provando su una giornata inventata." backHref={segue ? "/gls/mattina" : "/corsi"} backLabel={segue ? "Controllo di ogni mattina" : "Tutti i corsi"} />
      <nav aria-label="Le parti del giro" className="flex flex-wrap gap-2">{PARTI.map((p) => <Link key={p.id} href={href(p.id)} aria-current={p.id === parte ? "page" : undefined} className={`inline-flex min-h-[44px] items-center rounded-full border px-4 text-[14.5px] font-semibold ${p.id === parte ? "border-brand bg-brand text-white" : "border-line bg-surface-raised"}`}>{p.nome}</Link>)}</nav>
      {parte === "prova" ? <Prova /> : parte === "casi" ? <Casi /> : (<>
        <section className="card p-4 md:p-6">
          <p className="text-[19px] font-semibold leading-snug">Ogni mattina si guarda ieri, così un errore si chiude prima che diventi una penale.</p>
          <div className="mt-4 flex flex-wrap gap-2"><Link href={href("prova")} className="btn-primary min-h-[44px]">Prova una giornata: {PASSI_PROVA.length} tappe</Link><Link href={href("casi")} className="btn-secondary min-h-[44px]">Guarda i {CASI.length} casi</Link></div>
        </section>
        <section className="card p-4 md:p-6" aria-labelledby="giro-t">
          <h2 id="giro-t" className="text-[18px] font-semibold">Chi fa cosa, in fila</h2>
          <ol className="mt-3 flex flex-col">{GIRO.map((x, i) => <li key={x.quando} className="flex gap-3 border-t border-line py-3 first:border-t-0"><span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-[14px] font-bold text-white">{i + 1}</span><div className="text-[15px]"><p><b>{x.quando}</b> <span className="text-ink-muted">· {x.chi}</span></p><p className="mt-0.5">{x.cosa}</p></div></li>)}</ol>
          {!apre && <p className="mt-2 text-[14.5px] text-ink-muted">La pagina vera la aprono il titolare e chi segue le penali. Qui impari cosa ti può chiedere, e perché.</p>}
        </section>
        <section className="card p-4 md:p-6" aria-labelledby="parole-t">
          <h2 id="parole-t" className="text-[18px] font-semibold">Le parole da sapere</h2>
          <dl className="mt-3 grid gap-x-8 gap-y-3 md:grid-cols-2">{PAROLE.map(([a, b]) => <div key={a}><dt className="text-[15px] font-semibold">{a}</dt><dd className="text-[14.5px]">{b}</dd></div>)}</dl>
        </section>
        <section id="excel" className="card scroll-mt-28 p-4 md:p-6">
          <h2 className="text-[18px] font-semibold">Tocca con mano l&apos;Excel</h2>
          <p className="mt-1 text-[14.5px]">È lo stesso file del mese, con la giornata inventata della prova. Apri «Riepilogo» e tocca un numero: in alto vedi la formula. Si scrive solo nelle celle gialle.</p>
          <ul className="mt-2 list-disc pl-5 text-[14.5px]"><li>In «Da chiudere» scrivi «sì» in una cella gialla: la riga si chiude e gli euro scendono.</li><li>Il ritiro a vuoto è diverso: «sì» vuol dire che il foglio firmato c'è, «no» che manca. Con «no» gli euro salgono.</li><li>In «Soglie e importi» scrivi un fatturato: vedi quanto vale il malus.</li></ul>
          <p className="mt-3"><a href="/api/corsi/mattina-gls" className="btn-secondary inline-flex min-h-[44px]">Scarica l&apos;Excel di prova</a></p>
        </section>
        <p className="text-[14.5px]">Vuoi approfondire? {vai("/corsi/penali-gls/chi-paga", "Il corso sulle penali GLS")} · {vai("/vademecum/21-penali-gls", "Tutte le penali, nelle istruzioni")}</p>
      </>)}
    </div>
  );
}
