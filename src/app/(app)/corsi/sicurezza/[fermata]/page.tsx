import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { renderMarkdown } from "@/lib/vademecum";
import { VademecumContent } from "../../../vademecum/VademecumContent";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { fermataPer, statoFermate } from "@/domain/corsi/percorso";
import { contesto, datiSito, statoGiro } from "@/lib/corsi/sicurezza";
import { FiguraStatica } from "@/components/corsi/percorso/Figure";
import { DatiDelSito } from "@/components/corsi/percorso/DatiDelSito";
import { FermataGioco } from "@/components/corsi/percorso/Mosse";
import { consegnaFermata } from "../actions";

export const dynamic = "force-dynamic";
const P = GIRO_SICURO;

export default async function FermataPage({ params }: { params: Promise<{ fermata: string }> }) {
  const user = await requireUser();
  const { fermata: slug } = await params;
  const i = P.fermate.findIndex((f) => f.slug === slug);
  if (i < 0) notFound();
  const [s, c] = await Promise.all([statoGiro(user.id), contesto(user)]);
  const stato = statoFermate(P.fermate, s.fatte)[i];
  if (stato === "chiusa") redirect("/corsi/sicurezza");
  const f = fermataPer(P.fermate[i], c.versione);
  // i numeri del sito si leggono solo se la fermata li mostra e la persona può vederli
  const d = f.guarda.some((g) => g.tipo === "sito") && c.station ? await datiSito(c) : null;
  const dopo = P.fermate[i + 1];
  const avanti = dopo ? { href: `/corsi/sicurezza/${dopo.slug}`, etichetta: `Avanti: ${dopo.titolo}` } : { href: s.verifica.superataIl ? "/corsi/sicurezza" : "/corsi/sicurezza/verifica", etichetta: s.verifica.superataIl ? "Torna alla mappa" : "Vai alla verifica" };
  const consegna = consegnaFermata.bind(null, f.slug);

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader eyebrow={`${P.titolo} · fermata ${i + 1} di ${P.fermate.length}${f.coordina ? " · per chi coordina" : ""}`} title={f.titolo} subtitle={f.apertura} backHref="/corsi/sicurezza" backLabel="La mappa del giro" />
      {stato === "fatta" && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">Fermata già consegnata: la puoi rileggere quando vuoi.</p>}
      <FermataGioco
        key={`${f.slug}-${c.versione}`}
        indovina={f.indovina} tocca={f.tocca} portaVia={f.portaVia} fatta={stato === "fatta"} consegna={consegna} avanti={avanti}
        carte={(f.carte ?? []).flatMap((id) => { const k = P.carte.find((x) => x.id === id); return k ? [{ id: k.id, titolo: k.titolo }] : []; })}
        guarda={<>{f.guarda.map((g, n) => (g.tipo === "sito" ? (d ? <DatiDelSito key={n} dato={g.dato} d={d} /> : null) : <FiguraStatica key={n} f={g} />))}</>}
        testo={<VademecumContent html={renderMarkdown(f.testo)} />}
      />
    </article>
  );
}
