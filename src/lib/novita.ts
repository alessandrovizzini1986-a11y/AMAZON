import "server-only";
import { db } from "@/lib/db";
import { casiComparsi, CONTROLLI_CASO, type ControlloCaso } from "@/domain/casi";

export type Novita = { giorno: string; testo: string; href: string; tipo: "controllo" | "file"; /** solo per le notti a casa: serve a non ripetere quelle già scritte altrove nella stessa pagina */ targa?: string };
const giornoIt = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const prova = async <T,>(f: () => Promise<T>, vuoto: T): Promise<T> => { try { return await f(); } catch { return vuoto; } };

/**
 * Cosa è cambiato negli ultimi giorni: casi nuovi dei controlli, furgoni a casa, file caricati.
 * Non conserva niente di suo: legge le date che ogni sezione salva già (regola "il sito è collegato").
 */
export async function novita(giorni = 3): Promise<Novita[]> {
  const da = new Date(Date.now() - giorni * 864e5), daGiorno = giornoIt(da);
  const [casi, notti, forecast, fatture, q8, telepass, consuntivo, std, presenze] = await Promise.all([
    prova(() => db.controlloCaso.findMany(), []),
    prova(() => db.notteFuoriBase.findMany({ where: { giorno: { gte: daGiorno } }, select: { giorno: true, targa: true, persona: true, stato: true } }), []),
    prova(() => db.forecastFile.findMany({ where: { caricatoIl: { gte: da } }, select: { caricatoIl: true } }), []),
    prova(() => db.amazonInvoice.findMany({ where: { createdAt: { gte: da } }, select: { createdAt: true } }), []),
    prova(() => db.q8Run.findMany({ where: { eseguitoIl: { gte: da } }, select: { eseguitoIl: true, anno: true, mese: true } }), []),
    prova(() => db.telepassRun.findMany({ where: { eseguitoIl: { gte: da } }, select: { eseguitoIl: true, anno: true, mese: true } }), []),
    prova(() => db.consuntivoRiga.groupBy({ by: ["anno", "mese"], where: { caricatoIl: { gte: da } }, _max: { caricatoIl: true } }), []),
    prova(() => db.stdContratto.groupBy({ by: ["versione"], where: { caricatoIl: { gte: da } }, _max: { caricatoIl: true } }), []),
    prova(() => db.presenzeFile.findMany({ where: { caricatoIl: { gte: da } }, select: { caricatoIl: true } }), []),
  ]);
  const n: Novita[] = [];
  const conta = <T,>(xs: T[], giorno: (x: T) => string) => { const m = new Map<string, number>(); for (const x of xs) m.set(giorno(x), (m.get(giorno(x)) ?? 0) + 1); return [...m]; };
  const nuovi = casiComparsi(casi, da);
  // ogni caso nuovo porta alla vista del controllo che lo ha trovato, come nei semafori; senza anno la pagina apre
  // l'anno dell'ultima busta in archivio (a gennaio i casi nuovi sono ancora delle buste dell'anno prima)
  const b = "/personale-buste/controlli?station=tutte&vista=";
  const hrefCaso: Record<ControlloCaso, string> = { FORFAIT: `${b}forfait`, ASSENZE: `${b}assenze`, NETTO: `${b}anomalie`, CESSATI: `${b}anomalie`, TRASFERTE: `${b}anomalie`, CARENZA: `${b}carenza`, MALATTIA_LAVORATA: `${b}malattia`, COMPLIANCE: "/compliance?vista=SCADENZE", DNR: "/costo-pacco/driver#non-ricevuti", TARIFFE: "/fatture-amazon/contestare", TARIFFA_NUOVA: "/fatture-amazon/tariffe", AUMENTO: "/fatture-amazon/tariffe#aumento", TESSERA: "/carburante-telepass/tessere", CONTESTA: "/fatture-amazon/contestare#segnate", PENALE_GLS: "/costi/gls/mandati/contesta" };
  for (const c of Object.keys(CONTROLLI_CASO) as ControlloCaso[]) for (const [g, q] of conta(nuovi.filter((x) => x.controllo === c), (x) => giornoIt(new Date(x.vistoIl!))))
    n.push({ giorno: g, tipo: "controllo", testo: `${CONTROLLI_CASO[c]}: ${q} ${q === 1 ? "caso nuovo" : "casi nuovi"}`, href: hrefCaso[c] });
  // in rosso solo le notti ancora da verificare: quelle giustificate o confermate sono già chiuse
  for (const x of notti) n.push({ giorno: x.giorno, tipo: x.stato === "DA_VERIFICARE" ? "controllo" : "file", testo: `Furgone ${x.targa} la notte a casa di ${x.persona}${x.stato === "GIUSTIFICATO" ? " (giustificata)" : x.stato === "CONFERMATO" ? " (confermata)" : ""}`, href: `/telematica/furgoni-casa?giorno=${x.giorno}`, targa: x.targa });
  for (const [g, q] of conta(forecast, (x) => giornoIt(x.caricatoIl))) n.push({ giorno: g, tipo: "file", testo: `Forecast caricato${q > 1 ? ` (${q} file)` : ""}`, href: "/fatture-amazon/forecast" });
  for (const [g, q] of conta(fatture, (x) => giornoIt(x.createdAt))) n.push({ giorno: g, tipo: "file", testo: `${q} ${q === 1 ? "fattura Amazon importata" : "fatture Amazon importate"}`, href: "/fatture-amazon/registro" });
  const mese = (a: number, m: number) => `${String(m).padStart(2, "0")}/${a}`;
  for (const x of q8) n.push({ giorno: giornoIt(x.eseguitoIl), tipo: "file", testo: `Carburante Q8 di ${mese(x.anno, x.mese)} elaborato`, href: "/carburante-telepass/q8" });
  for (const x of telepass) n.push({ giorno: giornoIt(x.eseguitoIl), tipo: "file", testo: `Telepass di ${mese(x.anno, x.mese)} elaborato`, href: "/carburante-telepass/telepass" });
  for (const [g, q] of conta(consuntivo.filter((x) => x._max.caricatoIl), (x) => giornoIt(x._max.caricatoIl!))) n.push({ giorno: g, tipo: "file", testo: `Dati della contabilità caricati (${q} ${q === 1 ? "mese" : "mesi"})`, href: "/fatture-amazon/rimborsi/consuntivo" });
  for (const x of std) if (x._max.caricatoIl) n.push({ giorno: giornoIt(x._max.caricatoIl), tipo: "file", testo: `File dei somministrati al ${x.versione.split("-").reverse().join("/")} caricato`, href: "/personale-buste?scheda=organico#std" });
  for (const [g, q] of conta(presenze, (x) => giornoIt(x.caricatoIl))) n.push({ giorno: g, tipo: "file", testo: `${q} file di presenze caricati`, href: "/presenze/archivio" });
  // dal più recente; a parità di giorno prima i controlli
  const visti = new Set<string>();
  return n.filter((x) => { const k = `${x.giorno}|${x.testo}`; if (visti.has(k)) return false; visti.add(k); return true; }).sort((a, b) => b.giorno.localeCompare(a.giorno) || a.tipo.localeCompare(b.tipo));
}
