"use client";

/**
 * Il disegno della pagina delle riconsegne: la pagina del server controlla chi entra, legge i dati e li passa qui. Le
 * righe del piano stanno nello stato di questo componente: ogni salvataggio restituisce il piano riletto e la pagina lo
 * mostra subito.
 *
 * Le due tabelle hanno `data-tabella-intera`, e non va tolto: senza, il sito accorcia le tabelle oltre le 20 righe
 * (`TabelleMobile`, «Mostra tutte le N righe») e, se lo fa prima che la pagina si sia accesa nel browser (telefono lento,
 * più pagine aperte insieme), React trova la pagina diversa da come l'aveva disegnata: errore #418 e pagina ridisegnata
 * da capo. Misurato il 19/12/2026 con tre telefoni simulati insieme: 30 errori su 60 caricamenti con le tabelle
 * accorciate, 0 su 60 con le tabelle intere.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { NumeroGrande, Riquadro } from "@/components/panoramica/Pezzi";
import { BarreClassifica } from "@/components/panoramica/Grafici";
import { chiaveVoce, confrontoFlotta, fattiDi, giorniPiano, giornoCorto, giornoLungo, messaggioWhatsapp, nomeVoce, ordineStation, sintesiPiano, testoVoci, type FlottaVoce, type GiornoPiano, type RigaRiconsegna } from "@/domain/flotta/riconsegne";
import { Messaggio } from "./Messaggio";
import { Modulo } from "./Modulo";
import { segnaGiorno, segnaRiconsegna } from "./actions";

const DA = "il piano delle riconsegne scritto da chi segue i mezzi, caricato nel sito dalla sessione di lavoro";
const furgoni = (n: number) => `${n} furgon${n === 1 ? "e" : "i"}`;
const STATO_MEZZO: Record<string, string> = { ATTIVO: "", IN_OFFICINA: "in officina", SOSTITUTIVO: "sostitutivo", UFFICIO: "ufficio" };

/** Dove si trova il giorno rispetto a oggi, in parole. */
function quando(g: GiornoPiano) {
  if (g.quando === "oggi") return <span className="badge-info">Oggi</span>;
  if (g.quando === "passato") return g.chiuso ? <span className="badge-ok">Chiuso</span> : <span className="badge-danger">Da confermare</span>;
  return <span className="badge">{g.traGiorni === 1 ? "Domani" : `Tra ${g.traGiorni} giorni`}</span>;
}

