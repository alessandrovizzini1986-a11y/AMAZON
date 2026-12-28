import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { renderMarkdown } from "@/lib/vademecum";
import { corso } from "@/content/corsi";
import { CASA_PENALI, CORSO_PENALI } from "@/domain/gls/accessoPenali";
import { chiaveLezione, statoLezioni, vista } from "@/domain/corsi/corsi";
import { VademecumContent } from "../../../vademecum/VademecumContent";
import { corsiBloccati, progresso } from "../../dati";
import { TrackingFinto } from "@/components/TrackingFinto";
import { FacSimile } from "@/components/FacSimile";
import { Esercizi } from "./Esercizi";
import { TrackingVero } from "./TrackingVero";
import { HoLetto } from "./HoLetto";
import { Rileggi } from "./Rileggi";

export const dynamic = "force-dynamic";

export default async function LezionePage({ params, searchParams }: { params: Promise<{ corso: string; lezione: string }>; searchParams: Promise<{ ripasso?: string; v?: string; test?: string }> }) {
  const user = await requireUser();
  const { corso: id, lezione: slug } = await params;
  const q = await searchParams;
  const c = corso(id), i = c?.lezioni.findIndex((l) => l.slug === slug) ?? -1;
  if (!c || i < 0) notFound();
  const l = c.lezioni[i];
  // chi segue le penali di GLS legge le lezioni di quel corso nell'ordine che vuole: ci arriva dalla regola citata, senza test da superare
  if (can(user, "gls.penali")) {
    if (c.id !== CORSO_PENALI) redirect(CASA_PENALI);
    const vicine = [c.lezioni[i - 1], c.lezioni[i + 1]];
    return (
      <article className="mx-auto flex max-w-4xl flex-col gap-6">
        <PageHeader eyebrow={`${c.titolo} · lezione ${i + 1} di ${c.lezioni.length}`} title={l.titolo} subtitle={l.obiettivo} backHref="/gls/mattina" backLabel="Controllo di ogni mattina" />
        <div className="card p-4 md:p-6"><VademecumContent html={renderMarkdown(l.testo)} /></div>
        <nav className="flex flex-wrap justify-between gap-3 border-t border-line pt-4 text-sm" aria-label="Lezioni vicine">
          {vicine.map((x, k) => (x ? <Link key={x.slug} className="btn-secondary" href={`/corsi/${c.id}/${x.slug}`}>{k ? `${x.titolo} →` : `← ${x.titolo}`}</Link> : <span key={k} />))}
        </nav>
      </article>
    );
  }
  const mostraFac = !!l.facSimile && can(user, "compliance.view");
  // tre letture indipendenti: partono insieme
  const [bloccati, mio, fac] = await Promise.all([
    corsiBloccati(user.id),
    progresso(user.id),
    mostraFac ? db.complianceFacSimile.findMany({ select: { file: true } }).catch(() => []) : Promise.resolve([] as { file: string }[]),
  ]);
  if (bloccati.has(c.id)) redirect("/corsi"); // corso non ancora aperto a questa persona
  const superate = new Set(c.lezioni.filter((x) => mio.get(chiaveLezione(c.id, x.slug))?.superataIl).map((x) => x.slug));
  const stato = statoLezioni(c, superate)[i];
  const ripasso = stato === "chiusa" && q.ripasso === "1" && can(user, "training.admin");
  if (stato === "chiusa" && !ripasso) redirect("/corsi");
  // lezione da superare: la variante degli esercizi segue i tentativi salvati; ripasso: quella chiesta dalla pagina
  const tentativi = mio.get(chiaveLezione(c.id, l.slug))?.tentativi ?? 0;
  const variante = stato === "aperta" ? tentativi : Math.max(0, Number(q.v) || 0);
  // i documenti di esempio si mostrano solo se sono davvero nel database
  const presenti = new Set(fac.map((f) => f.file));
  const dopo = c.lezioni[i + 1], prima = c.lezioni[i - 1];
  // il test sta a parte, dopo la lezione, in una schermata senza il testo: così le risposte non si leggono sopra
  // (titolare 10/12/2026). Tornando a rileggere, al rientro le domande cambiano.
  const inTest = !c.guida && q.test === "1";
  const base = `/corsi/${c.id}/${l.slug}`;
  const conQ = (x: Record<string, string>) => { const u = new URLSearchParams({ ...(ripasso ? { ripasso: "1" } : {}), ...(stato !== "aperta" && q.v ? { v: q.v } : {}), ...x }); return `${base}${u.size ? `?${u}` : ""}`; };

  return (
    <article className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader eyebrow={`${c.titolo} · lezione ${i + 1} di ${c.lezioni.length}`} title={l.titolo} subtitle={`${l.obiettivo} Circa ${l.minuti} minuti.`} />
      {ripasso && <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">La stai guardando come tutor: gli esercizi si correggono, ma la lezione non risulta superata.</p>}
      {stato === "superata" && !c.guida && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">Lezione già superata: puoi rileggerla e rifare gli esercizi quando vuoi, resta superata.</p>}
      {inTest ? (
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <p className="mr-auto text-sm"><b>Test della lezione.</b> Il testo qui non c&apos;è: rispondi con quello che hai imparato.{stato === "aperta" ? " Se torni a rileggere, al rientro le domande cambiano." : ""}</p>
          <Rileggi corso={c.id} slug={l.slug} conta={stato === "aperta"} href={stato === "aperta" ? base : conQ({ v: String(variante + 1) })} />
        </div>
      ) : <>
      <div className="card p-4 md:p-6"><VademecumContent html={renderMarkdown(l.testo)} /></div>
      {l.figure && (
        <section className="card flex flex-col gap-5 p-4 md:p-6" aria-label="Come lo vedi nel file">
          <div>
            <h2 className="text-[19px] font-semibold">Come lo vedi nel file</h2>
            <p className="text-sm text-ink-muted">È un tracking disegnato come quello vero, con nomi inventati. Le righe e l&apos;ordine sono gli stessi del file Excel.</p>
          </div>
          {l.figure.map((f, k) => <div key={k} className="flex flex-col gap-1"><TrackingFinto t={f.tracking} /><p className="text-sm">{f.didascalia}</p></div>)}
        </section>
      )}
      {l.facSimile && mostraFac && (
        <section className="card flex flex-col gap-6 p-4 md:p-6" aria-label="I fac-simile del portale">
          <div>
            <h2 className="text-[19px] font-semibold">I fac-simile del portale</h2>
            <p className="text-sm text-ink-muted">Il <b>fac-simile</b> è l&apos;esempio che il Compliance Tool mette accanto a ogni folder, con dati inventati. Dove c&apos;è, sotto trovi anche <b>un documento nostro</b>, caricato davvero sul portale: è così che arriva a te.</p>
          </div>
          {l.facSimile.map((f) => (
            <div key={f.file} className="flex flex-col gap-2 border-t border-line pt-4 first:border-t-0 first:pt-0">
              <h3 className="font-semibold">{f.titolo}</h3>
              <p className="text-sm"><b>Cosa guardare:</b> {f.guarda}</p>
              <FacSimile file={f.file} titolo={`${f.titolo}, fac-simile del portale`} />
              {(f.nostro ?? []).filter((n) => presenti.has(n.file)).map((n) => (
                <div key={n.file} className="mt-2 flex flex-col gap-2 rounded-control bg-brand-light p-3">
                  <p className="text-sm"><b className="text-brand">Il nostro, caricato davvero.</b> {n.nota}</p>
                  <FacSimile file={n.file} titolo={`${f.titolo}, documento nostro`} />
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
      {l.consigli && (
        <section className="card flex flex-col gap-2 border-brand/30 bg-brand-light p-4 md:p-6" aria-label="Consigli">
          <h2 className="text-[19px] font-semibold">💡 Consigli pratici</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px]">{l.consigli.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      )}
      {l.approfondisci && (
        <p className="text-sm text-ink-muted">Se vuoi saperne di più: {l.approfondisci.map((a, k) => <span key={a.href}>{k > 0 && " · "}<Link className="underline" href={a.href}>{a.label}</Link></span>)}</p>
      )}
      </>}
      {c.guida ? <HoLetto corso={c.id} slug={l.slug} letta={stato === "superata"} dopo={dopo ? { href: `/corsi/${c.id}/${dopo.slug}`, titolo: dopo.titolo } : null} />
        : !inTest ? (
          <div className="card flex flex-wrap items-center gap-3 p-4">
            <p className="mr-auto text-sm">{stato === "superata" ? "Lezione superata: puoi rifare il test quando vuoi." : `Hai letto tutto? Il test ha ${l.esercizi.length} domande e si fa senza il testo davanti.`}</p>
            <Link href={conQ({ test: "1" })} className="btn-primary">Fai il test →</Link>
          </div>
        ) : <Esercizi key={variante} corso={c.id} slug={l.slug} esercizi={l.esercizi.map((g) => vista(g, variante))} variante={variante} conta={stato === "aperta"}
        dopo={dopo ? { href: `/corsi/${c.id}/${dopo.slug}`, titolo: dopo.titolo } : null} tentativi={tentativi} />}
      {l.trackingVero && !inTest && <TrackingVero />}
      <nav className="flex flex-wrap justify-between gap-3 border-t border-line pt-4 text-sm" aria-label="Lezioni vicine">
        {prima ? <Link className="btn-secondary" href={`/corsi/${c.id}/${prima.slug}`}>← {prima.titolo}</Link> : <span />}
        <Link className="btn-secondary" href="/corsi">Tutte le lezioni</Link>
      </nav>
    </article>
  );
}
