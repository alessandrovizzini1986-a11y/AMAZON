import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { DOMANDE_VERIFICA, SOGLIA_VERIFICA, giroFinito, vistaDomanda } from "@/domain/corsi/percorso";
import { contesto, domandeVerifica, statoGiro } from "@/lib/corsi/sicurezza";
import { Firme, Verifica } from "@/components/corsi/percorso/Verifica";
import { firmaCarta, inviaVerifica } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verifica del giro sicuro — FleetDSP" };
const P = GIRO_SICURO;

/** L'arrivo: le sole domande del giro, senza il testo davanti; poi la firma delle sei Golden Rule. */
export default async function VerificaPage() {
  const user = await requireUser();
  const [s, c] = await Promise.all([statoGiro(user.id), contesto(user)]);
  if (!giroFinito(P.fermate, s.fatte)) redirect("/corsi/sicurezza");
  const titoli = Object.fromEntries(P.fermate.map((f) => [f.slug, f.titolo]));
  if (s.verifica.superataIl) {
    const il = new Date(s.verifica.superataIl).toLocaleDateString("it-IT", { timeZone: "Europe/Rome" });
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <PageHeader eyebrow={`${P.titolo} · arrivo`} title="Verifica superata" subtitle={`Superata il ${il}${s.verifica.tentativi > 1 ? `, al tentativo numero ${s.verifica.tentativi}` : ", al primo tentativo"}.`} backHref="/corsi/sicurezza" backLabel="La mappa del giro" />
        <Firme carte={P.carte.map((k) => ({ id: k.id, titolo: k.titolo, frase: k.frase }))} firmate={Object.fromEntries(s.firme)} firma={firmaCarta} />
        <p className="text-sm text-ink-muted">Tra 2 giorni, una settimana e un mese ti arrivano tre domande di ripasso in campanella: servono a non perdere quello che hai imparato. <Link href="/corsi/sicurezza/carte" className="underline">Le carte</Link> restano sempre nel mazzo.</p>
      </div>
    );
  }
  const domande = domandeVerifica(user.id, s.verifica.tentativi, c.versione).map(vistaDomanda);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader eyebrow={`${P.titolo} · arrivo`} title="La verifica" subtitle={`${DOMANDE_VERIFICA} domande su tutto il giro: ne bastano ${SOGLIA_VERIFICA}. Il testo qui non c'è: rispondi con quello che ti è rimasto.`} backHref="/corsi/sicurezza" backLabel="La mappa del giro" />
      {s.verifica.tentativi > 0 && <p className="rounded-control bg-surface-sunken px-4 py-3 text-sm">Tentativo numero {s.verifica.tentativi + 1}: le domande sono diverse da prima.</p>}
      <Verifica key={s.verifica.tentativi} domande={domande} invia={inviaVerifica} soglia={SOGLIA_VERIFICA} titoli={titoli} />
    </div>
  );
}