/** Una riga del piano, con i furgoni che il sito vede e il modulo per segnare l'esito. */
function Riga({ r, flotta, puoAggiornare, fatto }: { r: RigaRiconsegna; flotta: FlottaVoce | undefined; puoAggiornare: boolean; fatto: (righe: RigaRiconsegna[]) => void }) {
  const fatti = fattiDi(r), tutti = r.stato === "FATTO" && fatti === r.quantita;
  return (
    <li className="rounded-control border border-line bg-surface-raised p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="text-[15px] font-semibold">{r.quantita} {nomeVoce(r)}{r.tipo === "SPOSTAMENTO" && <span className="ml-2 badge">spostamento</span>}</div>
        {r.stato === "DA_FARE" ? <span className="badge">da fare</span> : r.stato === "PROBLEMA" ? <span className="badge-danger">problema{r.fatti !== null ? ` · fatti ${fatti} di ${r.quantita}` : ""}</span> : <span className={tutti ? "badge-ok" : "badge-warn"}>{r.tipo === "SPOSTAMENTO" ? "fatto" : tutti ? "restituiti tutti" : `restituiti ${fatti} di ${r.quantita}`}</span>}
      </div>
      {r.dove && <div className="mt-1 text-sm"><b>Dove:</b> {r.dove}</div>}
      {r.nota && <div className="mt-1 text-sm text-ink-muted">{r.nota}</div>}
      {r.targhe.length > 0 && <div className="mt-1 text-sm"><b>Targhe:</b> <span className="font-mono">{r.targhe.join(" ")}</span></div>}
      {r.esitoNota && <div className="mt-1 text-sm"><b>Nota sull&apos;esito:</b> {r.esitoNota}</div>}
      <details className="mt-2">
        <summary className="cursor-pointer text-sm font-medium text-brand">Sul sito: {flotta ? furgoni(flotta.targhe.length) : "nessun furgone"} di {nomeVoce(r)} a {r.station}</summary>
        {flotta && flotta.targhe.length > 0
          ? <p className="mt-1.5 text-sm leading-relaxed"><span className="font-mono">{flotta.targhe.map((t) => `${t.targa}${STATO_MEZZO[t.stato] ? ` (${STATO_MEZZO[t.stato]})` : ""}`).join(" · ")}</span></p>
          : <p className="mt-1.5 text-sm text-ink-muted">Il sito non vede furgoni di questo noleggiatore in questa station: o sono già usciti con l&apos;ultima Lista Targhe, o il nome nel piano è diverso da quello della scheda del mezzo.{puoAggiornare && <> Se la Lista Targhe è vecchia, caricane una nuova: <Link href="/vehicles/aggiorna" className="font-medium text-brand underline">Aggiorna da Lista Targhe</Link>.</>}</p>}
      </details>
      <details className="mt-1">
        <summary className="cursor-pointer text-sm font-medium text-brand">Segna l&apos;esito</summary>
        <Modulo azione={segnaRiconsegna} fatto={fatto} className="mt-2 grid gap-2 sm:grid-cols-2">
          <input type="hidden" name="id" value={r.id} />
          <label className="text-sm">Com&apos;è andata
            <select name="stato" defaultValue={r.stato} className="input mt-1">
              <option value="DA_FARE">Da fare</option>
              <option value="FATTO">{r.tipo === "SPOSTAMENTO" ? "Fatto" : "Restituiti"}</option>
              <option value="PROBLEMA">C&apos;è un problema</option>
            </select>
          </label>
          <label className="text-sm">Quanti davvero (vuoto = tutti e {r.quantita})
            <input name="fatti" type="number" min={0} max={r.quantita} defaultValue={r.fatti ?? ""} className="input mt-1" inputMode="numeric" />
          </label>
          <label className="text-sm sm:col-span-2">Targhe (separate da uno spazio)
            <input name="targhe" defaultValue={r.targhe.join(" ")} className="input mt-1 font-mono" autoCapitalize="characters" />
          </label>
          <label className="text-sm sm:col-span-2">Nota (facoltativa)
            <input name="nota" defaultValue={r.esitoNota ?? ""} maxLength={300} className="input mt-1" />
          </label>
          <div className="sm:col-span-2"><button className="btn-secondary">Salva l&apos;esito</button></div>
        </Modulo>
      </details>
    </li>
  );
}

