import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Quota } from "@/components/Quota";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { ricavoMese, ricaviPerDsMese, type RicaviMese } from "@/lib/fatture/ricaviMese";
import { Esplodi } from "@/components/Esplodi";
import { CLIENTE, SENZA_FORNITORE, dettaglioFornitore, elencoFornitori, ricaviGlsMese } from "@/lib/consuntivo/fornitori";

const eur = (v: number) => (Math.round(v) || 0).toLocaleString("it-IT");
const NOMI_MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const etMese = (m: string) => `${NOMI_MESI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const nome = (f: string) => f || SENZA_FORNITORE;

/** Fatturato dello stesso cliente e mese: Amazon dalle fatture (DS o tutte), GLS dal consuntivo; null = non si mostra la percentuale. */
function ricavo(cdc: string, mese: string, ds: string | null, rm: RicaviMese | null, gls: Record<string, number>): number | null {
  if (cdc === "5565") return ds && ds !== "GLS" ? null : gls[mese] || null;
  if (!rm) return null;
  if (ds === "") return null; // costo non ripartito: nessuna DS da usare come base
  return ricavoMese(rm, mese, ds ? dsAmazon(ds) : null);
}

/**
 * Costi per fornitore dal consuntivo contabile, in Costo del personale Amazon → Consuntivo (titolare 15/12/2026: «aggiungi l'elenco per
 * fornitore», nato dalla domanda su dove stesse Sebach, i bagni chimici). Si cerca un nome, si apre il dettaglio.
 */
export async function Fornitori({ cerca, fornitore, cdc, mese, aperta = false, puoCaricare = false }: { cerca: string; fornitore: string | null; cdc: string; mese: string | null; /** resta aperta anche senza ricerca né dettaglio (chi chiude il dettaglio resta nell'elenco) */ aperta?: boolean; /** può caricare il file della contabilità da cui nasce l'elenco */ puoCaricare?: boolean }) {
  const { righe, anni, mesiPerAnno } = await elencoFornitori(cerca);
  const [rm, gls] = await Promise.all([anni.length ? ricaviPerDsMese(anni).catch(() => null) : null, ricaviGlsMese().catch(() => ({}) as Record<string, number>)]);
  const mesiAnno = (a: number) => Array.from({ length: mesiPerAnno[a] ?? 0 }, (_, i) => `${a}-${String(i + 1).padStart(2, "0")}`);
  /** fatturato dello stesso cliente nei mesi dell'anno coperti dal consuntivo; se un mese non è fatturato fino alla fine, niente percentuale */
  const ricavoAnno = (c: string, a: number) => {
    let t = 0;
    for (const m of mesiAnno(a)) { const r = ricavo(c, m, null, rm, gls); if (r == null) return null; t += r; }
    return t || null;
  };
  const link = (extra: Record<string, string>) => `?${new URLSearchParams({ ...(mese ? { mese } : {}), ...(cerca ? { cerca } : {}), ...extra })}#fornitori`;
  const det = fornitore != null ? await dettaglioFornitore(fornitore, cdc) : null;
  const nFornitori = new Set(righe.map((r) => r.fornitore)).size;
  const copre = anni.map((a) => `${a} fino a ${NOMI_MESI[(mesiPerAnno[a] ?? 1) - 1]}`).join(", ") || "nessun mese";

  return (
    <Esplodi id="fornitori" aperto={aperta || !!cerca || fornitore != null} titolo="Costi per fornitore (consuntivo contabile)"
      riassunto={righe.length ? <>{cerca ? <>«{cerca}»: </> : null}{nFornitori === 1 ? "1 fornitore" : `${nFornitori.toLocaleString("it-IT")} fornitori`} · consuntivo {copre}</> : cerca ? `Nessun fornitore con «${cerca}» nel nome.` : "Nessun fornitore nel consuntivo."}>
      <h3 className="mb-1 font-semibold">Fornitori, anno per anno<Guida
        cosa="Tutti i fornitori del consuntivo contabile, con quanto sono costati in ogni anno, per Amazon e per GLS. Aprendo un fornitore si vede mese per mese e station per station."
        da={"Il consuntivo contabile (file \"Outsourcing SOLITO\" / \"FO PER VALERIO\") che carichi in Amazon → Fatturato, fatture e rimborsi → Rimborsi → «Carica consuntivo contabile»."}
        come={"Costo = accantonato + effettivo delle righe del fornitore, come nel Cruscotto e nel Conto economico. Sotto ogni importo, in piccolo, il peso sul fatturato dello stesso cliente e degli stessi mesi: Amazon = imponibile delle fatture (come i ricavi del Conto economico; DLZ3 con DLZ2, DVN5 e DVN6 con DVN1), GLS = ricavi del consuntivo. Se un mese non è ancora fatturato fino alla fine, la percentuale non c'è. Le righe senza fornitore sono il costo del lavoro dei dipendenti."}
        perche="Per sapere dove sta un fornitore (per esempio i bagni chimici), quanto costa e su quali station, senza aprire il file della contabilità." /></h3>
      <p className="mb-3 text-sm text-ink-muted">Il consuntivo copre {copre}. In piccolo sotto ogni importo: % del fatturato dello stesso cliente negli stessi mesi.{puoCaricare && <> Manca un mese? <Link className="underline" href="/fatture-amazon/rimborsi/consuntivo">Carica il consuntivo contabile (file FO)</Link>.</>}</p>
      <form action="#fornitori" className="mb-3 flex flex-wrap items-center gap-2">
        {mese && <input type="hidden" name="mese" value={mese} />}
        <input className="input w-64" type="search" name="cerca" defaultValue={cerca} placeholder="Cerca un fornitore, es. Sebach" aria-label="Cerca un fornitore" />
        <button className="btn-primary">Cerca</button>
        {cerca && <Link className="text-sm underline" href={`?${new URLSearchParams(mese ? { mese } : {})}#fornitori`}>Tutti i fornitori</Link>}
      </form>

      {det && (
        <div className="mb-4 rounded-control border border-line p-3">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold">{nome(fornitore!)} · {CLIENTE[cdc] ?? `CDC ${cdc}`}</h3>
            <Link className="text-sm underline" href={link({ fornitori: "1" })}>Chiudi il dettaglio</Link>
          </div>
          <Dettaglio righe={det} cdc={cdc} rm={rm} gls={gls} />
        </div>
      )}

      {righe.length === 0 ? <p className="text-sm text-ink-muted">Nessun fornitore {cerca ? `con «${cerca}» nel nome` : "nel consuntivo"}.</p> : (
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="La ragione sociale come scritta nel consuntivo. Cliccala per il dettaglio mese per mese e per station." da="Consuntivo contabile, colonna fornitore.">Fornitore</ThSpiegato>
            <ThSpiegato cosa="Per chi è il costo: Amazon (CDC 5569) o GLS (CDC 5565)." da="Consuntivo contabile, centro di costo.">Cliente</ThSpiegato>
            <ThSpiegato cosa="Le tipologie di costo con cui il fornitore compare." da="Consuntivo contabile, colonna Tipologia Costo.">Tipologia</ThSpiegato>
            {anni.map((a) => <ThSpiegato key={a} className="text-right" cosa={`Il costo del fornitore nel ${a}, mesi caricati (fino a ${NOMI_MESI[(mesiPerAnno[a] ?? 1) - 1]}).`} come="Accantonato + effettivo. In piccolo: % del fatturato dello stesso cliente negli stessi mesi." da="Consuntivo contabile; fatturato dalle fatture Amazon o dai ricavi GLS del consuntivo.">{a}</ThSpiegato>)}
          </tr></thead>
          <tbody>{righe.map((r) => {
            const sel = fornitore === r.fornitore && cdc === r.cdc;
            return (
              <tr key={`${r.fornitore}|${r.cdc}`} className={sel ? "bg-warn-soft" : ""}>
                <td><Link className="underline" href={link({ f: r.fornitore, cdc: r.cdc })}>{nome(r.fornitore)}</Link></td>
                <td>{CLIENTE[r.cdc] ?? r.cdc}</td>
                <td className="text-xs text-ink-muted">{r.tipologie.join(", ")}</td>
                {anni.map((a) => <td key={a} className="text-right font-mono">{r.perAnno[a] ? <Link className="hover:underline" href={link({ f: r.fornitore, cdc: r.cdc })}>{eur(r.perAnno[a])}</Link> : "—"}{r.perAnno[a] ? <Quota valore={r.perAnno[a]} base={ricavoAnno(r.cdc, a)} su="" className="block" /> : null}</td>)}
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </Esplodi>
  );
}

function Dettaglio({ righe, cdc, rm, gls }: { righe: { mese: string; ds: string; tipologia: string; importo: number }[]; cdc: string; rm: RicaviMese | null; gls: Record<string, number> }) {
  const mesi = [...new Set(righe.map((r) => r.mese))].sort().reverse();
  const dss = [...new Set(righe.map((r) => r.ds))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  const cella = (m: string, d: string) => righe.filter((r) => r.mese === m && r.ds === d).reduce((s, r) => s + r.importo, 0);
  const tot = (m: string) => righe.filter((r) => r.mese === m).reduce((s, r) => s + r.importo, 0);
  const tipologie = [...new Set(righe.map((r) => r.tipologia))];
  const totDs = (d: string) => righe.filter((r) => r.ds === d).reduce((s, r) => s + r.importo, 0);
  const totale = righe.reduce((s, r) => s + r.importo, 0);
  return (
    <>
      <p className="mb-2 text-xs text-ink-muted">Tipologia: {tipologie.join(", ")}. In piccolo sotto ogni importo: % del fatturato della stessa station nello stesso mese; nella colonna Totale, del fatturato di tutto il cliente.</p>
      <div className="overflow-x-auto"><table className="table-base text-sm">
        <thead><tr>
          <ThSpiegato cosa="Il mese del consuntivo." da="Consuntivo contabile.">Mese</ThSpiegato>
          {dss.map((d) => <ThSpiegato key={d || "nr"} className="text-right" cosa={d ? `Il costo del fornitore sulla station ${d}.` : "Costo del fornitore non attribuito a una station nel consuntivo."} come="Accantonato + effettivo; in piccolo la % del fatturato della station nel mese.">{d || "Non ripartito"}</ThSpiegato>)}
          <ThSpiegato className="text-right" cosa="Il costo del fornitore nel mese, tutte le station." come="Somma della riga; in piccolo la % del fatturato di tutto il cliente nel mese.">Totale</ThSpiegato>
        </tr></thead>
        <tbody>{mesi.map((m) => (
          <tr key={m}>
            <td>{etMese(m)}</td>
            {dss.map((d) => { const v = cella(m, d); return <td key={d || "nr"} className="text-right font-mono">{v ? eur(v) : "—"}{v ? <Quota valore={v} base={ricavo(cdc, m, d, rm, gls)} su="" className="block" /> : null}</td>; })}
            <td className="text-right font-mono font-semibold">{eur(tot(m))}<Quota valore={tot(m)} base={ricavo(cdc, m, null, rm, gls)} su="" className="block" /></td>
          </tr>
        ))}
        <tr className="font-semibold"><td>Totale</td>{dss.map((d) => <td key={d || "nr"} className="text-right font-mono">{eur(totDs(d))}<Quota valore={totDs(d)} base={totale} su="del fornitore" className="block" /></td>)}<td className="text-right font-mono">{eur(totale)}</td></tr>
        </tbody>
      </table></div>
    </>
  );
}
