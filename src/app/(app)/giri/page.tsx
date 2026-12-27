import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { nascostiElenchi, nascostiMenu, pagineCercabili } from "@/components/navModel";
import { passiTour } from "@/content/tour";
import { passiNovita } from "@/content/novita";
import { PASSI_PROVA, PROVA_HREF } from "@/content/provaMattina";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tour del sito — FleetDSP" };

/** Durata a occhio di un giro: circa 12 secondi a tappa, almeno un minuto. */
const minuti = (tappe: number) => Math.max(1, Math.round(tappe / 5));
const durata = (tappe: number) => `${tappe} tappe, circa ${minuti(tappe)} ${minuti(tappe) === 1 ? "minuto" : "minuti"}`;

/**
 * I due giri guidati del sito in una pagina sola (giro del sito del 18/12/2026: nel menu Aiuto erano due voci, «Tour del
 * sito» e «Novità del sito»). La pagina non fa partire niente da sé: i due pulsanti aprono Da fare con ?tour=1 o ?novita=1,
 * come facevano le due voci. Le tappe sono quelle che l'utente vedrà davvero (ruolo e pagine che può aprire).
 */
export default async function GiriPage() {
  const user = await requireUser();
  if (!can(user, "home.view")) redirect("/");
  const nome = user.name.trim().split(/\s+/)[0] || user.name;
  const tour = passiTour({ role: user.role, nome, nascosti: nascostiMenu(user) }).length;
  const pagine = new Set(pagineCercabili(user.role, nascostiElenchi(user)).map((p) => p.href.split(/[?#]/)[0]));
  // la tappa dei solleciti del tracking dipende da un'impostazione: qui serve solo il conto delle tappe, una in più o in meno non cambia la durata
  const novita = passiNovita({ nome, superAdmin: !!user.superAdmin, pagine, solleciti: false }).length;
  const giri: { titolo: string; href: string; pulsante: string; tappe: number; cosa: string }[] = [
    { titolo: "Il giro di benvenuto", href: "/home?tour=1", pulsante: "Fai il giro di benvenuto", tappe: tour, cosa: "Da fare, il menu gruppo per gruppo, il «?» e la «i» accanto ai numeri, il tuo account." },
    { titolo: "Novità del sito", href: "/home?novita=1", pulsante: "Guarda le novità", tappe: novita, cosa: "Cosa è cambiato a dicembre 2026: il menu con i nomi nuovi, il giro del portale di Amazon, i caricamenti e i controlli." },
    ...(pagine.has(PROVA_HREF) ? [{ titolo: "Il controllo di ogni mattina di GLS", href: PROVA_HREF, pulsante: "Prova una giornata inventata", tappe: PASSI_PROVA.length, cosa: "Resa e penali: cinque passi da fare davvero, su dati inventati. Poi dieci casi con il conto." }] : []),
  ];
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/giri" title="Tour del sito" subtitle="Le visite guidate del sito, una tappa alla volta." />
      <div className="grid gap-4 md:grid-cols-2">
        {giri.map((g) => (
          <section key={g.href} className="card flex flex-col gap-3 p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">{g.titolo}</h2>
            <p className="text-sm text-ink-muted">{g.cosa} {g.tappe > 0 && <span className="whitespace-nowrap">{durata(g.tappe)}.</span>}</p>
            <div className="mt-auto"><Link href={g.href} className="btn-primary">{g.pulsante}</Link></div>
          </section>
        ))}
      </div>
    </div>
  );
}
