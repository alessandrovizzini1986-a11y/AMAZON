import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { oggiRoma } from "@/lib/compliance/dati";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { semaforiTenuti } from "@/lib/semafori";
import { registroCompletezza } from "@/lib/completezza";
import { totaliAConfronto } from "@/lib/riconciliazione";
import { anomalieRotte } from "@/lib/anomalie";
import { fabbisognoPersone } from "@/lib/personale/fabbisogno";
import { caricoScadenze } from "@/lib/carico";
import { doppioni } from "@/lib/doppioni";
import { DOMINIO, giornoSpostato, gma, hrefBuco, puntiCiechi, type IdDominio } from "@/domain/completezza";
import { eccezioni } from "@/domain/raccordo";
import { NOME_METRICA } from "@/domain/anomalie";
import { NOME_TIPO } from "@/domain/carico";
import { meseScritto } from "@/lib/mesi";
import { coda, controlliDellaCoda, idControllo, unaVocePerBuco, type Decisione, type Gravita, type Opzione, type VoceCoda } from "@/domain/coda";
import type { Semaforo } from "@/domain/semafori";

/**
 * Le voci della coda delle decisioni (regole in src/domain/coda.ts), prese da quello che il sito sa già: semafori dei
 * Controlli, punti ciechi del registro, eccezioni dei totali, anomalie per rotta, persone per le rotte, carico delle scadenze
 * e doppioni. Niente conti nuovi: ogni numero è quello della pagina a cui la voce porta. In cache finché non cambiano i dati;
 * le decisioni del titolare si leggono a ogni apertura (tabella piccola).
 */
const prova = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };
const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" })} €`;
const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" });
const persone = (x: number) => (x === 1 ? "una persona" : `${n(x)} persone`);

/** Chi se ne occupa, per gruppo del controllo: solo ruoli (i nomi stanno in configurazione, regola del titolare). */
const RUOLO_GRUPPO: Record<string, string> = { "Buste paga": "Titolare con l'ufficio paghe", Mezzi: "Responsabile flotta", Persone: "Ufficio personale", Documenti: "Referente Compliance", Amazon: "Titolare", Dati: "Titolare" };

