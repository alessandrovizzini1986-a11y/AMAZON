import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { RIPASSI, vistaDomanda } from "@/domain/corsi/percorso";
import { contesto, domandeRipasso, statoGiro } from "@/lib/corsi/sicurezza";
import { Verifica } from "@/components/corsi/percorso/Verifica";
import { inviaRipasso } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ripasso lampo — FleetDSP" };
const P = GIRO_SICURO;
const QUANDO = ["due giorni", "una settimana", "un mese"];

/** Tre domande a distanza di tempo: ricordare è un esercizio (ricerca in docs/corsi/PROMPT_corso_sicurezza_hse.md). */
export default async function RipassoPage({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const user = await requireUser();
  const n = Math.min(RIPASSI.length - 1, Math.max(0, Number((await searchParams).n) || 0));
  const [s, c] = await Promise.all([statoGiro(user.id), contesto(user)]);
  if (!s.verifica.superataIl) redirect("/corsi/sicurezza");
  const domande = domandeRipasso(user.id, n, c.versione).map(vistaDomanda);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader eyebrow={`${P.titolo} · ripasso ${n + 1} di ${RIPASSI.length}`} title="Ripasso lampo" subtitle={`Tre domande, a ${QUANDO[n]} dalla verifica. Non danno voto: servono a tenere in mente le cose che contano.`} backHref="/corsi/sicurezza" backLabel="La mappa del giro" />
      {s.ripassi.get(n)?.fattoIl && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">Questo ripasso l&apos;hai già fatto: puoi rifarlo quando vuoi.</p>}
      <Verifica domande={domande} invia={inviaRipasso.bind(null, n)} soglia={domande.length} titoli={Object.fromEntries(P.fermate.map((f) => [f.slug, f.titolo]))} ripasso />
    </div>
  );
}
