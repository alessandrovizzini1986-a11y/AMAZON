import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { AvvisoDatiMancanti } from "@/components/AvvisoDatiMancanti";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { CaricoSettimane } from "@/components/CaricoSettimane";
import { NavIcon } from "@/components/icons";
import { Guida } from "@/components/Guida";
import { bloccato, menuPer } from "@/components/navModel";
import { percorsiCosti, percorsoFattureSettimana, percorsoPresenzeOra, percorsoTelepassOra } from "@/lib/percorsi";
import { daFare, type Percorso } from "@/domain/percorsi/percorso";
import { incrociOrganico } from "@/lib/personale/organico";
import { ultimaQueryStd } from "@/lib/personale/std";
import { rolExfInScadenza } from "@/lib/personale/rolExf";
import { inScadenzaNelMese } from "@/domain/personale/std";
import { allerteTariffe, etaMesi, versioniCDL, versioniMog } from "../costi/dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home — FleetDSP" };

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const it = (s: string) => s.split("-").reverse().join("/");

/** Home: cosa c'è da fare questa settimana e questo mese (dai percorsi dei moduli), gli avvisi e tutte le sezioni. */
export default async function HomePage() {
  const user = await requireUser();
  if (!can(user, "home.view")) redirect("/");
  // tutto in parallelo: percorsi, avvisi sui costi e incroci dell'organico non dipendono l'uno dall'altro
  const allerte = can(user, "costi.view") ? Promise.all([allerteTariffe(), versioniCDL(), versioniMog()]) : null;
  const incroci = user.superAdmin ? incrociOrganico() : null;
  const std = user.superAdmin ? ultimaQueryStd() : null;
  const rolExf = user.superAdmin ? rolExfInScadenza().catch(() => null) : null;
  const [costi, fatture, presenze, telepass] = await Promise.all([
    can(user, "costi.run") ? percorsiCosti() : Promise.resolve([] as Percorso[]),
    can(user, "fatture.import") ? percorsoFattureSettimana() : Promise.resolve(null),
    can(user, "presenze.run") ? percorsoPresenzeOra() : Promise.resolve(null),
    can(user, "telepass.run") ? percorsoTelepassOra() : Promise.resolve(null),
  ]);
  // le pagine che il super admin ha nascosto a questo utente non si propongono: niente "Vai" verso di loro, e via i percorsi tutti nascosti
  const nascosta = (href?: string) => !!href && bloccato(href.split(/[?#]/)[0], user.nascosti ?? []);
  const tuttiNascosti = (p: Percorso) => { const h = p.passi.filter((x) => x.href); return h.length > 0 && h.every((x) => nascosta(x.href)); };
  const visibili = [fatture, presenze, telepass, ...costi].filter((p): p is Percorso => !!p && !tuttiNascosti(p));
  const lista = daFare(visibili);
  const aperti = lista.filter((x) => !x.completo), chiusi = lista.filter((x) => x.completo);

  const avvisi: { testo: React.ReactNode; href: string; grave?: boolean }[] = [];
  if (allerte) {
    const [tar, cdl, mog] = await allerte;
    for (const a of tar) avvisi.push({ testo: <>Cambio tariffa {a.voce === "TRASFERTA" ? "trasferta" : a.voce === "TRASFERTA_GLS" ? "trasferta GLS" : "extra domenica"} tra <b>{a.giorni} giorni</b>: dal {it(a.validaDal!)} {eur(a.precedente ?? 0)} → {eur(a.valore!)} €/giorno</>, href: "/costi/parametri#tariffe", grave: a.allerta === 7 });
    if (!cdl[0]) avvisi.push({ testo: "Nessuna anagrafica CDL caricata: la stima SIC non si può fare", href: "/costi/parametri#anagrafica", grave: true });
    else if (etaMesi(cdl[0].mese) > 3) avvisi.push({ testo: <>L&apos;anagrafica CDL più recente è del {it(cdl[0].mese)}: ha più di 3 mesi, chiedi a HR quella aggiornata</>, href: "/costi/parametri#anagrafica" });
    if (mog[0] && (Date.now() - Date.parse(mog[0].versione)) / 864e5 > 40) avvisi.push({ testo: <>Il file MOG di Adecco è del {it(mog[0].versione)}: ha più di 40 giorni, chiedi quello aggiornato al referente dell'agenzia</>, href: "/costi/parametri#mog" });
  }
  // incroci dell'organico HR con telefoni, SIM e anagrafica costi: nomi solo nella pagina Buste paga (super admin)
  if (incroci) {
    const inc = await incroci;
    if (inc?.daRitirare.length) avvisi.push({ testo: <><b>{inc.daRitirare.length} {inc.daRitirare.length === 1 ? "persona uscita ha" : "persone uscite hanno"}</b> ancora telefono o SIM a loro nome: da ritirare</>, href: "/personale-buste?scheda=organico#incroci", grave: true });
    if (inc?.inScadenza.length) avvisi.push({ testo: <><b>{inc.inScadenza.length} {inc.inScadenza.length === 1 ? "contratto a termine scade" : "contratti a termine scadono"}</b> entro 60 giorni (il primo tra {inc.inScadenza[0].giorni} giorni)</>, href: "/personale-buste?scheda=organico#incroci" });
    if (inc && inc.mancanoInCdl.length + inc.cdlDaTogliere.length > 0) avvisi.push({ testo: <>L&apos;anagrafica dei costi non combacia con l&apos;organico HR: {inc.mancanoInCdl.length} in forza senza costo, {inc.cdlDaTogliere.length} con costo ma non più in forza</>, href: "/personale-buste?scheda=organico#incroci" });
  }
  if (std) {
    const q = await std;
    const sl = q ? inScadenzaNelMese(q.contratti, new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })) : [];
    const scad = sl.length, amz = sl.filter((c) => c.cliente === "AMAZON").length;
    // Amazon e GLS detti separati: Buste paga → Somministrati conta solo Amazon (review 15/12/2026)
    if (scad) avvisi.push({ testo: <><b>{scad} {scad === 1 ? "contratto STD scade" : "contratti STD scadono"}</b> questo mese ({amz} Amazon + {scad - amz} GLS, compresi quelli già finiti dal 1°; file dell&apos;agenzia al {q!.versione.slice(8)}/{q!.versione.slice(5, 7)}): da prorogare o lasciar scadere</>, href: "/personale-buste?scheda=organico#std" });
  }
  if (rolExf) {
    const r = await rolExf;
    if (r?.totali.persone) {
      const giorni = Math.ceil((Date.parse(r.scadenza + "T23:59:59Z") - Date.now()) / 864e5);
      avvisi.push({ testo: <><b>{r.totali.persone} persone</b> devono ancora godere ROL ed ex festività {r.anno}: {r.totali.rol.toLocaleString("it-IT")} h di ROL e {r.totali.exfest.toLocaleString("it-IT")} h di ex festività{r.totali.valore ? ` (${r.totali.valore.toLocaleString("it-IT")} €)` : ""}. Entro il 31/03 (mancano {giorni} giorni), poi si pagano ad aprile</>, href: "/personale-buste?scheda=ferie#rol-exf", grave: giorni <= 31 });
    }
  }
  const avvisiVisti = avvisi.filter((a) => !nascosta(a.href));
  const gruppi = menuPer(user.role, user.nascosti).map((g) => (g.id === "home" ? { ...g, items: g.items.filter((v) => v.href !== "/home") } : g)).filter((g) => g.items.length > 0);
  const nome = user.name.split(" ")[0];
  const oggi = new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow={`Oggi · Da fare · ${oggi}`} title={`Ciao ${nome}, ecco cosa c'è da fare`}
        subtitle="Le scadenze della settimana e del mese si aggiornano da sole con quello che carichi nel sito. Premi Vai per andare dritto al passo da fare." />
      {/* avviso unico dei dati mancanti, come in Cruscotto e Controlli (review 15/12/2026); i file sono cose da super admin */}
      {user.superAdmin && <AvvisoDatiMancanti />}

      <section aria-labelledby="dafare" data-tour="dafare">
        <h2 id="dafare" className="mb-3 text-[19px] font-semibold">Da fare {aperti.length > 0 && <span className="ml-1 rounded-full bg-brand px-2 py-0.5 align-middle text-xs font-semibold text-white">{aperti.length}</span>}<Guida cosa="I lavori a scadenza della settimana e del mese: quanti passi hai già fatto e qual è il prossimo." da="Quello che è già stato caricato nel sito: fatture, presenze, Telepass e carburante, costi. Vedi solo i lavori delle pagine che usi." come="Per ogni lavoro si contano i passi obbligatori fatti sul totale; quelli facoltativi non contano. Il numero accanto al titolo è quanti lavori sono ancora aperti." perche="Per sapere da dove cominciare: «Vai» porta dritto al passo da fare." /></h2>
        {lista.length === 0 ? (
          <p className="rounded-control bg-surface px-4 py-3 text-sm text-ink-muted">Nessun lavoro a scadenza tra le pagine che usi.</p>
        ) : aperti.length === 0 ? (
          <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">✓ Tutto fatto per questa settimana e questo mese.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {aperti.map((x) => (
              <article key={x.id} className="card flex flex-col gap-2 p-4 md:p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{x.titolo}</h3>
                  <span className="shrink-0 text-xs text-ink-muted">{x.fatti} di {x.obbligatori} passi</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden><div className="h-full rounded-full bg-brand" style={{ width: `${(x.fatti / Math.max(1, x.obbligatori)) * 100}%` }} /></div>
                {x.prossimo && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span><span className="text-ink-muted">Ora: </span>{x.prossimo.titolo}{x.prossimo.nota && <span className="text-ink-muted"> ({x.prossimo.nota})</span>}</span>
                    {x.prossimo.href && !nascosta(x.prossimo.href) && <Link href={x.prossimo.href} className="btn-primary px-3 py-1.5 text-sm">Vai</Link>}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
        {chiusi.length > 0 && <p className="mt-3 text-sm text-ok">✓ Già fatto: {chiusi.map((x) => x.titolo).join(" · ")}</p>}
      </section>

      {avvisiVisti.length > 0 && (
        <section aria-labelledby="avvisi" data-tour="avvisi">
          <h2 id="avvisi" className="mb-3 text-[19px] font-semibold">Avvisi<Guida cosa="Le cose che stanno per scadere o che non tornano: cambi di tariffa, anagrafiche vecchie, contratti in scadenza, telefoni da ritirare, ROL ed ex festività ancora da godere." da="I parametri dei costi, l'organico HR, il file dei somministrati dell'agenzia e le buste paga. Alcuni avvisi li vede solo il titolare." come="Si ricalcolano ogni volta che apri la pagina: rosso = urgente, giallo = da tenere d'occhio." perche="Per non scoprire una scadenza quando è già passata: «Apri» porta alla pagina dove si sistema." /></h2>
          <ul className="flex flex-col gap-2">
            {avvisiVisti.map((a, i) => (
              <li key={i} className={`flex flex-wrap items-center justify-between gap-2 rounded-control px-4 py-3 text-sm ${a.grave ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"}`}>
                <span>{a.testo}</span><Link href={a.href} className="font-semibold underline">Apri</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {user.superAdmin && <CaricoSettimane />}
      <section aria-labelledby="sezioni">
        <h2 id="sezioni" className="mb-3 text-[19px] font-semibold">Tutte le sezioni<Guida cosa="Tutte le pagine del sito che puoi aprire, raggruppate come nel menu." da="Il menu del sito: ci sono solo le pagine consentite al tuo ruolo e non nascoste per te." perche="Per arrivare a qualsiasi pagina da qui, con una riga che dice a cosa serve." /></h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {gruppi.map((g) => (
            <div key={g.id} data-tour={`gruppo-${g.id}`} className="card p-4 md:p-5">
              <h3 className="mb-2 flex items-center gap-2 font-semibold"><NavIcon name={g.icon} className="h-4 w-4 text-brand" />{g.label}</h3>
              <ul className="flex flex-col">
                {g.items.map((v) => (
                  <li key={v.href}><Link href={v.href} className="flex min-h-[44px] flex-col justify-center rounded-control px-2 py-1.5 hover:bg-surface [@media(pointer:coarse)]:!flex [@media(pointer:coarse)]:!items-stretch">
                    <span className="font-medium text-brand">{v.label}</span>{v.descr && <span className="text-xs text-ink-muted">{v.descr}</span>}
                  </Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