/** Le scelte possibili per i controlli più importanti, con la conseguenza di ognuna. Gli altri hanno le scelte generiche. */
const OPZIONI_SEMAFORO: Record<string, (s: Semaforo) => Opzione[]> = {
  forfait: (s) => [
    { etichetta: "Chiedi all'ufficio paghe di recuperare", conseguenza: `${s.impattoEuro ? `fino a ${eur(s.impattoEuro)} ` : ""}tornano nelle prossime buste; i casi recuperati li segni gestiti`, href: s.href },
    { etichetta: "Lascia così (pagati per scelta)", conseguenza: "segna i casi gestiti con il motivo: escono dal conto e non tornano" },
  ],
  assenze: (s) => [
    { etichetta: "Chiedi la trattenuta all'ufficio paghe", conseguenza: `${s.impattoEuro ? `circa ${eur(s.impattoEuro)} ` : ""}trattenuti nella prossima busta`, href: s.href },
    { etichetta: "Verifica in calendario prima", conseguenza: "se l'assenza era giustificata segna il caso come gestito e scrivi il motivo" },
  ],
  notti: (s) => [
    { etichetta: "Guarda le notti e giustificale o conferma", conseguenza: "le confermate restano nel registro del furgone e della persona", href: s.href },
    { etichetta: "Lascia così", conseguenza: "restano nel conto e il controllo della sera continua ad avvisare" },
  ],
  ritiro: (s) => [
    { etichetta: "Ritira telefono o SIM", conseguenza: "il costo della SIM si ferma e il telefono torna in rotazione", href: s.href },
    { etichetta: "Sospendi la SIM", conseguenza: "nessun costo di traffico, il telefono resta da ritirare" },
  ],
  carenza: (s) => [
    { etichetta: "Chiedi all'ufficio paghe", conseguenza: `${s.impattoEuro ? `${eur(s.impattoEuro)} a stima: ` : ""}di solito è un evento che loro non contano (continuazione, ricaduta, prognosi di 7 giorni); se era da ridurre, i soldi trattenuti vanno redistribuiti, non sono un risparmio`, href: s.href },
    { etichetta: "Segna gestito", conseguenza: "il caso resta in elenco, in fondo, e non conta più" },
  ],
  tariffe: (s) => [
    { etichetta: "Contesta ad Amazon", conseguenza: `${s.impattoEuro ? `${eur(s.impattoEuro)} ` : ""}da recuperare: il testo pronto è nella pagina`, href: s.href },
    { etichetta: "Non contestare", conseguenza: "la differenza resta persa; segna il caso gestito con il motivo" },
  ],
  "penali-gls": (s) => [
    { etichetta: "Contesta a GLS", conseguenza: `${s.impattoEuro ? `${eur(s.impattoEuro)} ` : ""}da chiedere indietro: lettera, prove e testo della PEC sono già pronti`, href: s.href },
    { etichetta: "Non contestare", conseguenza: "passati i 30 giorni, per contratto l'importo si dà per accettato" },
  ],
  compliance: (s) => [{ etichetta: "Carica i documenti scaduti sul portale", conseguenza: "per Amazon la station è a posto", href: s.href }, { etichetta: "Aspetta", conseguenza: "il documento resta scaduto sul portale Amazon" }],
  "presenze-mese": (s) => [{ etichetta: "Salva il tracking che manca", conseguenza: "il costo per rotta e il confronto con le buste del mese si possono fare", href: s.href }, { etichetta: "Aspetta", conseguenza: "il mese resta stimato e i controlli sulle buste non si fanno" }],
  rolexf: (s) => [{ etichetta: "Pianifica ROL ed ex festività con le station", conseguenza: "le ore godute entro il 31/03 non si pagano", href: s.href }, { etichetta: "Lascia scadere", conseguenza: "le ore non godute si pagano in busta" }],
};
const opzioniGeneriche = (s: Semaforo): Opzione[] => [
  { etichetta: "Apri i casi e decidi uno per uno", conseguenza: "quelli a posto li segni gestiti: escono dal conto", href: s.href },
  { etichetta: "Lascia così", conseguenza: "resta in Cosa non torna" },
];

function daSemafori(ss: Semaforo[], oggi: string): VoceCoda[] {
  const out: VoceCoda[] = [];
  for (const s of ss) {
    const base = idControllo(s.id);
    if (!s.casi) continue;
    const gravita: Gravita = s.livello === "rosso" ? "alta" : s.impattoEuro ? "media" : "bassa";
    out.push({
      chiave: `semaforo:${s.id}`, tipo: `semaforo:${base}`, titolo: s.titolo,
      contesto: `${n(s.casi)} ${s.casi === 1 ? "caso aperto" : "casi aperti"}${s.dettaglio ? `: ${s.dettaglio}` : ""}.`,
      gravita, impattoEuro: s.impattoEuro ?? null, impattoTesto: s.impattoEuro ? eur(s.impattoEuro) : s.casi === 1 ? "un caso" : `${n(s.casi)} casi`,
      scadenza: s.scadenza ?? (base === "rolexf" ? `${Number(oggi.slice(0, 4)) + (oggi.slice(5, 7) > "03" ? 1 : 0)}-03-31` : base === "presenze-mese" ? `${oggi.slice(0, 7)}-05` : null),
      responsabile: RUOLO_GRUPPO[s.gruppo] ?? "Titolare", href: s.href,
      opzioni: (OPZIONI_SEMAFORO[base] ?? opzioniGeneriche)(s), impronta: `${s.casi}|${Math.round(s.impattoEuro ?? 0)}`,
    });
  }
  return out;
}

