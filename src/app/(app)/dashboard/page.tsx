import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { BadgeDato } from "@/components/BadgeDato";
import { PageHeader } from "@/components/ui";
import { fmtEurInt, fmtNum } from "@/lib/format";
import { Quota, fmtQuota, quota } from "@/components/Quota";
import { StationFilter } from "./StationFilter";
import { SPIEGAZIONI } from "@/content/spiegazioni";
import { Guida } from "@/components/Guida";
import { ExportExcelButton } from "./ExportExcelButton";
import { CostiNoleggio } from "./CostiNoleggio";
import { Esplodi } from "@/components/Esplodi";
import { totaliPerAppalto } from "@/domain/flotta/costiMese";
import { sezioneCosti } from "@/lib/flotta/costiMese";
import { STATI_FUORI_FLOTTA } from "@/domain/flotta/stati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Situazione per station — FleetDSP" };

// colori fissi dei due appalti, usati in barre e legenda
const COLOR_AMAZON = "#1f5fa8";
const COLOR_ALTRI = "#c2650a";

type StationRow = { stationId: string; code: string; name: string; veicoli: number; canone: number; amazon: boolean };

function Kpi({ label, value, note, href, k }: { label: string; value: string; note: string; href: string; k: string }) {
  return (
    <Link href={href} className="card block p-4 transition-colors hover:border-brand md:p-[22px]">
      <div className="text-[13px] font-medium text-ink-muted md:text-sm">{label}<Guida cosa={SPIEGAZIONI[k].cosa} da="L'elenco dei furgoni: stato, station e canone al mese di ognuno" come={SPIEGAZIONI[k].come} perche={SPIEGAZIONI[k].leggi} /></div>
      <div className="mt-1.5 text-[24px] font-bold leading-tight tracking-[-0.02em] tabular-nums md:mt-2 md:text-[38px]">{value}</div>
      <div className="mt-1 text-[13px] text-ink-muted">{note}</div>
    </Link>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span aria-hidden className="h-3 w-3 rounded-[3px]" style={{ background: color }} />
      {label}
    </div>
  );
}

