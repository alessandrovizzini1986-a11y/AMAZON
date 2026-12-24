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
import { NOME_TIPO, SOGLIE_CARICO } from "@/domain/carico";
import { coda, controlliDellaCoda, idControllo, unaVocePerBuco, type Decisione, type Gravita, type Opzione, type VoceCoda } from "@/domain/coda";
import type { Semaforo } from "@/domain/semafori";

/**
 * Le voci della coda delle decisioni (regole in src/domain/coda.ts), prese da quello che il sito sa già: semafori dei
 * Controlli, punti ciechi del registro, eccezioni dei totali, anomalie per rotta, persone per le rotte, carico delle scadenze
 * e doppioni. Niente conti nuovi: ogni numero è quello della pagina a cui la voce porta. In cache finché non cambiano i dati;
 * le decisioni del titolare si leggono a ogni apertura (tabella piccola).
 */
const prova = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };
const eur = (x: number) => `${Math.round(x).toLocaleString("it-IT")} €`;
const n = (x: number) => x.toLocaleString("it-IT");
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

/** Chi se ne occupa, per gruppo del controllo: solo ruoli (i nomi stanno in configurazione, regola del titolare). */
const RUOLO_GRUPPO: Record<string, string> = { "Buste paga": "Titolare con l'ufficio paghe", Mezzi: "Responsabile flotta", Persone: "Ufficio personale", Documenti: "Referente Compliance", Amazon: "Titolare", Dati: "Titolare" };