/** Un giorno del piano: quanti furgoni, in quali station, il messaggio da mandare e, aprendo, tutto il dettaglio. */
function Giorno({ g, flotta, nome, numero, aperto, puoAggiornare, fatto }: { puoAggiornare: boolean; g: GiornoPiano; flotta: Map<string, FlottaVoce>; nome: string | null; numero: string | null; aperto: boolean; fatto: (righe: RigaRiconsegna[]) => void }) {
  const daFare = g.station.some((s) => s.righe.some((r) => r.stato === "DA_FARE"));
  return (
    <section id={`g-${g.giorno}`} className={`card scroll-mt-28 p-4 md:p-5 ${g.quando === "oggi" ? "border-brand" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-lg font-bold first-letter:uppercase">{giornoLungo(g.giorno)}</h2>
        {quando(g)}
        <span className="text-sm text-ink-muted">settimana {g.settimana}</span>
      </div>
      <p className="mt-1 text-[26px] font-bold leading-tight tabular-nums">
        {g.restituzioni > 0 ? furgoni(g.restituzioni) : "Nessuna restituzione"}
        {g.restituzioni > 0 && <span className="ml-2 text-base font-semibold text-ink-muted">da restituire in {g.station.filter((s) => s.restituzioni > 0).length} station</span>}
      </p>
      {g.spostamenti > 0 && <p className="text-sm font-medium">+ {furgoni(g.spostamenti)} da spostare in un&apos;altra station (non sono restituzioni)</p>}
      {(g.fatti > 0 || g.problemi > 0) && <p className="mt-1 text-sm text-ink-muted">Restituiti finora {g.fatti} di {g.restituzioni}{g.problemi ? ` · ${g.problemi} con un problema` : ""}</p>}
      <ul className="mt-3 space-y-1.5">
        {g.station.map((s) => (
          <li key={s.station} className="flex gap-3 text-[15px] leading-snug">
            <span className="w-12 shrink-0 font-bold">{s.station}</span>
            <span className="w-7 shrink-0 text-right font-semibold tabular-nums">{s.restituzioni + s.spostamenti}</span>
            <span className="min-w-0 flex-1 text-ink-muted">{testoVoci(s.righe)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4"><Messaggio testo={messaggioWhatsapp(g, nome)} numero={numero} nome={nome} /></div>
      <div className="mt-3">
        <Esplodi dentro aperto={aperto} id={`d-${g.giorno}`} titolo="Dettaglio station per station" riassunto="targhe, dove vanno portati, i furgoni che il sito vede e l'esito di ogni riga">
          <div className="mb-3 text-sm text-ink-muted">Ogni riga è una station e un noleggiatore.<Guida cosa="le righe del piano di questo giorno, con le note di chi lo ha scritto, i furgoni di quel noleggiatore che il sito vede in quella station e l'esito segnato qui" da={`${DA}; i furgoni vengono da Mezzi → Elenco dei furgoni`} come="«Sul sito» conta i furgoni non dismessi di quel noleggiatore in quella station (per ALD lungo termine solo i contratti LT). L'esito lo segna chi apre questa pagina" perche="per controllare, quando arriva la risposta, cosa è tornato davvero e cosa no" /></div>
          {g.station.map((s) => (
            <div key={s.station} className="mb-3 last:mb-0">
              <h3 className="mb-1.5 text-sm font-bold">{s.station} · {furgoni(s.restituzioni + s.spostamenti)}</h3>
              <ul className="space-y-2">{s.righe.map((r) => <Riga key={r.id} r={r} flotta={flotta.get(chiaveVoce(r.station, r.noleggiatore, r.contratto))} puoAggiornare={puoAggiornare} fatto={fatto} />)}</ul>
            </div>
          ))}
          {daFare && g.quando !== "futuro" && (
            <Modulo azione={segnaGiorno} fatto={fatto} className="mt-3 border-t border-line pt-3">
              <input type="hidden" name="giorno" value={g.giorno} />
              <button className="btn-secondary">È andato tutto bene: segna restituite tutte le righe ancora da fare</button>
            </Modulo>
          )}
        </Esplodi>
      </div>
    </section>
  );
}

/**
 * Mezzi → Furgoni da restituire: il ramp down dei furgoni giorno per giorno (titolare 19/12/2026). In testa quattro numeri, il
 * giorno di oggi e le barre per giorno; poi un riquadro per giorno con il messaggio WhatsApp da copiare; il resto si apre.
 */
export function Vista({ righe: lette, flotta, nome, numero, oggi, puoAggiornare }: { righe: RigaRiconsegna[]; flotta: FlottaVoce[]; nome: string | null; numero: string | null; oggi: string; /** può caricare la Lista Targhe (import.run) */ puoAggiornare: boolean }) {
  // le righe del piano: quelle lette dal server, poi quelle che ogni salvataggio restituisce
  const [righe, setRighe] = useState(lette);
  useEffect(() => setRighe(lette), [lette]);
  const giorni = giorniPiano(righe, oggi), s = sintesiPiano(giorni);
  const perVoce = new Map(flotta.map((f) => [chiaveVoce(f.station, f.noleggiatore, f.contratto), f]));
  const confronto = confrontoFlotta(righe, flotta), troppi = confronto.filter((c) => c.troppi);
  const station = [...new Set(righe.map((r) => r.station))].sort(ordineStation);
  const cella = (st: string, g: string) => righe.filter((r) => r.station === st && r.giorno === g).reduce((a, r) => a + r.quantita, 0);
  const aperti = giorni.filter((g) => g.quando !== "passato" || !g.chiuso), chiusi = giorni.filter((g) => g.quando === "passato" && g.chiuso);
  // il giorno da mettere in evidenza: oggi; se oggi non c'è niente, il primo giorno passato ancora da confermare, poi il prossimo
  const primo = s.oggi ?? s.daChiudere[0] ?? s.prossimo;

  if (!righe.length) return (
    <>
      <PageHeader pagina="/vehicles/riconsegne" title="Furgoni da restituire" subtitle="Il piano delle restituzioni ai noleggiatori, giorno per giorno." />
      <div className="card p-6 text-sm text-ink-muted">Non c&apos;è nessun piano di riconsegne caricato. Quando arriva il testo con date, station e noleggiatori, mandalo alla sessione di lavoro: lo carica e lo trovi qui.</div>
    </>
  );

  return (
    <>
      <PageHeader pagina="/vehicles/riconsegne" title="Furgoni da restituire"
        subtitle={s.oggi ? `Oggi ${giornoLungo(s.oggi.giorno)}: ${furgoni(s.oggi.restituzioni)} da restituire in ${s.oggi.station.filter((x) => x.restituzioni > 0).length} station${s.oggi.spostamenti ? `, più ${s.oggi.spostamenti} da spostare` : ""}.` : s.prossimo ? `Oggi nessuna restituzione. La prossima è ${giornoLungo(s.prossimo.giorno)}: ${furgoni(s.prossimo.restituzioni)}.` : "Il piano è finito: non ci sono altre date."} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <NumeroGrande etichetta="Oggi da restituire" valore={s.oggi ? String(s.oggi.restituzioni) : "0"} unita="furgoni" href={s.oggi ? `#g-${s.oggi.giorno}` : "#giorni"} vai="Vai a oggi"
          sotto={s.oggi ? `${s.oggi.station.filter((x) => x.restituzioni > 0).length} station${s.oggi.spostamenti ? ` · più ${s.oggi.spostamenti} da spostare` : ""}` : "nessuna data del piano cade oggi"}
          guida={<Guida cosa="i furgoni che il piano fa tornare ai noleggiatori oggi" da={DA} come="somma delle righe di oggi; gli spostamenti tra station stanno a parte" perche="è il numero da confermare a fine giornata con chi segue le riconsegne" />} />
        <NumeroGrande etichetta="Prossima data" valore={s.prossimo ? giornoCorto(s.prossimo.giorno) : null} href={s.prossimo ? `#g-${s.prossimo.giorno}` : "#giorni"} vai="Vai a quel giorno"
          sotto={s.prossimo ? `${furgoni(s.prossimo.restituzioni)} da restituire${s.prossimo.spostamenti ? ` · ${s.prossimo.spostamenti} da spostare` : ""}` : "non ci sono altre date"}
          guida={<Guida cosa="il primo giorno dopo oggi in cui il piano prevede riconsegne" da={DA} come="la prima data futura del piano" perche="per organizzarsi il giorno prima" />} />
        <NumeroGrande etichetta="Restituiti finora" valore={`${s.fatti}`} unita={`di ${s.restituzioni}`} href="#piano" vai="Vedi tutto il piano"
          sotto={`${s.giorni} date${s.spostamenti ? ` · a parte ${s.spostamenti} furgoni da spostare` : ""}`}
          guida={<Guida cosa="quanti furgoni risultano restituiti sul totale del piano" da="gli esiti segnati in questa pagina" come="somma dei furgoni delle righe segnate «restituiti» (o il numero scritto, se ne sono tornati solo alcuni). Gli spostamenti non contano" perche="per sapere a che punto è il ramp down" />} />
        <NumeroGrande etichetta="Giorni passati da confermare" valore={String(s.daChiudere.length)} href={s.daChiudere[0] ? `#g-${s.daChiudere[0].giorno}` : "#giorni"} vai={s.daChiudere.length ? "Vai al primo" : "Vedi i giorni"}
          sotto={s.daChiudere.length ? `${furgoni(s.daChiudere.reduce((a, g) => a + g.restituzioni - g.fatti, 0))} senza conferma` : "nessuno in sospeso"}
          guida={<Guida cosa="le date già passate che hanno ancora righe senza esito" da="gli esiti segnati in questa pagina" come="un giorno è confermato quando ogni sua riga è «restituiti» o «problema»" perche="una restituzione non confermata può voler dire un furgone ancora in casa, e quindi un canone che continua" />} />
      </div>

      {troppi.length > 0 && (
        <div className="mt-4 rounded-control border border-warn/40 bg-warn-soft p-3 text-sm">
          <b>Da verificare:</b> in {troppi.length === 1 ? "un caso" : `${troppi.length} casi`} il piano chiede più furgoni di quanti il sito ne vede ({troppi.map((c) => `${c.station} ${c.voce}: ${c.daFare} nel piano, ${c.sulSito} sul sito`).join("; ")}). <a className="font-semibold text-brand underline" href="#flotta">Guarda il confronto</a>.
        </div>
      )}

      {primo && <div className="mt-4"><Giorno g={primo} flotta={perVoce} nome={nome} numero={numero} aperto={false} puoAggiornare={puoAggiornare} fatto={setRighe} /></div>}

      <Riquadro className="mt-4" domanda="Quanti furgoni tornano, giorno per giorno?" risposta={`In tutto ${furgoni(s.restituzioni)} in ${s.giorni} date.`}
        guida={<Guida cosa="una barra per data: i furgoni da restituire ai noleggiatori quel giorno" da={DA} come="somma delle restituzioni del giorno; gli spostamenti tra station non sono nella barra" perche="per vedere a colpo d'occhio i giorni pesanti" />}>
        <BarreClassifica righe={giorni.map((g) => ({ nome: giornoCorto(g.giorno), valore: g.restituzioni, href: `#g-${g.giorno}`, dopo: g.spostamenti ? `+${g.spostamenti} da spostare` : g.quando === "oggi" ? "oggi" : undefined }))} formato="numero" descrizione="Furgoni da restituire per giorno" largoNome={84} largoValore={150} />
      </Riquadro>

      <div id="giorni" className="mt-4 scroll-mt-28 space-y-4">
        {aperti.filter((g) => g.giorno !== primo?.giorno).map((g) => <Giorno key={g.giorno} g={g} flotta={perVoce} nome={nome} numero={numero} aperto={false} puoAggiornare={puoAggiornare} fatto={setRighe} />)}
      </div>

      <div className="mt-4 space-y-4">
        {chiusi.length > 0 && (
          <Esplodi id="chiusi" titolo="Giorni già confermati" riassunto={`${chiusi.length} ${chiusi.length === 1 ? "data" : "date"} · ${furgoni(chiusi.reduce((a, g) => a + g.fatti, 0))} restituiti`}>
            <div className="space-y-4">{chiusi.map((g) => <Giorno key={g.giorno} g={g} flotta={perVoce} nome={nome} numero={numero} aperto={false} puoAggiornare={puoAggiornare} fatto={setRighe} />)}</div>
          </Esplodi>
        )}

        <Esplodi id="piano" titolo="Tutto il piano: station per giorno" riassunto={`${furgoni(s.restituzioni)} da restituire${s.spostamenti ? ` e ${s.spostamenti} da spostare` : ""}, ${station.length} station`}>
          <div className="mb-2 text-sm text-ink-muted">I furgoni di ogni station in ogni data.<Guida cosa="quanti furgoni si muovono per station e per data, restituzioni e spostamenti insieme" da={DA} come="somma delle quantità del piano; per GLS sono furgoni da portare in un'altra station, non restituzioni" perche="per vedere il carico di ogni station" /></div>
          <div className="overflow-x-auto">
            <table className="table text-sm" data-tabella-intera>
              <thead><tr>
                <ThSpiegato cosa="la station che riconsegna (o da cui partono i furgoni da spostare)" da={DA}>Station</ThSpiegato>
                {giorni.map((g) => <th key={g.giorno} className="text-right" scope="col">{giornoCorto(g.giorno)}</th>)}
                <ThSpiegato className="text-right" cosa="tutti i furgoni della station nel piano" come="somma delle date" da={DA}>Totale</ThSpiegato>
                <ThSpiegato className="text-right" cosa="quanti risultano già restituiti" come="dagli esiti segnati in questa pagina; gli spostamenti non contano" da="questa pagina">Restituiti</ThSpiegato>
              </tr></thead>
              <tbody>
                {station.map((st) => (
                  <tr key={st}>
                    <td className="font-semibold">{st}</td>
                    {giorni.map((g) => <td key={g.giorno} className="text-right tabular-nums">{cella(st, g.giorno) ? <a className="text-brand hover:underline" href={`#g-${g.giorno}`}>{cella(st, g.giorno)}</a> : <span className="text-ink-faint">·</span>}</td>)}
                    <td className="text-right font-semibold tabular-nums">{righe.filter((r) => r.station === st).reduce((a, r) => a + r.quantita, 0)}</td>
                    <td className="text-right tabular-nums">{righe.filter((r) => r.station === st && r.tipo === "RESTITUZIONE").reduce((a, r) => a + fattiDi(r), 0)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="font-bold">
                <td>Totale</td>
                {giorni.map((g) => <td key={g.giorno} className="text-right tabular-nums">{g.restituzioni + g.spostamenti}</td>)}
                <td className="text-right tabular-nums">{s.restituzioni + s.spostamenti}</td>
                <td className="text-right tabular-nums">{s.fatti}</td>
              </tr></tfoot>
            </table>
          </div>
        </Esplodi>

        <Esplodi id="flotta" titolo="Il piano contro i furgoni del sito" riassunto={troppi.length ? `${troppi.length} ${troppi.length === 1 ? "voce" : "voci"} da verificare: il piano chiede più furgoni di quanti il sito ne vede` : "per ogni station e noleggiatore il sito vede abbastanza furgoni"}>
          <div className="mb-2 text-sm text-ink-muted">Per station e noleggiatore.<Guida cosa="quanti furgoni chiede il piano, quanti ne restano da riconsegnare e quanti il sito ne vede oggi per quel noleggiatore in quella station" da={`${DA}; i furgoni da Mezzi → Elenco dei furgoni (ultima Lista Targhe caricata)`} come="«Restano dopo» = furgoni sul sito meno quelli ancora da riconsegnare. Rosso quando il piano ne chiede più di quanti il sito ne vede: o il piano sbaglia, o la flotta del sito non è aggiornata" perche="per accorgersi prima di un numero sbagliato nel piano, e per sapere cosa resta in station a ramp down finito" fonte={[{ href: "/vehicles", nome: "Elenco dei furgoni" }, ...(puoAggiornare ? [{ href: "/vehicles/aggiorna", nome: "Aggiorna da Lista Targhe" }] : [])]} /></div>
          <div className="overflow-x-auto">
            <table className="table text-sm" data-tabella-intera>
              <thead><tr>
                <ThSpiegato cosa="la station" da={DA}>Station</ThSpiegato>
                <ThSpiegato cosa="il noleggiatore, come è scritto nella scheda del mezzo" da="Mezzi → Elenco dei furgoni">Noleggiatore</ThSpiegato>
                <ThSpiegato className="text-right" cosa="i furgoni che il piano fa uscire, su tutte le date" come="somma delle righe" da={DA}>Nel piano</ThSpiegato>
                <ThSpiegato className="text-right" cosa="quelli non ancora segnati come riconsegnati" come="piano meno gli esiti segnati" da="questa pagina">Ancora da fare</ThSpiegato>
                <ThSpiegato className="text-right" cosa="i furgoni non dismessi di quel noleggiatore in quella station" come="conteggio dalla flotta del sito, sostitutivi compresi" da="Mezzi → Elenco dei furgoni">Sul sito oggi</ThSpiegato>
                <ThSpiegato className="text-right" cosa="quanti ne resterebbero in station a piano finito" come="sul sito oggi meno ancora da fare" da="questa pagina">Restano dopo</ThSpiegato>
              </tr></thead>
              <tbody>
                {confronto.map((c) => (
                  <tr key={c.chiave} className={c.troppi ? "bg-danger-soft" : ""}>
                    <td className="font-semibold">{c.station}</td><td>{c.voce}</td>
                    <td className="text-right tabular-nums">{c.piano}</td><td className="text-right tabular-nums">{c.daFare}</td>
                    <td className="text-right tabular-nums">{c.sulSito}</td><td className={`text-right font-semibold tabular-nums ${c.troppi ? "text-danger" : ""}`}>{c.restano}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="font-bold">
                <td>Totale</td><td></td>
                <td className="text-right tabular-nums">{confronto.reduce((a, c) => a + c.piano, 0)}</td><td className="text-right tabular-nums">{confronto.reduce((a, c) => a + c.daFare, 0)}</td>
                <td className="text-right tabular-nums">{confronto.reduce((a, c) => a + c.sulSito, 0)}</td><td className="text-right tabular-nums">{confronto.reduce((a, c) => a + c.restano, 0)}</td>
              </tr></tfoot>
            </table>
          </div>
        </Esplodi>
      </div>
      <p className="mt-4 text-xs text-ink-muted">Il nome nel saluto e il numero WhatsApp si cambiano in Impostazioni → Configurazione (voci «flotta.riconsegne»).</p>
    </>
  );
}