/**
 * Dashboard: solo numero di furgoni e canone mensile, per stazione.
 * Amazon e gli altri appalti (es. GLS) sono sempre distinti, mai sommati
 * come se fossero un unico cliente.
 */
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ station?: string; mese?: string }>;
}) {
  const user = await requireUser();
  assertCan(user, "dashboard.station");
  const params = await searchParams;

  const isAdmin = user.role === "ADMIN";
  // resp. mezzi: vista bloccata sulla propria stazione; admin: cluster o singola stazione
  const stationFilter = isAdmin ? params.station ?? null : user.stationId;

  const [stations, vehicles, stazioniNonAmazon] = await Promise.all([
    db.station.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    // un sostitutivo copre temporaneamente un veicolo guasto già conteggiato:
    // non è capacità aggiuntiva, quindi resta fuori dal conteggio della flotta
    db.vehicle.findMany({
      where: { stato: { notIn: [...STATI_FUORI_FLOTTA] }, ...(stationFilter ? { stationId: stationFilter } : {}) },
      select: { stationId: true, canoneMese: true },
    }),
    getConfigStringArray("appalto.nonAmazon.stationCodes"),
  ]);

  const stationList = stationFilter ? stations.filter((s) => s.id === stationFilter) : stations;
  const byStation = new Map<string, StationRow>(
    stationList.map((s) => [
      s.id,
      { stationId: s.id, code: s.code, name: s.name, veicoli: 0, canone: 0, amazon: !stazioniNonAmazon.includes(s.code) },
    ]),
  );
  for (const v of vehicles) {
    const row = byStation.get(v.stationId);
    if (row) { row.veicoli += 1; row.canone += Number(v.canoneMese ?? 0); }
  }
  // Amazon prima, poi gli altri appalti
  const rows = [...byStation.values()].sort((a, b) => Number(b.amazon) - Number(a.amazon) || a.code.localeCompare(b.code));
  const amazonRows = rows.filter((r) => r.amazon);
  const altriRows = rows.filter((r) => !r.amazon);
  const sum = (rs: StationRow[], k: "veicoli" | "canone") => rs.reduce((s, r) => s + r[k], 0);
  const totVeicoli = sum(rows, "veicoli");
  const totCanone = sum(rows, "canone");
  const maxCanone = Math.max(1, ...rows.map((r) => r.canone));
  const altriLabel = altriRows.length === 1 ? altriRows[0].code : "altri appalti";
  const stazioni = (n: number) => `${n} station`;

  const scope = stationList.length === 1 && stationFilter ? stationList[0] : null;

  // Costo per noleggiatore (tabella della mail "Stima costi"): solo vista di tutte le stazioni, per l'admin. Chiusa, con i due
  // totali nel riassunto (mai sommati); chi sta cambiando mese (?mese=) la ritrova aperta. L'ancora #costo-flotta è dentro e la apre
  let costi: React.ReactNode = null;
  if (isAdmin && !stationFilter) {
    const c = await sezioneCosti(params.mese), totali = c.fonte === "NESSUNO" ? [] : totaliPerAppalto(c.blocchi);
    const senza = c.blocchi.reduce((t, b) => t + b.dati.totale.senzaCanone, 0);
    costi = (
      <div className="mt-6">
        <Esplodi titolo="Quanto costano i furgoni, noleggiatore per noleggiatore" aperto={!!params.mese}
          riassunto={totali.length ? `${c.nome}: ${totali.map((t) => `${t.nome} ${t.euro}`).join(" · ")}${senza ? ` · ${senza === 1 ? "un mezzo senza canone, che vale" : `${senza} mezzi senza canone, che valgono`} zero` : ""}` : `${c.nome}: nessun dato salvato`}>
          <CostiNoleggio {...c} base="/dashboard" dentro />
        </Esplodi>
      </div>
    );
  }
  const kpiCount = scope ? 3 : altriRows.length > 0 ? 4 : 3;
  const fleetHref = (stationId?: string | null) => (stationId ? `/vehicles?station=${stationId}` : "/vehicles");

  return (
    <div>
      <PageHeader
        pagina={scope ? undefined : "/dashboard"}
        eyebrow={scope ? `Oggi · ${scope.code} · ${scope.name}` : undefined}
        title={scope ? "Furgoni e canone della station" : "Situazione per station"}
        subtitle="Quanti furgoni ci sono oggi, e quanto costano di noleggio al mese secondo i contratti."
        action={
          isAdmin ? (
            <div className="flex flex-wrap items-end gap-2.5">
              <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">
                Station
                <StationFilter stations={stations} value={stationFilter ?? ""} />
              </label>
              <ExportExcelButton stationId={stationFilter} />
            </div>
          ) : undefined
        }
      />

      {/* KPI */}
      <div className={`mb-3 grid grid-cols-2 gap-3 md:gap-4 ${kpiCount === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <Kpi k="flotta.veicoli" label="Furgoni in flotta" value={fmtNum(totVeicoli)} note="senza sostitutivi e restituiti" href={fleetHref(stationFilter)} />
        <Kpi k="flotta.canone" label="Canone al mese" value={fmtEurInt(totCanone)} note="dai contratti dei furgoni di oggi" href={fleetHref(stationFilter)} />
        {scope ? (
          <Kpi k="flotta.canoneMedio"
            label="Canone medio per furgone"
            value={totVeicoli ? fmtEurInt(totCanone / totVeicoli) : "—"}
            note="al mese"
            href={fleetHref(stationFilter)}
          />
        ) : (
          <>
            <Kpi k="flotta.appalto"
              label="Furgoni per Amazon"
              value={fmtNum(sum(amazonRows, "veicoli"))}
              note={`${stazioni(amazonRows.length)} · ${fmtEurInt(sum(amazonRows, "canone"))} al mese${altriRows.length ? ` · ${fmtQuota(quota(sum(amazonRows, "canone"), totCanone), "del canone totale")}` : ""}`}
              href="/vehicles"
            />
            {altriRows.length > 0 && (
              <Kpi k="flotta.appalto"
                label={`Furgoni per ${altriLabel}`}
                value={fmtNum(sum(altriRows, "veicoli"))}
                note={`${stazioni(altriRows.length)} · ${fmtEurInt(sum(altriRows, "canone"))} al mese · ${fmtQuota(quota(sum(altriRows, "canone"), totCanone), "del canone totale")}`}
                href={altriRows.length === 1 ? fleetHref(altriRows[0].stationId) : "/vehicles"}
              />
            )}
          </>
        )}
      </div>

      <p className="mb-4 text-sm text-ink-muted"><BadgeDato info={{ stato: "definitivo", periodo: `oggi, ${new Date().toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}`, fonte: "elenco dei furgoni, aggiornato dalla Lista Targhe", nota: "I canoni interi dei contratti di oggi, non la spesa di un mese." }} />{isAdmin && " La spesa vera di ogni mese è in «Quanto ci resta»."}</p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 lg:items-start">
        {/* grafico: canone al mese per station */}
        <section className="card p-5 md:p-[26px] lg:col-span-3">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-[19px] font-semibold">Canone al mese, station per station<Guida cosa="Una barra per station: il canone di noleggio che si paga ogni mese per i suoi furgoni." da="L'elenco dei furgoni del sito, aggiornato dalla Lista Targhe." come="Somma del canone mensile intero dei furgoni che la station ha adesso (anche quelli a uso ufficio); sostitutivi e restituiti esclusi. Chi non ha il canone scritto vale zero. Non è il costo di un mese: «Quanto ci resta» e il Cruscotto contano i canoni a giorni e seguono gli spostamenti tra station. In piccolo sotto l'importo: % del canone di tutte le station dello stesso appalto (Amazon con Amazon, gli altri con gli altri)." perche="Per vedere dove pesa di più il costo fisso dei furgoni." /></h2>
          {/* percentuale: sul canone delle stazioni dello stesso appalto (Amazon e gli altri non si mescolano) */}
            {altriRows.length > 0 && amazonRows.length > 0 && (
              <div className="flex gap-4 text-[13px] text-[#3c4a5c]">
                <Legend color={COLOR_AMAZON} label="Amazon" />
                <Legend color={COLOR_ALTRI} label={altriLabel === "altri appalti" ? "Altri appalti" : altriLabel} />
              </div>
            )}
          </div>
          <div className="mt-5 flex flex-col gap-3">
            {rows.map((r) => (
              <Link
                key={r.stationId}
                href={fleetHref(r.stationId)}
                className="group grid min-h-[44px] grid-cols-[56px_1fr_112px] items-center gap-3 md:grid-cols-[64px_1fr_128px] md:gap-3.5"
                title={`${r.code} — ${r.name}: ${r.veicoli} furgoni, ${fmtEurInt(r.canone)} al mese`}
              >
                <span className="font-mono text-sm font-semibold group-hover:text-brand">{r.code}</span>
                <span className="h-[22px] rounded bg-surface-sunken">
                  <span
                    className="block h-[22px] rounded transition-opacity group-hover:opacity-85"
                    style={{ width: `${(r.canone / maxCanone) * 100}%`, background: r.amazon ? COLOR_AMAZON : COLOR_ALTRI }}
                  />
                </span>
                <span className="text-right text-sm font-semibold tabular-nums">{fmtEurInt(r.canone)}{!scope && (r.amazon ? amazonRows : altriRows).length > 1 && <Quota valore={r.canone} base={sum(r.amazon ? amazonRows : altriRows, "canone")} su={r.amazon ? "di Amazon" : "dell'appalto"} className="block" />}</span>
              </Link>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-muted">Tocca una barra per vedere le targhe.</p>
        </section>

        {/* tabella: furgoni per station */}
        <section className="card p-5 md:p-[26px] lg:col-span-2">
          <h2 className="text-[19px] font-semibold">Furgoni per station<Guida cosa="Quanti furgoni ha ogni station, e il totale." da="L'elenco dei furgoni del sito, aggiornato dalla Lista Targhe." come="Conta i furgoni di ogni station; sostitutivi e restituiti esclusi, perché il sostitutivo copre un furgone fermo già contato. Il Cruscotto conta quelli che possono uscire, senza quelli a uso ufficio. Tocca il numero (o il codice) per l'elenco delle targhe della station, il totale per tutte." perche="Per sapere quanti furgoni ha ogni station." /></h2>
          <table className="mt-3 w-full border-collapse text-[15px]">
            <thead>
              <tr className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                <th className="border-b border-line py-1.5 md:py-2.5 text-left">Station</th>
                <th className="border-b border-line py-1.5 md:py-2.5 text-right">Furgoni</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.stationId}>
                  <td className={`border-b border-[#eef1f4] py-1.5 md:py-2.5 ${!r.amazon && i > 0 && rows[i - 1].amazon ? "border-t border-t-line" : ""}`}>
                    <Link href={fleetHref(r.stationId)} className="font-mono font-semibold text-brand hover:underline">{r.code}</Link>{" "}
                    <span className="text-ink-muted">{r.name}</span>
                  </td>
                  <td className="border-b border-[#eef1f4] py-1.5 md:py-2.5 text-right font-semibold tabular-nums"><Link href={fleetHref(r.stationId)} className="hover:text-brand hover:underline" aria-label={`${r.code}: ${fmtNum(r.veicoli)} furgoni. Apri l'elenco delle targhe`}>{fmtNum(r.veicoli)}</Link></td>
                </tr>
              ))}
              <tr>
                <td className="py-2 md:py-3 font-bold">Totale</td>
                <td className="py-2 md:py-3 text-right font-bold tabular-nums"><Link href={fleetHref(stationFilter)} className="hover:text-brand hover:underline" aria-label={`Totale: ${fmtNum(totVeicoli)} furgoni. Apri l'elenco delle targhe`}>{fmtNum(totVeicoli)}</Link></td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
      {costi}
    </div>
  );
}
