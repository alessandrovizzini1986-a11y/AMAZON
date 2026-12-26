import "server-only";
import { db } from "@/lib/db";
import { DS_FATTURATO, dsAmazon } from "@/domain/fatture/fatturato";

/**
 * Doppioni, doppi conteggi e righe che non si sommano ai totali per station (prompt «sito intelligente», fase 2).
 * Il sito trova e propone; non cancella e non corregge niente da solo: ogni proposta la approva e la fa il titolare.
 * Solo conteggi e somme fatti dal database; nelle righe solo codici e mesi, mai nomi.
 */
export type Trovato = {
  id: string; titolo: string; quanti: number;
  /** guardare = serve una decisione; gestito = il sito lo tratta già bene (lo dice e basta); ok = niente da segnalare */
  stato: "guardare" | "gestito" | "ok";
  spiegazione: string; proposta: string; href: string; righe: string[];
};

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const eur = (n: number) => `${Math.round(n).toLocaleString("it-IT", { useGrouping: "always" })} €`;
const prova = async <T,>(f: () => Promise<T>, vuoto: T): Promise<T> => { try { return await f(); } catch { return vuoto; } };

/** Chiave stabile di un doppione di cedolini (ControlloCaso, controllo DOPPIONE). */
export const chiaveDoppione = (c: { gruppo: string; station: string; mese: string; codici: string[] }) => `cedolini|${c.gruppo}|${c.station}|${c.mese}|${c.codici.join("+")}`;

