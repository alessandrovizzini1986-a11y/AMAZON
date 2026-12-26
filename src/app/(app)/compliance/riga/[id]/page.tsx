
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { iso, oggiRoma } from "@/lib/compliance/dati";
import { giorniA, it, NOME_REGOLA, nomeMese, type Regola } from "@/domain/compliance/scadenze";
import { COLORE_STATO, NOME_STATO, puoSpuntare, puoTogliereSpunta, type Stato } from "@/domain/compliance/stato";
import { FAC_SIMILE } from "@/domain/compliance/seed";
import { nomeEntita } from "@/domain/compliance/mail";
import { ScadenzaForm } from "./ScadenzaForm";
import { SpuntaRiga } from "./SpuntaRiga";
import { Guida } from "@/components/Guida";

export const dynamic = "force-dynamic";

/** Scheda di un folder in un mese: cosa caricare, come, entro quando, e la storia della riga. */
export default async function RigaPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!can(user, "compliance.view")) redirect("/");
  const r = await db.complianceRiga.findUnique({ where: { id: (await params).id }, include: { template: true, storico: { orderBy: { data: "desc" } } } });
  if (!r) notFound();
  const t = r.template, oggi = oggiRoma(), portale = iso(r.scadenzaPortale), interna = iso(r.scadenzaInterna);
  const quando = (d: Date) => d.toLocaleString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
  const gg = (d: string | null) => (d ? ` (${giorniA(d, oggi) < 0 ? `${-giorniA(d, oggi)} giorni fa` : `tra ${giorniA(d, oggi)} giorni`})` : "");
  const lul = /LUL/.test(t.folder);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageHeader backHref="/compliance" backLabel="Documenti da mandare" eyebrow={`${nomeEntita(t.entita)} · ${t.area} · ${nomeMese(r.anno, r.mese)}`} title={t.folder} subtitle={t.documento} />
      <section className="card flex flex-col gap-2 p-4 text-sm">
        <div><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLORE_STATO[r.stato as Stato]}`}>{NOME_STATO[r.stato as Stato]}</span>{r.motivoRifiuto && <span className="ml-2 text-red-800">Respinto: {r.motivoRifiuto}</span>}</div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
          <div><dt className="inline text-ink-muted">Formato: </dt><dd className="inline">{t.formato}</dd></div>
          <div><dt className="inline text-ink-muted">Lo manda: </dt><dd className="inline">{t.owner}</dd></div>
          <div className="sm:col-span-2"><dt className="inline text-ink-muted">Come si chiama il file: </dt><dd className="inline break-all font-mono text-xs">{t.nomeFileStandard || "—"}</dd></div>
          <div><dt className="inline text-ink-muted">Entro il: </dt><dd className="inline">{interna ? `${it(interna)}${gg(interna)}` : "—"}</dd></div>
          <div><dt className="inline text-ink-muted">Il portale chiude il: </dt><dd className="inline">{portale ? `${it(portale)}${gg(portale)}` : "—"}</dd></div>
          <div><dt className="inline text-ink-muted">Chiude di solito: </dt><dd className="inline">{NOME_REGOLA[t.regolaScadenza as Regola] ?? t.regolaScadenza}</dd></div>
          <div><dt className="inline text-ink-muted">Lo controllano? </dt><dd className="inline">{t.workflow ? "Sì, SD Worx" : "No, lo vede solo Amazon"}</dd></div>
        </dl>
        {r.caricatoDa && r.caricatoIl && <p>✓ Caricato da <b>{r.caricatoDa}</b> il {quando(r.caricatoIl)}{r.nomeFileCaricato ? ` · ${r.nomeFileCaricato}` : ""}</p>}
        {r.note && <p>Nota: {r.note}</p>}
        {lul && <p className="rounded-control bg-brand-light px-3 py-2">Il PDF già ripulito te lo dà il titolare ogni mese.</p>}
        <SpuntaRiga id={r.id} nomeStandard={t.nomeFileStandard} puoMettere={puoSpuntare(r.stato)} puoTogliere={puoTogliereSpunta(r, { id: user.id, admin: can(user, "compliance.manage") })} />
        {(t.facSimile ? FAC_SIMILE[t.facSimile] ?? [] : []).length > 0 && <p className="flex flex-wrap gap-3">{FAC_SIMILE[t.facSimile!].map((f) => <a key={f.file} className="underline" href={`/api/compliance/fac-simile/${encodeURIComponent(f.file)}`}>Fac-simile: {f.nome}</a>)}</p>}
        <ul className="list-disc pl-5 text-ink-muted">
          <li>Il PDF originale, non una scansione se si può: al massimo 2 MB.</li>
          <li>Il mese è quello del documento, non quello in cui lo carichi.</li>
          <li>Quando chiude, il portale non riapre: caricalo entro la sera del giorno prima.</li>
          {lul && <li>Il LUL deve essere vidimato e numerato; per Professional Solutions serve anche il riepilogo paghe (Cedolone).</li>}
        </ul>
        {can(user, "compliance.manage") && <ScadenzaForm id={r.id} scadenza={portale} />}
      </section>
      <section className="card p-4">
        <h2 className="mb-2 text-base font-semibold">Chi ha fatto cosa<Guida cosa="Tutto quello che è successo a questo documento, dal più recente." da="Ogni cambio fatto in questo registro." perche="Se nasce un dubbio su un caricamento." /></h2>
        <ul className="flex flex-col gap-1 text-sm">{r.storico.map((s) => <li key={s.id}>{quando(s.data)} · <b>{s.utente}</b>: {s.statoPrecedente ? `${NOME_STATO[s.statoPrecedente as Stato] ?? s.statoPrecedente} → ` : "messo nel registro come "}{NOME_STATO[s.statoNuovo as Stato] ?? s.statoNuovo}{s.origine !== "manuale" ? ` (${s.origine === "import" ? "letto dal portale" : "all'inizio"})` : ""}{s.nota ? ` · ${s.nota}` : ""}</li>)}</ul>
      </section>
    </div>
  );
}