/** Le voci, le fonti che non si sono lette e quanti controlli sono senza dato: con uno di questi «niente da decidere» non si dice. */
type Voci = { voci: VoceCoda[]; nonLette: string[]; senzaDato: number };

async function calcolaVoci(oggi: string): Promise<Voci> {
  const [sem, reg, tot, ano, fab, car, dop] = await Promise.all([
    prova(() => semaforiTenuti()), prova(() => registroCompletezza(oggi)), prova(() => totaliAConfronto()), prova(() => anomalieRotte(oggi)),
    prova(() => fabbisognoPersone(oggi)), prova(() => caricoScadenze(oggi)), prova(() => doppioni()),
  ]);
  const nonLette = ([["i controlli", sem], ["i dati che mancano", reg?.nonLetti.length ? null : reg], ["i totali tra le pagine", tot], ["le anomalie per rotta", ano], ["le persone per le rotte", fab?.stdLetto ? fab : null], ["le scadenze delle prossime settimane", car], ["i doppioni", dop]] as const).filter(([, x]) => x === null).map(([nome]) => nome);

  // un controllo e un dato del registro che dicono lo stesso buco fanno una voce sola (regola in src/domain/coda.ts)
  const tuttiBuchi = reg ? puntiCiechi(reg.righe).flatMap((r) => Object.entries(r.celle).filter(([, c]) => c.stato === "mancante").map(([mese, c]) => ({ dominio: r.dominio, st: r.station, mese, c }))) : [];
  const { aperti, senzaDato } = controlliDellaCoda(sem?.s ?? []);
  const { controlli, buchi } = unaVocePerBuco(aperti, tuttiBuchi);
  const voci: VoceCoda[] = daSemafori(controlli, oggi);

  // dati che mancano: una voce per dato, con le station e i mesi che mancano
  if (reg) {
    const per = new Map<IdDominio, { st: string; mese: string; scad: string; nota: string }[]>();
    for (const { dominio, st, mese, c } of buchi) {
      const d = DOMINIO[dominio];
      // dati a giorni: in ritardo dal giorno in cui era dovuto il primo giorno che manca, non dalla fine del mese
      const scad = c.dovutoIl ? c.dovutoIl : d.tipo === "giorno" && !d.scadenza ? giornoSpostato(c.finoAl && c.finoAl >= `${mese}-01` ? giornoSpostato(c.finoAl, 1) : `${mese}-01`, d.ritardo ?? 0) : c.scadenza;
      const x = per.get(dominio) ?? []; x.push({ st, mese, scad, nota: c.nota }); per.set(dominio, x);
    }
    for (const [id, xs] of per) {
      const d = DOMINIO[id], mai = reg.righe.filter((r) => r.dominio === id && xs.some((x) => x.st === r.station)).every((r) => r.mai);
      const stazioni = [...new Set(xs.map((x) => x.st))], mesi = [...new Set(xs.map((x) => x.mese))].sort();
      const scad = xs.map((x) => x.scad).sort()[0];
      const dove = stazioni.length === 1 && (stazioni[0] === "tutte" || d.nome.includes(stazioni[0])) ? "" : stazioni.length > 1 ? ` in ${stazioni.length} station` : ` (${stazioni[0]})`;
      // dati a giorni: la nota del registro dice da che giorno mancano; uguale per più station = una frase sola
      const note = [...new Map(xs.map((x) => [x.nota, xs.filter((y) => y.nota === x.nota).map((y) => y.st)])).entries()].map(([t, st]) => `${t[0].toUpperCase()}${t.slice(1)}${stazioni.length > 1 ? ` (${st.join(", ")})` : ""}`);
      const cosa = mai ? `Il sito non l'ha mai ricevuto per ${stazioni.join(", ")}.` : d.tipo === "giorno" && !d.scadenza ? `${note.join(". ")}.` : `${mesi.length === 1 ? "Manca" : "Mancano"} ${mesi.map(meseScritto).join(", ")}${dove ? ` per ${stazioni.join(", ")}` : ""}.`;
      voci.push({
        chiave: `ciechi:${id}`, tipo: "ciechi", titolo: `${d.nome}: ${d.tipo === "giorno" && !d.scadenza && !mai ? "in ritardo" : "manca"}${dove}`,
        contesto: `${cosa} Senza questo dato restano fermi o stimati: ${d.blocca.join(", ")}.`,
        gravita: mai ? "bassa" : "media", impattoEuro: null, impattoTesto: d.tipo === "giorno" && !d.scadenza ? (dove ? `${stazioni.length} station in ritardo` : "in ritardo") : `${mesi.length} ${mesi.length === 1 ? "mese" : "mesi"}${stazioni.length > 1 ? ` in ${stazioni.length} station` : ""}`, scadenza: scad,
        responsabile: reg.responsabili[id] ?? d.ruolo, href: "/caricamenti?sezione=registro#punti-ciechi",
        opzioni: [{ etichetta: "Carica il dato", conseguenza: `i conti di ${d.blocca[0] ?? "quel mese"} diventano definitivi`, href: hrefBuco(id, mesi[0]) }, { etichetta: "Lascia stimato", conseguenza: "i numeri di quei mesi restano provvisori (≈)" }],
        impronta: xs.map((x) => `${x.st}${x.mese}`).sort().join(","),
      });
    }
  }

  // totali che non tornano: una voce sola, con i primi tre motivi
  const ecc = tot ? eccezioni(tot) : [];
  if (ecc.length) voci.push({
    chiave: "raccordo", tipo: "raccordo", titolo: "Numeri diversi tra le pagine, da sistemare",
    contesto: `${ecc.slice(0, 3).map((e) => `${e.quanti} ${e.testo} (${e.blocco})`).join(" · ")}${ecc.length > 3 ? ` e altre ${ecc.length - 3}` : ""}.`,
    gravita: "bassa", impattoEuro: null, impattoTesto: `${ecc.reduce((a, e) => a + e.quanti, 0)} righe`, scadenza: null, responsabile: "Ufficio personale",
    href: "/controlli/totali#eccezioni", opzioni: [{ etichetta: ecc[0].azione, conseguenza: "le pagine danno di nuovo lo stesso totale", href: ecc[0].href }, { etichetta: "Lascia così", conseguenza: "le pagine continuano a dare totali diversi" }],
    impronta: ecc.map((e) => `${e.testo}${e.quanti}`).sort().join(","),
  });

  // anomalie dell'ultimo mese completo: una voce per anomalia
  const ultimo = ano?.mesi.at(-1);
  for (const a of ultimo ? ano!.perMese[ultimo] : []) voci.push({
    chiave: `anomalia:${a.ds}:${a.mese}:${a.metrica}`, tipo: "anomalia", titolo: `${a.ds}, ${meseScritto(a.mese)}: ${NOME_METRICA[a.metrica].toLowerCase()} fuori dal solito`,
    contesto: a.perche, gravita: "media", impattoEuro: a.impattoMese || null, impattoTesto: `circa ${eur(a.impattoMese)} nel mese, rispetto al solito di ${a.ds}`,
    scadenza: null, responsabile: "Titolare", href: "/controlli/anomalie#ultimo",
    opzioni: [{ etichetta: `Apri «Quanto ci resta» di ${a.ds}`, conseguenza: "vedi le voci di costo e le rotte del mese", href: `/conto-economico?mese=${a.mese}&ds=${a.ds}` }, { etichetta: "È un caso noto", conseguenza: "segna «non serve» con il motivo: la voce torna solo se i numeri cambiano" }],
    impronta: `${Math.round(a.valore)}`,
  });

  // persone per le rotte: allarmi per station e una voce per i rinnovi dei somministrati che servono
  const collo = car?.righe.filter((r) => r.collo) ?? [];
  const colloStd = collo.filter((r) => r.perTipo.std >= r.totale / 2);
  for (const d of fab?.ds ?? []) {
    const r = d.righe.find((x) => x.allarme);
    if (!r) continue;
    const mancano = Math.ceil(r.mancanoConRinnovi); // una persona non si divide: in su, come in Autisti e contratti in scadenza
    voci.push({
      chiave: `fabbisogno:${d.ds}`, tipo: "fabbisogno", titolo: `${d.ds}: ${mancano === 1 ? "manca" : "mancano"} ${persone(mancano)} dalla settimana del ${gma(r.settimana)}`,
      contesto: `Per ${n(r.rotte)} rotte previste servono ${n(Math.ceil(r.necessari))} persone. Senza rinnovi ce ne sono ${n(r.disponibili)}, e non bastano nemmeno rinnovando tutti i somministrati in scadenza.`,
      gravita: "alta", impattoEuro: null, impattoTesto: persone(mancano), scadenza: r.settimana, responsabile: "Titolare con le operations", href: "/personale-fabbisogno",
      opzioni: [...r.leve.map((l) => ({ etichetta: l.leva, conseguenza: `${persone(l.persone)}${l.costoMese ? `, circa ${eur(l.costoMese)} al mese` : ""}. ${l.nota}` })), { etichetta: "Non fare niente", conseguenza: `dalla settimana del ${gma(r.settimana)} le rotte previste non sono coperte` }],
      impronta: `${r.settimana}|${r.mancanoConRinnovi}`,
    });
  }
  // per DS: dalla prima settimana in cui serve un rinnovo (entro quando) e il massimo che serve nelle settimane viste
  const rinnovi = (fab?.ds ?? []).flatMap((d) => {
    const prima = d.righe.find((x) => x.rinnoviNecessari > 0);
    if (!prima) return [];
    const max = d.righe.reduce((m, x) => (x.rinnoviNecessari > m.rinnoviNecessari ? x : m), prima);
    return [{ ds: d.ds, dal: prima.settimana, servono: max.rinnoviNecessari, scadono: max.daRinnovare }];
  });
  if (rinnovi.length) {
    const prima = rinnovi.map((x) => x.dal).sort()[0], tot = rinnovi.reduce((a, x) => a + x.servono, 0);
    voci.push({
      chiave: "rinnovi-std", tipo: "rinnovi", titolo: `Contratti di somministrati da rinnovare per le rotte previste: almeno ${tot}`,
      contesto: `${rinnovi.map((x) => `${x.ds} ${x.servono} dei ${x.scadono} in scadenza (il primo dal ${gma(x.dal)})`).join(" · ")}.${colloStd.length ? ` Nella settimana del ${gma(colloStd[0].settimana)} ne finiscono ${colloStd[0].perTipo.std} insieme.` : ""}`,
      gravita: "media", impattoEuro: null, impattoTesto: persone(tot), scadenza: prima, responsabile: "Ufficio personale con l'agenzia", href: "/personale-fabbisogno",
      opzioni: [{ etichetta: "Rinnova almeno questi", conseguenza: "le rotte previste sono coperte con le persone di oggi" }, { etichetta: "Rinnova meno", conseguenza: "mancano persone per le rotte previste dalla settimana indicata" }],
      impronta: rinnovi.map((x) => `${x.ds}${x.servono}`).join(","),
    });
  }
  // settimane molto più piene delle altre che non sono già dette dai rinnovi dei somministrati
  for (const r of collo.filter((x) => !colloStd.includes(x))) voci.push({
    chiave: `carico:${r.settimana}`, tipo: "carico", titolo: `Settimana del ${gma(r.settimana)}: ${r.totale} scadenze insieme`,
    contesto: Object.entries(r.perTipo).filter(([, v]) => v > 0).map(([t, v]) => `${v} ${NOME_TIPO[t as keyof typeof NOME_TIPO].toLowerCase()}`).join(" · ") + ". È una settimana molto più piena delle altre.",
    gravita: "media", impattoEuro: null, impattoTesto: `${r.totale} scadenze`, scadenza: r.settimana, responsabile: "Titolare", href: "/home#carico",
    opzioni: [{ etichetta: "Anticipa una parte", conseguenza: "la settimana si alleggerisce e niente scade per mancanza di tempo" }, { etichetta: "Lascia com'è", conseguenza: "tutte le scadenze cadono nella stessa settimana" }],
    impronta: `${r.totale}`,
  });

  // doppioni da decidere
  for (const d of (dop ?? []).filter((x) => x.stato === "guardare")) voci.push({
    chiave: `doppione:${d.id}`, tipo: "doppione", titolo: d.titolo, contesto: `${d.spiegazione} ${d.righe.slice(0, 2).join(" · ")}`.trim(),
    gravita: "bassa", impattoEuro: null, impattoTesto: `${d.quanti} righe`, scadenza: null, responsabile: "Titolare", href: d.href,
    opzioni: [{ etichetta: d.proposta, conseguenza: "il totale per station torna; i dati si toccano solo dopo la tua conferma", href: d.href }, { etichetta: "Lascia così", conseguenza: "i dati restano come sono" }],
    impronta: `${d.quanti}|${d.righe.join(",")}`.slice(0, 500),
  });
  return { voci, nonLette, senzaDato };
}

