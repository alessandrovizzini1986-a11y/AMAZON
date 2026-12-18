"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { StatusBadge, EmptyState, SourceNote } from "@/components/ui";
import { fmtEur } from "@/lib/format";
import { Quota } from "@/components/Quota";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { pl } from "./sintesi";

export type VehicleRow = {
  id: string;
  targa: string;
  vin?: string | null;
  modello: string;
  allestimento: string | null;
  alimentazioneLabel: string;
  hvoNote: boolean;
  stationCode: string;
  stationName: string;
  stato: string;
  kmAttuali: number;
  canoneMese: number | null;
  leasingCompany: string | null;
};

const STATUS_TONE: Record<string, "ok" | "warn" | "danger" | "neutral" | "info"> = {
  ATTIVO: "ok",
  IN_OFFICINA: "warn",
  SOSTITUTIVO: "warn",
  UFFICIO: "info",
  DISMESSO: "neutral",
};

type SortKey = "targa" | "stationCode" | "modello" | "stato" | "leasingCompany" | "canoneMese";
type SortDir = "asc" | "desc";

// su mobile restano solo targa, stazione, stato e canone: si leggono al volo
const FLOTTA = "l'anagrafica dei veicoli del sito, aggiornata dalla Lista Targhe";
const COLUMNS: { key: SortKey; label: string; right?: boolean; adminOnly?: boolean; desktopOnly?: boolean; cosa: string; come?: string }[] = [
  { key: "targa", label: "Targa", cosa: "La targa del mezzo: apre la scheda con lo storico delle station." },
  { key: "stationCode", label: "Stazione", cosa: "La station a cui il mezzo è assegnato oggi." },
  { key: "modello", label: "Modello", desktopOnly: true, cosa: "Modello e, se scritto, allestimento." },
  { key: "stato", label: "Stato", cosa: "Attivo, in officina, sostitutivo, a uso ufficio o dismesso." },
  { key: "leasingCompany", label: "Noleggio", desktopOnly: true, cosa: "La società di noleggio; «—» se non è scritta." },
  { key: "canoneMese", label: "Canone/mese", right: true, adminOnly: true, cosa: "Il canone mensile di oggi; «—» se non è scritto nella scheda.", come: "Sotto, in piccolo: % dei canoni della flotta della sua station (mezzi non dismessi e non sostitutivi). Il totale somma i canoni dei mezzi trovati, anche quelli non ancora in vista." },
];

function distinctSorted(values: (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== null))].sort((a, b) => a.localeCompare(b));
}

/**
 * Ricerca targa + filtri modello/noleggio + ordinamento su ogni colonna:
 * tutto lato client sulla lista già caricata. I filtri stazione/stato
 * (passati in `filters`) restano link/form GET perché richiedono una nuova
 * query al DB.
 */
/** Righe mostrate subito: il resto si apre con un pulsante o si trova con la ricerca. */
const RIGHE_SUBITO = 60;