export async function doppioni(): Promise<Trovato[]> {
  const [ced, versioni, flex, consSenzaDs, dsFatt, fornitori, q8Senza, segnati, tpUltimo] = await Promise.all([
    // stessa persona (codice fiscale) con più cedolini con importi nello stesso mese
    prova(() => db.$queryRaw<{ gruppo: string; station: string; mese: string; codici: string[] }[]>`
      select gruppo, station, "meseBusta" as mese, array_agg(codice order by codice) as codici from "BustaCedolino"
      where cf <> '' and "totCompetenze" is not null group by gruppo, cf, station, "meseBusta" having count(*) > 1 order by "meseBusta" desc`, []),
    // più versioni dello stesso tracking o Zucchetti nello stesso mese
    prova(() => db.$queryRaw<{ n: number }[]>`select count(*)::int as n from (select 1 from "PresenzeFile" where tipo <> 'FLEX_CSV' group by tipo, station, anno, mese having count(distinct "hashSha256") > 1) x`, []),
    // CSV Amazon dello stesso giorno caricati più volte
    prova(() => db.$queryRaw<{ n: number }[]>`select count(*)::int as n from (select 1 from "PresenzeFile" where tipo = 'FLEX_CSV' group by station, anno, mese, giorno having count(distinct "hashSha256") > 1) x`, []),
    // righe della contabilità Amazon senza DS: nel totale Amazon sì, nella tabella per DS no
    prova(() => db.$queryRaw<{ anno: number; mese: number; n: number; tot: number; tip: string[] }[]>`
      select anno, mese, count(*)::int as n, coalesce(sum(effettivo), 0)::float as tot, array_agg(distinct tipologia) as tip from "ConsuntivoRiga"
      where cdc = '5569' and ds = '' and fornitore not ilike '%agicom%' group by anno, mese having coalesce(sum(effettivo), 0) <> 0 order by anno desc, mese desc`, []),
    // DS scritte nelle fatture
    prova(() => db.amazonInvoiceLine.groupBy({ by: ["ds"], _count: { _all: true } }), []),
    // fornitori con lo stesso nome a meno di punteggiatura e forma societaria
    prova(() => db.$queryRaw<{ k: string; nomi: string[] }[]>`
      with f as (select distinct fornitore from "ConsuntivoRiga" where fornitore <> ''),
      n as (select fornitore, trim(regexp_replace(regexp_replace(regexp_replace(upper(fornitore), '[^A-Z0-9 ]', ' ', 'g'), '\\s+(S\\s*P\\s*A|S\\s*R\\s*L\\s*S?|S\\s*N\\s*C|S\\s*A\\s*S|SOCIETA PER AZIONI|UNIPERSONALE)(\\s|$)', ' ', 'g'), '\\s+', ' ', 'g')) as k from f)
      select k, array_agg(fornitore order by fornitore) as nomi from n group by k having count(*) > 1`, []),
    prova(() => db.q8Transazione.count({ where: { OR: [{ station: null }, { station: "" }] } }), 0),
    prova(() => db.controlloCaso.findMany({ where: { controllo: "DOPPIONE" }, select: { chiave: true, nota: true } }), []),
    prova(() => db.telepassRun.findFirst({ orderBy: [{ anno: "desc" }, { mese: "desc" }, { eseguitoIl: "desc" }], select: { anno: true, mese: true, nonMappati: true, ricondotti: true } }), null),
  ]);
  const out: Trovato[] = [];
  // casi segnati dal titolare («da verificare»: i dati non si toccano finché non conferma), in ControlloCaso
  const nota = new Map(segnati.map((x) => [x.chiave, x.nota ?? ""]));

  const sic = ced.filter((c) => c.gruppo === "SIC"), stdDoppi = ced.filter((c) => c.gruppo === "STD");
  out.push({ id: "cedolini-sic", titolo: "Stessa persona SIC con più cedolini nello stesso mese", quanti: sic.length, stato: sic.length ? "guardare" : "ok",
    spiegazione: "Un dipendente diretto ha di solito un cedolino al mese. Due cedolini con codici busta diversi vogliono dire un'uscita e una riassunzione nel mese, oppure un doppione nel PDF.",
    proposta: "Se è un'uscita con riassunzione va bene: nel recap quel mese conta due volte, e lo si lascia così. Se è un doppione, va ricaricato il PDF del mese senza la copia.",
    href: "/personale-buste/archivio", righe: sic.map((c) => { const n = nota.get(chiaveDoppione(c)); return `${nomeMese(c.mese)} · ${c.station} · codici ${c.codici.join(" e ")}${n ? ` — ${n}` : ""}`; }) });
  out.push({ id: "cedolini-std", titolo: "Stesso somministrato con più cedolini nello stesso mese", quanti: stdDoppi.length, stato: stdDoppi.length ? "gestito" : "ok",
    spiegazione: "Un somministrato con due contratti nel mese ha due cedolini dell'agenzia: è normale.", proposta: "Niente da fare: il recap lo dice già («Uno stesso somministrato con due contratti nel mese ha due cedolini»).",
    href: "/personale-buste/archivio", righe: stdDoppi.map((c) => `${nomeMese(c.mese)} · ${c.station} · codici ${c.codici.join(" e ")}`) });
  out.push({ id: "tracking-versioni", titolo: "Più versioni dello stesso tracking o Zucchetti nel mese", quanti: versioni[0]?.n ?? 0, stato: (versioni[0]?.n ?? 0) ? "gestito" : "ok",
    spiegazione: "Le station mandano il tracking più volte nel mese: ogni invio è un file nuovo.", proposta: "Niente da fare: Presenze Amazon usa una sola versione per station e mese (quella compilata più avanti) e lo scrive negli avvisi.",
    href: "/presenze/archivio", righe: [] });
  out.push({ id: "csv-amazon", titolo: "CSV Amazon dello stesso giorno caricati più volte", quanti: flex[0]?.n ?? 0, stato: (flex[0]?.n ?? 0) ? "gestito" : "ok",
    spiegazione: "Lo stesso giorno scaricato due volte dal portale.", proposta: "Niente da fare: le righe uguali (station, driver, giorno) si contano una volta sola.",
    href: "/presenze/archivio", righe: [] });
  out.push({ id: "consuntivo-senza-ds", titolo: "Righe della contabilità Amazon senza DS", quanti: consSenzaDs.reduce((a, c) => a + c.n, 0), stato: consSenzaDs.length ? "gestito" : "ok",
    spiegazione: "Sono nel consuntivo Amazon ma non in nessuna DS. Agicom non c'è: si divide già sulle 7 station.",
    proposta: "Decisione del titolare (15/12/2026): restano «non attribuito», visibili in «Quanto ci resta», senza assegnarle d'ufficio a una DS.",
    href: "/conto-economico#non-attribuito", righe: consSenzaDs.map((c) => `${nomeMese(`${c.anno}-${String(c.mese).padStart(2, "0")}`)} · ${c.n} ${c.n === 1 ? "riga" : "righe"} · ${eur(c.tot)} · ${c.tip.filter(Boolean).join(", ") || "senza tipologia"}`) });
  const dsFuori = dsFatt.filter((d) => !DS_FATTURATO.includes(d.ds));
  out.push({ id: "fatture-ds", titolo: "Fatture con una DS fuori dalle 7", quanti: dsFuori.reduce((a, d) => a + d._count._all, 0), stato: dsFuori.length ? (dsFuori.every((d) => DS_FATTURATO.includes(dsAmazon(d.ds))) ? "gestito" : "guardare") : "ok",
    spiegazione: "Righe di fattura con una DS diversa dalle 7.", proposta: dsFuori.every((d) => DS_FATTURATO.includes(dsAmazon(d.ds))) ? "Niente da fare: sono DS accorpate (DLZ3 in DLZ2, DVN5 e DVN6 in DVN1, detto dal titolare)." : "Dimmi in quale DS vanno le righe con una DS sconosciuta.",
    href: "/fatture-amazon/registro", righe: dsFuori.map((d) => `${d.ds} → ${DS_FATTURATO.includes(dsAmazon(d.ds)) ? dsAmazon(d.ds) : "?"} · ${d._count._all} righe`) });
  out.push({ id: "fornitori", titolo: "Fornitori scritti in modi diversi", quanti: fornitori.length, stato: fornitori.length ? "guardare" : "ok",
    spiegazione: "Lo stesso fornitore con punteggiatura o forma societaria diversa («S.p.A.», «SPA») si conta come due fornitori nell'elenco per fornitore.",
    proposta: "Dimmi se sono lo stesso fornitore: si uniscono nell'elenco, senza toccare il consuntivo.", href: "/costi/consuntivo#fornitori", righe: fornitori.map((f) => f.nomi.join(" = ")) });
  out.push({ id: "q8-senza-station", titolo: "Rifornimenti Q8 senza station", quanti: q8Senza, stato: q8Senza ? "guardare" : "ok",
    spiegazione: "Rifornimenti con una carta che il censimento delle fuel card non conosce: nel totale sì, in nessuna station.", proposta: "Aggiungi la carta in Fuel card e Telepass e rielabora il mese.", href: "/carburante-telepass/anagrafiche", righe: [] });
  out.push({ id: "telepass-non-mappati", titolo: `Dispositivi Telepass senza station${tpUltimo ? ` (${nomeMese(`${tpUltimo.anno}-${String(tpUltimo.mese).padStart(2, "0")}`)})` : ""}`, quanti: tpUltimo?.nonMappati || tpUltimo?.ricondotti || 0, stato: tpUltimo?.nonMappati ? "guardare" : tpUltimo?.ricondotti ? "gestito" : "ok",
    spiegazione: `Nell'ultima elaborazione: ${tpUltimo?.nonMappati ?? 0} dispositivi senza station, ${tpUltimo?.ricondotti ?? 0} ricondotti a una station standard.`, proposta: tpUltimo?.nonMappati ? "Aggiungi i dispositivi in Fuel card e Telepass e rielabora il mese." : "Niente da fare.",
    href: "/carburante-telepass/telepass", righe: [] });
  return out;
}