/** Un risultato a metà si mostra, ma non si tiene in cache: un errore passeggero non deve durare un'ora. */
class Incompleta extends Error { constructor(public dati: Voci) { super("coda delle decisioni letta a metà"); } }
/** Si tiene però qualche minuto in memoria: una fonte che fallisce sempre non deve far rifare tutti i conti a ogni apertura. */
const MINUTI_INCOMPLETA = 3;
let incompleta: { chiave: string; fino: number; dati: Voci } | null = null;

export async function vociCoda(oggi = oggiRoma()): Promise<Voci> {
  const v = await versioneDati(), chiave = `${oggi}|${v}`;
  if (incompleta && incompleta.chiave === chiave && incompleta.fino > Date.now()) return incompleta.dati;
  try {
    const r = await unstable_cache(async () => { const x = await calcolaVoci(oggi); if (x.nonLette.length) throw new Incompleta(x); return x; }, ["coda", "5", oggi, v], { revalidate: CACHE_MAX_SECONDI, tags: ["semafori"] })();
    incompleta = null;
    return r;
  } catch (e) {
    if (!(e instanceof Incompleta)) throw e;
    incompleta = { chiave, fino: Date.now() + MINUTI_INCOMPLETA * 60_000, dati: e.dati };
    return e.dati;
  }
}

/** Le decisioni degli ultimi 120 giorni (servono 90 per imparare e 30 per i «non serve»). */
export async function decisioniRecenti(oggi = oggiRoma()): Promise<Decisione[]> {
  const da = new Date(Date.parse(`${oggi}T00:00:00Z`) - 120 * 864e5);
  const r = await db.decisioneCoda.findMany({ where: { creataIl: { gte: da } }, orderBy: { creataIl: "asc" } }).catch(() => []);
  return r.map((x) => ({ chiave: x.chiave, tipo: x.tipo, azione: x.azione as Decisione["azione"], motivo: x.motivo, finoAl: x.finoAl ? x.finoAl.toISOString().slice(0, 10) : null, impronta: x.impronta, creataIl: x.creataIl.toISOString() }));
}

export async function codaDecisioni(oggi = oggiRoma()) {
  const [{ voci, nonLette, senzaDato }, dec] = await Promise.all([vociCoda(oggi), decisioniRecenti(oggi)]);
  return { ...coda(voci, dec, oggi), totale: voci.length, nonLette, senzaDato };
}
export type CodaLetta = Awaited<ReturnType<typeof codaDecisioni>>;
