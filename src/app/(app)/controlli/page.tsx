import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { PallinoSemaforo } from "@/components/Semaforo";
import { unstable_cache } from "next/cache";
import { semaforiConAnnoPrima } from "@/lib/semafori";

// i controlli leggono tutti i cedolini dell'anno: il risultato si tiene 5 minuti, come il Cruscotto; segnare un caso lo azzera
const semaforiTenuti = unstable_cache(async () => ({ s: await semaforiConAnnoPrima(), alle: new Date().toISOString() }), ["semafori"], { revalidate: 300, tags: ["semafori"] });

export const dynamic = "force-dynamic";
export const metadata = { title: "Controlli — FleetDSP" };

export default async function ControlliPage() {
  await requireSuperAdmin();
  const { s, alle } = await semaforiTenuti();
  const n = (l: string) => s.filter((x) => x.livello === l).length;
  const tessere = [
    { l: "Da sistemare", v: n("rosso"), c: "text-danger", g: { cosa: "Controlli gravi con almeno un caso aperto.", da: "le sezioni del sito che fanno ogni controllo", come: "Conta i controlli segnati come gravi (soldi pagati in più, mezzi usati senza permesso, documenti scaduti) con casi sopra zero.", perche: "Sono le cose da guardare per prime." } },
    { l: "Da guardare", v: n("guarda"), c: "text-amber-700", g: { cosa: "Controlli con casi aperti che sono segnali, non errori certi.", da: "le sezioni del sito che fanno ogni controllo", come: "Conta i controlli non gravi con casi sopra zero.", perche: "Vanno aperti e valutati caso per caso." } },
    { l: "A posto", v: n("ok"), c: "text-emerald-700", g: { cosa: "Controlli senza nessun caso aperto.", da: "le sezioni del sito che fanno ogni controllo", come: "Conta i controlli con zero casi." } },
    { l: "Senza dato", v: n("nd"), c: "text-ink-muted", g: { cosa: "Controlli che non si possono fare perché manca un file o un dato.", da: "le sezioni del sito che fanno ogni controllo", come: "Conta i controlli il cui dato non è stato trovato.", perche: "Guarda in Caricamenti del mese cosa manca." } },
  ];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Controlli" title="C'è qualcosa che non va?" subtitle={`Conti fatti alle ${new Date(alle).toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" })}: si rifanno ogni 5 minuti. Tutti i controlli del sito in una pagina: una riga per controllo, con quanti casi sono aperti. Prima quelli da sistemare. Tocca la riga per aprire il dettaglio, la “i” per sapere cosa guarda. La vedi solo tu.`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tessere.map((t) => <div key={t.l} className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t.l}<Guida {...t.g} /></div><div className={`mt-1 text-2xl font-bold tabular-nums ${t.v ? t.c : ""}`}>{t.v}</div></div>)}
      </div>
      <section className="card p-4 md:p-5">
        <h2 className="text-[19px] font-semibold">I controlli<Guida cosa="Una riga per ogni controllo che il sito sa fare, con il numero di casi aperti oggi." da="Ogni numero viene dalla pagina che fa quel controllo: qui non si rifà nessun conto." come="Rosso = controllo grave con casi aperti; giallo = segnali da valutare; verde = nessun caso; grigio = manca il dato." perche="Per non dover ricordare dove sta ogni controllo: si parte da qui." /></h2>
        <div className="mt-2">
          <table className="table-base text-sm">
            <thead><tr><th>Controllo</th><th>Dove</th><th className="text-right">Casi aperti</th><th>Stato</th><th>In breve</th><th /></tr></thead>
            <tbody>
              {s.map((x) => (
                <tr key={x.id}>
                  <td className="font-semibold"><Link className="text-brand underline" href={x.href}>{x.titolo}</Link><Guida {...x.guida} /></td>
                  <td>{x.gruppo}</td>
                  <td className={`text-right font-mono text-base font-bold ${x.livello === "rosso" ? "text-danger" : x.livello === "guarda" ? "text-amber-700" : ""}`}>{x.casi ?? "—"}</td>
                  <td><PallinoSemaforo livello={x.livello} /></td>
                  <td className="text-xs text-ink-muted">{x.dettaglio}</td>
                  <td><Link className="btn-secondary" href={x.href}>Apri</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-sm text-ink-muted">Un controllo è grigio? Guarda in <Link className="text-brand underline" href="/caricamenti">Caricamenti del mese</Link> quale file manca.</p>
    </div>
  );
}