export function VehicleTable({
  vehicles,
  statusLabels,
  isAdmin,
  filters,
  perCanone,
  noleggio,
  canoniStation,
  aperto = false,
  intro,
}: {
  vehicles: VehicleRow[];
  statusLabels: Record<string, string>;
  isAdmin: boolean;
  filters?: React.ReactNode;
  /** apre l'elenco ordinato dal canone più alto (dal riquadro «Canoni al mese») */
  perCanone?: boolean;
  /** noleggiatore già scelto (dal canone medio dei Listini) */
  noleggio?: string;
  /** canoni della flotta di ogni station (codice → euro al mese, non dismessi e non sostitutivi): base della % sotto il canone */
  canoniStation?: Record<string, number>;
  /** l'elenco si apre già aperto: c'è un filtro o una ricerca nell'indirizzo */
  aperto?: boolean;
  /** la prima riga dentro l'elenco: cosa si vede, con la «i» */
  intro?: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [modello, setModello] = useState("");
  const [compagnia, setCompagnia] = useState(noleggio ?? "");
  const [sortKey, setSortKey] = useState<SortKey>(perCanone ? "canoneMese" : "targa");
  const [sortDir, setSortDir] = useState<SortDir>(perCanone ? "desc" : "asc");
  // tabelle lunghe: prima le prime righe, il resto a richiesta (la ricerca lavora sempre su tutti i veicoli)
  const [tutte, setTutte] = useState(false);
  // l'elenco è una sezione che si apre (titolare 18/12/2026): chiuso finché non si cerca, non si filtra o non lo si apre.
  // Lo stato segue anche le aperture fatte dal browser (tocco sul titolo, collegamento a #elenco, stampa).
  const [aperta, setAperta] = useState(aperto);
  const radice = useRef<HTMLDivElement>(null);
  useEffect(() => { if (aperto) setAperta(true); }, [aperto]);
  useEffect(() => {
    const d = radice.current?.querySelector<HTMLDetailsElement>("details#elenco");
    if (!d) return;
    const segui = () => setAperta(d.open);
    d.addEventListener("toggle", segui);
    return () => d.removeEventListener("toggle", segui);
  }, []);
  /** Una ricerca o un filtro scelto apre l'elenco: il risultato non resta nascosto. */
  const cerca = <T,>(metti: (v: T) => void) => (v: T) => { metti(v); setAperta(true); };

  const columns = COLUMNS.filter((c) => isAdmin || !c.adminOnly);

  const options = useMemo(() => ({
    modello: distinctSorted(vehicles.map((v) => v.modello)),
    compagnia: distinctSorted(vehicles.map((v) => v.leasingCompany)),
  }), [vehicles]);

  const filtered = useMemo(() => {
    const q = query.replace(/\s+/g, "").toUpperCase();
    let rows = vehicles;
    if (q) rows = rows.filter((v) => v.targa.toUpperCase().includes(q) || (q.length >= 5 && !!v.vin?.includes(q)));
    if (modello) rows = rows.filter((v) => v.modello === modello);
    if (compagnia) rows = rows.filter((v) => (v.leasingCompany ?? "") === compagnia);

    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      if (av === null && bv === null) return 0;
      if (av === null) return 1; // i valori mancanti vanno sempre in fondo, in entrambe le direzioni
      if (bv === null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [vehicles, query, modello, compagnia, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  const filtriAttivi = Boolean(query || modello || compagnia);
  const conCanone = filtered.filter((v) => v.canoneMese);
  const canoni = conCanone.reduce((a, v) => a + (v.canoneMese ?? 0), 0);

  return (
    <div ref={radice} className="flex flex-col gap-3">
      <div className="card flex flex-col gap-4 p-4 md:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[240px] flex-[2] flex-col gap-1.5 text-[13px] font-semibold text-ink-muted">
            Cerca targa o VIN
            <input
              type="search"
              className="input h-12 px-4 font-mono text-[17px] uppercase text-ink placeholder:normal-case"
              placeholder="Es. GS214JN"
              value={query}
              onChange={(e) => cerca(setQuery)(e.target.value)}
            />
          </label>
          <select className="input h-12 min-w-[140px] flex-1" value={modello} onChange={(e) => cerca(setModello)(e.target.value)} aria-label="Filtra per modello">
            <option value="">Tutti i modelli</option>
            {options.modello.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <select className="input h-12 min-w-[140px] flex-1" value={compagnia} onChange={(e) => cerca(setCompagnia)(e.target.value)} aria-label="Filtra per noleggio">
            <option value="">Tutti i noleggi</option>
            {options.compagnia.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {filtriAttivi && (
            <button
              type="button"
              className="btn-secondary h-12"
              onClick={() => { setQuery(""); setModello(""); setCompagnia(""); }}
            >
              Azzera
            </button>
          )}
        </div>
        {filters}
      </div>

      <Esplodi id="elenco" aperto={aperta} titolo="Elenco delle targhe"
        riassunto={<>{filtered.length === vehicles.length ? pl(vehicles.length, "mezzo", "mezzi") : `${filtered.length.toLocaleString("it-IT")} di ${pl(vehicles.length, "mezzo", "mezzi")}`}{filtriAttivi ? " con la ricerca e i filtri scelti" : ""} · la targa apre la scheda</>}>
        {intro}
        {filtered.length === 0 ? (
          <EmptyState
            message={
              filtriAttivi
                ? "Nessuna targa corrisponde alla ricerca."
                : "Nessun veicolo trovato con questi filtri. Per il caricamento iniziale usa «Aggiorna da Lista Targhe»."
            }
          />
        ) : (
          <div>
            <div className="overflow-x-auto">
              <table className="table-base text-[15px]" data-tabella-intera>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <ThSpiegato key={c.key} cosa={c.cosa} come={c.come} da={FLOTTA} className={`${c.right ? "text-right" : ""} ${c.desktopOnly ? "hidden md:table-cell" : ""}`}>
                        <button
                          type="button"
                          className={`inline-flex items-center gap-1 font-semibold uppercase hover:text-brand ${c.right ? "justify-end" : ""}`}
                          onClick={() => toggleSort(c.key)}
                        >
                          {c.label}
                          {sortKey === c.key && <span aria-hidden>{sortDir === "asc" ? "▲" : "▼"}</span>}
                        </button>
                      </ThSpiegato>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(tutte ? filtered : filtered.slice(0, RIGHE_SUBITO)).map((v) => (
                    <tr key={v.id}>
                      <td>
                        <Link href={`/vehicles/${v.id}`} className="font-mono text-base font-semibold tracking-[0.02em] text-brand hover:underline">
                          {v.targa}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="font-mono font-semibold">{v.stationCode}</span>{" "}
                        <span className="hidden text-ink-muted sm:inline">{v.stationName}</span>
                      </td>
                      <td className="hidden md:table-cell">{v.modello}{v.allestimento ? <span className="text-ink-muted"> · {v.allestimento}</span> : null}</td>
                      <td><StatusBadge tone={STATUS_TONE[v.stato]}>{statusLabels[v.stato]}</StatusBadge></td>
                      <td className="hidden text-[#3c4a5c] md:table-cell">{v.leasingCompany ?? "—"}</td>
                      {isAdmin && (
                        <td className="whitespace-nowrap text-right font-semibold" title="Sotto: % dei canoni della flotta della sua station (non dismessi e non sostitutivi)">{v.canoneMese ? <>{fmtEur(v.canoneMese)}<Quota valore={v.canoneMese} base={canoniStation?.[v.stationCode]} su={`dei canoni ${v.stationCode}`} className="block" /></> : "—"}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
                {/* il totale è di tutti i mezzi trovati, anche di quelli oltre le prime righe in vista */}
                <tfoot>
                  <tr>
                    <td colSpan={2} className="font-semibold">Totale: {pl(filtered.length, "mezzo", "mezzi")}</td>
                    <td className="hidden md:table-cell" />
                    <td />
                    <td className="hidden md:table-cell" />
                    {isAdmin && <td className="whitespace-nowrap text-right font-semibold" title={conCanone.length < filtered.length ? `${filtered.length - conCanone.length} senza il canone scritto: non sono nel totale` : undefined}>{conCanone.length ? fmtEur(canoni) : "—"}</td>}
                  </tr>
                </tfoot>
              </table>
            </div>
            {!tutte && filtered.length > RIGHE_SUBITO && (
              <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-ink-muted">Vedi le prime {RIGHE_SUBITO} di {filtered.length}. Cerca una targa qui sopra, oppure
                <button type="button" className="btn-secondary" onClick={() => setTutte(true)}>Mostra tutte le {filtered.length} righe</button></p>
            )}
            <SourceNote>
              anagrafica dei veicoli del sito — {filtered.length} di {vehicles.length} veicoli al {new Date().toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}
              {filtriAttivi ? " · ricerca/filtri attivi" : ""} · clic sulla targa per scheda e storico stazioni
            </SourceNote>
          </div>
        )}
      </Esplodi>
    </div>
  );
}