/** Le scelte possibili per i controlli più importanti, con la conseguenza di ognuna. Gli altri hanno le scelte generiche. */
const OPZIONI_SEMAFORO: Record<string, (s: Semaforo) => Opzione[]> = {
  forfait: (s) => [
    { etichetta: "Chiedi all'ufficio paghe di recuperare", conseguenza: `${s.impattoEuro ? `fino a ${eur(s.impattoEuro)} ` : ""}tornano nelle prossime buste; i casi recuperati li segni gestiti`, href: s.href },
    { etichetta: "Lascia così (pagati per scelta)", conseguenza: "segna i casi gestiti con il motivo: escono dal conto e non tornano" },
  ],
  assenze: (s) => [
    { etichetta: "Chiedi la trattenuta all'ufficio paghe", conseguenza: `${s.impattoEuro ? `≈ ${eur(s.impattoEuro)} ` : ""}trattenuti nella prossima busta`, href: s.href },
    { etichetta: "Verifica in calendario prima", conseguenza: "se l'assenza era giustificata segni il caso gestito con la nota" },
  ],
  notti: (s) => [
    { etichetta: "Guarda le notti e giustificale o conferma", conseguenza: "le confermate restano nel registro del furgone e della persona", href: s.href },
    { etichetta: "Lascia da verificare", conseguenza: "restano nel conto e il controllo della sera continua ad avvisare" },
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
  compliance: (s) => [{ etichetta: "Carica i documenti scaduti sul portale", conseguenza: "Amazon vede la station in regola", href: s.href }, { etichetta: "Aspetta", conseguenza: "il documento resta scaduto sul portale Amazon" }],
  "presenze-mese": (s) => [{ etichetta: "Salva il tracking che manca", conseguenza: "costo per rotta e confronto con le buste del mese si chiudono", href: s.href }, { etichetta: "Aspetta", conseguenza: "il mese resta stimato e i controlli sulle buste non si fanno" }],
  rolexf: (s) => [{ etichetta: "Pianifica ROL ed ex festività con le station", conseguenza: "le ore godute entro il 31/03 non si pagano", href: s.href }, { etichetta: "Lascia scadere", conseguenza: "le ore non godute si pagano in busta" }],
};
const opzioniGeneriche = (s: Semaforo): Opzione[] => [
  { etichetta: "Apri i casi e decidi uno per uno", conseguenza: "quelli a posto li segni gestiti: escono dal conto", href: s.href },
  { etichetta: "Lascia così", conseguenza: "il controllo resta acceso in Cosa non torna" },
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
      gravita, impattoEuro: s.impattoEuro ?? null, impattoTesto: s.impattoEuro ? `${eur(s.impattoEuro)} in gioco` : `${n(s.casi)} casi`,
      scadenza: base === "rolexf" ? `${Number(oggi.slice(0, 4)) + (oggi.slice(5, 7) > "03" ? 1 : 0)}-03-31` : base === "presenze-mese" ? `${oggi.slice(0, 7)}-05` : null,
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
  const nonLette = ([["i controlli", sem], ["i dati che mancano", reg?.nonLetti.length ? null : reg], ["i totali tra le pagine", tot], ["le anomalie per rotta", ano], ["le persone per le rotte", fab?.stdLetto ? fab : null], ["il carico delle scadenze", car], ["i doppioni", dop]] as const).filter(([, x]) => x === null).map(([nome]) => nome);

  // un controllo e un dato del registro che dicono lo stesso buco fanno una voce sola (regola in src/domain/coda.ts)
  const tuttiBuchi = reg ? puntiCiechi(reg.righe).flatMap((r) => Object.entries(r.celle).filter(([, c]) => c.stato === "mancante").map(([mese, c]) => ({ dominio: r.dominio, st: r.station, mese, c }))) : [];
  const { aperti, senzaDato } = controlliDellaCoda(sem?.s ?? []);
  const { controlli, buchi } = unaVocePerBuco(aperti, tuttiBuchi);
  const voci: VoceCoda[] = daSemafori(controlli, oggi);

  // punti ciechi: una voce per dato, con le station e i mesi che mancano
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
      const cosa = mai ? `Il sito non l'ha mai ricevuto per ${stazioni.join(", ")}.` : d.tipo === "giorno" && !d.scadenza ? `${note.join(". ")}.` : `Mancano ${mesi.map(nomeMese).join(", ")}${dove ? ` per ${stazioni.join(", ")}` : ""}.`;
      voci.push({
        chiave: `ciechi:${id}`, tipo: "ciechi", titolo: `${d.nome}: ${d.tipo === "giorno" && !d.scadenza && !mai ? "in ritardo" : "manca"}${dove}`,
        contesto: `${cosa} Senza questo dato restano bloccati o stimati: ${d.blocca.join(", ")}.`,
        gravita: mai ? "bassa" : "media", impattoEuro: null, impattoTesto: d.tipo === "giorno" && !d.scadenza ? (dove ? `${stazioni.length} station in ritardo` : "in ritardo") : `${mesi.length} ${mesi.length === 1 ? "mese" : "mesi"}${stazioni.length > 1 ? ` in ${stazioni.length} station` : ""}`, scadenza: scad,
        responsabile: reg.responsabili[id] ?? d.ruolo, href: "/caricamenti?sezione=registro#punti-ciechi",
        opzioni: [{ etichetta: "Carica il dato", conseguenza: `i conti di ${d.blocca[0] ?? "quel mese"} diventano definitivi`, href: hrefBuco(id, mesi[0]) }, { etichetta: "Lascia stimato", conseguenza: "i numeri di quei mesi restano provvisori (≈) e il punto cieco resta rosso" }],
        impronta: xs.map((x) => `${x.st}${x.mese}`).sort().join(","),
      });
    }
  }

  // eccezioni dei totali: una voce sola, con le prime tre
  const ecc = tot ? eccezioni(tot) : [];
  if (ecc.length) voci.push({
    chiave: "raccordo", tipo: "raccordo", titolo: "Totali tra le pagine con eccezioni",
    contesto: `${ecc.slice(0, 3).map((e) => `${e.quanti} ${e.testo} (${e.blocco})`).join(" · ")}${ecc.length > 3 ? ` e altre ${ecc.length - 3}` : ""}.`,
    gravita: "bassa", impattoEuro: null, impattoTesto: `${ecc.reduce((a, e) => a + e.quanti, 0)} righe`, scadenza: null, responsabile: "Ufficio personale",
    href: "/controlli/totali#eccezioni", opzioni: [{ etichetta: ecc[0].azione, conseguenza: "i totali delle pagine tornano con il riferimento", href: ecc[0].href }, { etichetta: "Lascia così", conseguenza: "le pagine continuano a dare totali diversi, con la differenza spiegata" }],
    impronta: ecc.map((e) => `${e.testo}${e.quanti}`).sort().join(","),
  });

  // anomalie dell'ultimo mese completo: una voce per anomalia
  const ultimo = ano?.mesi.at(-1);
  for (const a of ultimo ? ano!.perMese[ultimo] : []) voci.push({
    chiave: `anomalia:${a.ds}:${a.mese}:${a.metrica}`, tipo: "anomalia", titolo: `${a.ds}, ${nomeMese(a.mese)}: ${NOME_METRICA[a.metrica].toLowerCase()} fuori norma`,
    contesto: a.perche, gravita: "media", impattoEuro: a.impattoMese || null, impattoTesto: `≈ ${eur(a.impattoMese)} nel mese rispetto alla storia della DS`,
    scadenza: null, responsabile: "Titolare", href: "/controlli/anomalie#ultimo",
    opzioni: [{ etichetta: "Apri «Quanto ci resta» di quella DS", conseguenza: "vedi le voci di costo e le rotte del mese", href: `/conto-economico?mese=${a.mese}&ds=${a.ds}` }, { etichetta: "È un caso noto", conseguenza: "segna «non serve» con il motivo: la voce torna solo se i numeri cambiano" }],
    impronta: `${Math.round(a.valore)}`,
  });

  // persone per le rotte: allarmi per DS e una voce per i rinnovi STD che servono
  const collo = car?.righe.filter((r) => r.collo) ?? [];
  const colloStd = collo.filter((r) => r.perTipo.std >= r.totale / 2);
  for (const d of fab?.ds ?? []) {
    const r = d.righe.find((x) => x.allarme);
    if (!r) continue;
    voci.push({
      chiave: `fabbisogno:${d.ds}`, tipo: "fabbisogno", titolo: `${d.ds}: mancano ${r.mancanoConRinnovi} persone dalla settimana del ${gma(r.settimana)}`,
      contesto: `Rotte previste ${n(r.rotte)}, servono ${n(r.necessari)} persone, disponibili ${n(r.disponibili)} anche rinnovando tutti gli STD in scadenza (soglia d'allarme ${d.soglia}).`,
      gravita: "alta", impattoEuro: null, impattoTesto: `${r.mancanoConRinnovi} persone`, scadenza: r.settimana, responsabile: "Titolare con le operations", href: "/personale-fabbisogno",
      opzioni: [...r.leve.map((l) => ({ etichetta: l.leva, conseguenza: `${l.persone} persone${l.costoMese ? `, ≈ ${eur(l.costoMese)} al mese` : ""}. ${l.nota}` })), { etichetta: "Non fare niente", conseguenza: `dalla settimana del ${gma(r.settimana)} le rotte previste non sono coperte` }],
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
      chiave: "rinnovi-std", tipo: "rinnovi", titolo: `Rinnovi STD che servono per le rotte previste: almeno ${tot}`,
      contesto: `${rinnovi.map((x) => `${x.ds} ${x.servono} dei ${x.scadono} in scadenza (il primo dal ${gma(x.dal)})`).join(" · ")}.${colloStd.length ? ` La settimana del ${gma(colloStd[0].settimana)} è un collo di bottiglia: finiscono insieme ${colloStd[0].perTipo.std} contratti STD.` : ""}`,
      gravita: "media", impattoEuro: null, impattoTesto: `${tot} persone`, scadenza: prima, responsabile: "Ufficio personale con l'agenzia", href: "/personale-fabbisogno",
      opzioni: [{ etichetta: "Rinnova almeno questi", conseguenza: "le rotte previste sono coperte con le persone di oggi" }, { etichetta: "Rinnova meno", conseguenza: "mancano persone per le rotte previste dalla settimana indicata" }],
      impronta: rinnovi.map((x) => `${x.ds}${x.servono}`).join(","),
    });
  }
  // colli di bottiglia che non sono già detti dai rinnovi STD
  for (const r of collo.filter((x) => !colloStd.includes(x))) voci.push({
    chiave: `carico:${r.settimana}`, tipo: "carico", titolo: `Settimana del ${gma(r.settimana)}: ${r.totale} scadenze insieme`,
    contesto: Object.entries(r.perTipo).filter(([, v]) => v > 0).map(([t, v]) => `${v} ${NOME_TIPO[t as keyof typeof NOME_TIPO].toLowerCase()}`).join(" · ") + ` (collo di bottiglia: almeno ${SOGLIE_CARICO.minimo} e ${SOGLIE_CARICO.fattore} volte la media).`,
    gravita: "media", impattoEuro: null, impattoTesto: `${r.totale} scadenze`, scadenza: r.settimana, responsabile: "Titolare", href: "/home#carico",
    opzioni: [{ etichetta: "Anticipa una parte", conseguenza: "la settimana si alleggerisce e niente scade per mancanza di tempo" }, { etichetta: "Lascia com'è", conseguenza: "tutte le scadenze cadono nella stessa settimana" }],
    impronta: `${r.totale}`,
  });

  // doppioni da decidere
  for (const d of (dop ?? []).filter((x) => x.stato === "guardare")) voci.push({
    chiave: `doppione:${d.id}`, tipo: "doppione", titolo: d.titolo, contesto: `${d.spiegazione} ${d.righe.slice(0, 2).join(" · ")}`.trim(),
    gravita: "bassa", impattoEuro: null, impattoTesto: `${d.quanti} righe`, scadenza: null, responsabile: "Titolare", href: d.href,
    opzioni: [{ etichetta: d.proposta, conseguenza: "il totale per station torna; i dati si toccano solo dopo la tua conferma", href: d.href }, { etichetta: "Lascia da verificare", conseguenza: "i dati restano come sono" }],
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
    const r = await unstable_cache(async () => { const x = await calcolaVoci(oggi); if (x.nonLette.length) throw new Incompleta(x); return x; }, ["coda", "4", oggi, v], { revalidate: CACHE_MAX_SECONDI, tags: ["semafori"] })();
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
