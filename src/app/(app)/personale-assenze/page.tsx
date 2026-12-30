import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { BadgeDato } from "@/components/BadgeDato";
import { MESI_NOMI, etichettaMese } from "@/lib/mesi";
import type { RigaMese, RigaPersona } from "@/domain/personale/analisi";
import { AssenzeClient } from "./AssenzeClient";
import { SCHEDE, type Scheda } from "./schede";
import { compatta } from "./compatta";

export const dynamic = "force-dynamic";
const scelta = (on: boolean) => `inline-flex min-h-10 items-center rounded-full border px-4 font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;

export default async function PersonaleAssenzePage({ searchParams }: { searchParams: Promise<{ cliente?: string; scheda?: string }> }) {
  const user = await requireUser(), titolare = !!user.superAdmin;
  if (!titolare && !can(user, "gls.assenze")) redirect("/");
  // chi segue GLS vede solo GLS, e i nomi non partono nemmeno dal server
  const q = await searchParams, gls = !titolare || q.cliente === "gls", dove = gls ? "GLS" : { not: "GLS" };
  const scheda: Scheda = SCHEDE.find(([id]) => id === q.scheda)?.[0] ?? "assenteismo";
  // un anno alla volta, quello dell'ultimo mese caricato (prima era fisso da gennaio 2026)
  const ultimo = await db.personaleMese.findFirst({ where: { station: dove }, orderBy: { mese: "desc" }, select: { mese: true } }).catch(() => null);
  const da = `${(ultimo?.mese ?? new Date().toISOString()).slice(0, 4)}-01`;
  // le due letture insieme, e delle persone solo i campi che la pagina usa
  const [righe, pp] = await Promise.all([
    db.personaleMese.findMany({ where: { mese: { gte: da }, station: dove }, orderBy: [{ mese: "asc" }, { station: "asc" }] }),
    db.personaleAssenzaPersona.findMany({ where: { mese: { gte: da }, station: dove }, select: { mese: true, station: true, gruppo: true, codice: true, nome: true, ggLavorati: true, ggMalattia: true, ggInfortunio: true, ggAltre: true, ggNonRetribuite: true, ggIngiustificate: true, ggMalattiaFiglio: true } }),
  ]);
  const dati: RigaMese[] = righe.map((r) => ({ mese: r.mese, station: r.station, gruppo: r.gruppo as "SIC" | "STD", teste: r.teste, calendario: r.calendario, rotte: r.rotte, rotteTd: r.rotteTd, ggLavorati: r.ggLavorati, ggAltre: r.ggAltre, ggMalattia: r.ggMalattia, ggInfortunio: r.ggInfortunio, persMalattia: r.persMalattia, persInfortunio: r.persInfortunio, persAssenti: r.persAssenti }));
  const persone: RigaPersona[] = pp.map((r) => ({ mese: r.mese, station: r.station, gruppo: r.gruppo as "SIC" | "STD", codice: r.codice, nome: r.nome, ggLavorati: r.ggLavorati, ggMalattia: r.ggMalattia, ggInfortunio: r.ggInfortunio, ggAltre: r.ggAltre, ggNonRetribuite: r.ggNonRetribuite, ggIngiustificate: r.ggIngiustificate, ggMalattiaFiglio: r.ggMalattiaFiglio }));
  const numeri = new Map<string, string>(), numero = (codice: string) => numeri.get(codice) ?? (numeri.set(codice, String(numeri.size + 1)), String(numeri.size));
  const inPagina = titolare ? persone : persone.map((p) => ({ ...p, codice: numero(`${p.gruppo}|${p.codice}`), nome: "" }));
  const coperti = ultimo && <p className="text-sm text-ink-muted"><BadgeDato info={{ stato: "definitivo", periodo: `${MESI_NOMI[0].toLowerCase()}–${etichettaMese(ultimo.mese).toLowerCase()}`, fonte: "calendari delle buste paga (mese di lavoro)", nota: "Il mese di lavoro dopo arriva con le buste del mese seguente." }} /> I mesi di lavoro nelle buste caricate.</p>;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina={titolare ? "/personale-assenze" : undefined} eyebrow={titolare ? undefined : "GLS"} title={gls ? "Malattie e infortuni · GLS" : "Malattie e infortuni · Amazon"} subtitle={gls ? "Quanto mancano gli autisti GLS, e perché. Senza gli addetti al magazzino." : "Malattie e infortuni, station per station: dove si perde più tempo."} />
      {titolare && <><Link href="/personale-assenze/certificati" className="card flex min-h-[56px] items-center justify-between gap-3 border-brand px-4 py-3 text-brand hover:bg-brand-light print:hidden">
        <span className="text-[17px] font-semibold">Chi è a casa oggi</span><span aria-hidden className="text-xl">→</span>
      </Link>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link className={scelta(!gls)} aria-current={!gls ? "true" : undefined} href="/personale-assenze">Amazon</Link>
        <Link className={scelta(gls)} aria-current={gls ? "true" : undefined} href="/personale-assenze?cliente=gls">GLS</Link>
      </div></>}
      {dati.length === 0 ? <p className="card p-4 text-sm text-slate-600">Ancora nessun mese: i dati arrivano con le buste paga.</p> : <AssenzeClient key={gls ? "gls" : "amazon"} righe={dati} persone={compatta(inPagina)} gls={gls} senzaNomi={!titolare} scheda={scheda} coperti={coperti} />}
    </div>
  );
}
