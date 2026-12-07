import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { TIPI_TRATTENUTA, type TipoTrattenuta } from "@/domain/personale/controlliBuste";
import { datiForfait, datiRottaStd, datiTrattenute } from "@/lib/personale/controlliBuste";
import { ExportControlli } from "./ExportControlli";

export const dynamic = "force-dynamic";
export const metadata = { title: "Controlli dalle buste — FleetDSP" };

const MESI = ["", "gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const mm = (m: string) => `${MESI[Number(m.slice(5, 7))]} ${m.slice(2, 4)}`;
const num = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d }));
const VISTE = [["forfait", "Straordinario a forfait"], ["std", "Costo per rotta STD"], ["trattenute", "Multe, danni e trattenute"]] as const;

export default async function ControlliBustePage({ searchParams }: { searchParams: Promise<{ vista?: string; station?: string; gruppo?: string; anno?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const vista = VISTE.some(([v]) => v === sp.vista) ? sp.vista! : "forfait";
  const station = DS_FATTURATO.includes(sp.station ?? "") ? sp.station! : "";
  const anno = /^20\d\d$/.test(sp.anno ?? "") ? Number(sp.anno) : new Date().getFullYear();
  const url = (p: Record<string, string>) => `/personale-buste/controlli?${new URLSearchParams({ vista, station: station || "tutte", anno: String(anno), ...p })}`;
  const pill = (attivo: boolean) => `inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${attivo ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const Tessera = ({ l, v, rosso }: { l: string; v: string; rosso?: boolean }) => <div className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{l}</div><div className={`mt-1 text-xl font-bold tabular-nums md:text-2xl ${rosso ? "text-danger" : ""}`}>{v}</div></div>;
  const diQui = <T extends { station: string }>(xs: T[]) => (station ? xs.filter((x) => x.station === station) : xs);

  let corpo: React.ReactNode, righeExcel: (string | number | null)[][] = [], colonne: string[] = [];
  if (vista === "forfait") {
    const f = await datiForfait(anno);
    const err = diQui(f.conErrore), pers = diQui(f.persone), tutte = diQui(f.righe);
    const pagati = err.reduce((s, x) => s + x.straordinari + x.supplementari, 0);
    colonne = ["Busta", "Station", "Codice", "Nome", "Forfait €", "Straordinari €", "Ore straordinario", "Supplementari €", "Ore supplementari", "Maggiorazioni €", "Voci"];
    righeExcel = tutte.map((x) => [x.mese, x.station, x.codice, x.nome, x.forfait, x.straordinari, x.oreStraordinari, x.supplementari, x.oreSupplementari, x.maggiorazioni, x.voci.join("; ")]);
    corpo = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tessera l="Persone con il forfait" v={num(pers.length, 0)} /><Tessera l="Buste con forfait" v={num(tutte.length, 0)} />
          <Tessera l="Buste con straordinari pagati" v={num(err.length, 0)} rosso={err.length > 0} /><Tessera l="Straordinari pagati in più" v={`${num(pagati)} €`} rosso={pagati > 0} />
        </div>
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Buste da contestare: forfait e straordinari pagati nello stesso mese</h2>
          <p className="mt-1 text-xs text-ink-muted">Chi ha la voce &quot;Straordinario a forfait&quot; in busta non dovrebbe avere straordinari o supplementari pagati. Le maggiorazioni (festive, notturne) sono mostrate a parte: valuta tu se sono dovute.</p>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th>Busta</th><th className="text-right">Forfait €</th><th className="text-right">Straordinari €</th><th className="text-right">Ore</th><th className="text-right">Supplementari €</th><th className="text-right">Maggiorazioni €</th><th>Voci pagate</th></tr></thead>
            <tbody>
              {err.map((x) => <tr key={`${x.codice}|${x.mese}`}><td className="font-semibold">{x.nome}</td><td>{x.station}</td><td>{mm(x.mese)}</td><td className="text-right font-mono">{num(x.forfait)}</td><td className="text-right font-mono font-semibold text-danger">{num(x.straordinari)}</td><td className="text-right font-mono">{num(x.oreStraordinari + x.oreSupplementari, 1)}</td><td className="text-right font-mono">{x.supplementari ? num(x.supplementari) : ""}</td><td className="text-right font-mono">{x.maggiorazioni ? num(x.maggiorazioni) : ""}</td><td className="text-xs">{x.voci.join(", ")}</td></tr>)}
              {!err.length && <tr><td colSpan={9} className="text-ok">Nessuna busta con forfait e straordinari pagati insieme.</td></tr>}
            </tbody>
          </table></div>
        </section>
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Chi ha il forfait, {anno}</h2>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th className="text-right">Mesi con forfait</th><th className="text-right">Forfait pagato €</th><th className="text-right">Straordinari pagati €</th><th className="text-right">Supplementari €</th><th className="text-right">Maggiorazioni €</th><th className="text-right">Mesi con errore</th></tr></thead>
            <tbody>{pers.map((p) => <tr key={p.codice}><td className="font-semibold">{p.nome}</td><td>{p.station}</td><td className="text-right font-mono">{p.mesiForfait}</td><td className="text-right font-mono">{num(p.forfait)}</td><td className={`text-right font-mono ${p.straordinari ? "font-semibold text-danger" : ""}`}>{num(p.straordinari)}</td><td className="text-right font-mono">{num(p.supplementari)}</td><td className="text-right font-mono">{num(p.maggiorazioni)}</td><td className="text-right font-mono">{p.mesiConErrore || ""}</td></tr>)}</tbody>
          </table></div>
          <p className="mt-2 text-xs text-ink-muted">Il forfait si riconosce dalla voce in busta: chi dovrebbe averlo (file HR) ma non ha la voce non compare qui. In archivio ci sono solo le buste Amazon: per GLS servono le loro buste.</p>
        </section>
      </>
    );
  } else if (vista === "std") {
    const s = await datiRottaStd(anno);
    const righe = diQui(s.righe), sm = diQui(s.stationMese);
    const tot = sm.reduce((a, x) => ({ c: a.c + x.costo, l: a.l + x.competenze, g: a.g + x.giorni }), { c: 0, l: 0, g: 0 });
    const perSt = (station ? [station] : DS_FATTURATO).map((d) => { const xs = s.stationMese.filter((x) => x.station === d); const c = xs.reduce((a, x) => a + x.costo, 0), l = xs.reduce((a, x) => a + x.competenze, 0), g = xs.reduce((a, x) => a + x.giorni, 0); return { d, c, l, g, n: s.righe.filter((x) => x.station === d).length }; });
    colonne = ["Codice", "Nome", "Station", "Mesi", "Lordo buste €", "Costo agenzia attribuito €", "Giorni lavorati", "Costo per rotta €"];
    righeExcel = righe.map((x) => [x.codice, x.nome, x.station, x.mesi, x.competenze, x.costo, x.giorni, x.costoRotta]);
    corpo = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tessera l="Somministrati" v={num(righe.length, 0)} /><Tessera l="Costo dell'agenzia" v={`${num(tot.c, 0)} €`} /><Tessera l="Giorni lavorati" v={num(tot.g, 0)} /><Tessera l="Costo medio per rotta" v={tot.g ? `${num(tot.c / tot.g)} €` : "—"} />
        </div>
        <p role="note" className="rounded-lg border border-brand/30 bg-brand/5 p-3 text-sm">Mesi contati: {s.mesi.map(mm).join(", ") || "nessuno"}. Il costo è quello della contabilità (fatture dell&apos;agenzia per station e mese), diviso tra le persone in proporzione alla loro busta. Le rotte sono i giorni lavorati del calendario della busta.{s.senzaCalendario.length ? ` Esclusi perché le buste non hanno il calendario: ${s.senzaCalendario.map(mm).join(", ")}.` : ""} I mesi senza consuntivo contabile non si contano.</p>
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Per station</h2>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Station</th><th className="text-right">Persone</th><th className="text-right">Costo agenzia €</th><th className="text-right">Lordo delle buste €</th><th className="text-right">Costo ÷ lordo</th><th className="text-right">Giorni lavorati</th><th className="text-right">Costo per rotta €</th></tr></thead>
            <tbody>{perSt.map((x) => <tr key={x.d}><td>{x.d}</td><td className="text-right font-mono">{x.n}</td><td className="text-right font-mono">{num(x.c, 0)}</td><td className="text-right font-mono">{num(x.l, 0)}</td><td className="text-right font-mono">{x.l ? num(x.c / x.l) : "—"}</td><td className="text-right font-mono">{num(x.g, 0)}</td><td className="text-right font-mono font-semibold">{x.g ? num(x.c / x.g) : "—"}</td></tr>)}</tbody>
          </table></div>
        </section>
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Per persona, dal più caro per rotta</h2>
          <div className="mt-2 max-h-[40rem] overflow-auto"><table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th className="text-right">Mesi</th><th className="text-right">Lordo buste €</th><th className="text-right">Costo attribuito €</th><th className="text-right">Giorni lavorati</th><th className="text-right">Costo per rotta €</th></tr></thead>
            <tbody>{righe.map((x) => <tr key={x.codice}><td className="font-semibold">{x.nome}</td><td>{x.station}</td><td className="text-right font-mono">{x.mesi}</td><td className="text-right font-mono">{num(x.competenze, 0)}</td><td className="text-right font-mono">{num(x.costo, 0)}</td><td className="text-right font-mono">{x.giorni}</td><td className="text-right font-mono font-semibold">{num(x.costoRotta)}</td></tr>)}</tbody>
          </table></div>
        </section>
      </>
    );
  } else {
    const gruppo = sp.gruppo === "STD" ? "STD" : sp.gruppo === "SIC" ? "SIC" : "";
    const t = diQui(await datiTrattenute(anno)).filter((x) => !gruppo || x.gruppo === gruppo);
    const tipi = Object.keys(TIPI_TRATTENUTA) as TipoTrattenuta[];
    colonne = ["Gruppo", "Station", "Codice", "Nome", ...tipi.map((k) => `${TIPI_TRATTENUTA[k]} €`), "Totale €", "Voci"];
    righeExcel = t.map((x) => [x.gruppo, x.station, x.codice, x.nome, ...tipi.map((k) => x[k]), x.totale, x.voci.join("; ")]);
    corpo = (
      <>
        <div className="flex flex-wrap gap-1.5 print:hidden" role="group" aria-label="Gruppo">{[["", "SIC e STD"], ["SIC", "SIC"], ["STD", "STD"]].map(([g, l]) => <Link key={g} href={url({ gruppo: g || "tutti" })} className={pill(gruppo === g)}>{l}</Link>)}</div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Tessera l="Persone" v={num(t.length, 0)} />{tipi.map((k) => <Tessera key={k} l={TIPI_TRATTENUTA[k]} v={`${num(t.reduce((a, x) => a + x[k], 0), 0)} €`} />)}
        </div>
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Trattenute in busta per persona, {anno}</h2>
          <p className="mt-1 text-xs text-ink-muted">Dalle voci di tutti i cedolini dell&apos;anno. Non ci sono le assenze non pagate né imposte e contributi. Cessioni e pignoramenti sono soldi girati a terzi, non un recupero per l&apos;azienda.</p>
          <div className="mt-2 max-h-[40rem] overflow-auto"><table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Gruppo</th><th>Station</th>{tipi.map((k) => <th key={k} className="text-right">{TIPI_TRATTENUTA[k]} €</th>)}<th className="text-right">Totale €</th><th>Voci</th></tr></thead>
            <tbody>{t.map((x) => <tr key={`${x.gruppo}|${x.codice}`}><td className="font-semibold">{x.nome}</td><td>{x.gruppo}</td><td>{x.station}</td>{tipi.map((k) => <td key={k} className="text-right font-mono">{x[k] ? num(x[k]) : ""}</td>)}<td className="text-right font-mono font-semibold">{num(x.totale)}</td><td className="text-xs">{x.voci.join(", ")}</td></tr>)}</tbody>
          </table></div>
        </section>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Personale · Buste paga" title="Controlli dalle buste" subtitle="Tre controlli fatti sui cedolini in archivio, senza altri file: straordinario a forfait, costo per rotta dei somministrati, multe danni e trattenute per persona. Li vedi solo tu." />
      <div className="flex flex-wrap items-end gap-2 text-sm print:hidden">
        <Link href="/personale-buste" className="btn-secondary">← Buste paga</Link>
        {VISTE.map(([v, l]) => <Link key={v} href={url({ vista: v })} className={pill(vista === v)}>{l}</Link>)}
        <ExportControlli nome={`${vista}_${anno}${station ? `_${station}` : ""}`} colonne={colonne} righe={righeExcel} />
      </div>
      <div className="flex flex-wrap gap-1.5 print:hidden" role="group" aria-label="Station">
        <Link href={url({ station: "tutte" })} className={pill(!station)}>Tutte</Link>
        {DS_FATTURATO.map((d) => <Link key={d} href={url({ station: d })} className={pill(station === d)}>{d}</Link>)}
      </div>
      {corpo}
    </div>
  );
}
