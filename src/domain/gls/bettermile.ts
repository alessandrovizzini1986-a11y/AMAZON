import { LETTORE_BM } from "./bettermileLettore";

/**
 * Il giro di Bettermile, il portale dove GLS segue i giri in corso (titolare 30/12/2026, prompt in docs/gls/PROMPT_zone_e_bettermile.md).
 * Come quelli di Amazon e Q8: un preferito premuto sulla pagina del portale, dove si è già entrati, fa da ponte verso la finestra
 * del sito (`/giro-bettermile`). **I numeri ufficiali restano i mandati**: da qui vengono solo il provvisorio di oggi, per il
 * widget, e dove e quando si sono fermati i giri dei giorni passati, per la mappa delle zone.
 *
 * Il preferito chiede i dati alle API del portale con il lettore di `bettermileLettore.ts` (versione 2; la 1 cambiava pagina a ogni
 * giro). Il token si usa solo lì dentro: non arriva alla finestra del sito, non si salva e non si mostra. Nomi, telefoni,
 * indirizzi, note, IMEI e account si perdono già nel lettore.
 */
export const PORTALE_BM = "https://backoffice.bettermile.com";
export const DATI_BM = "https://bobby.gls-ecl.com";
export const PAGINA_GIRO_BM = "/giro-bettermile";
export const NOME_PREFERITO_BM = "FleetDSP – Giri GLS";
export const VERSIONE_PREFERITO_BM = 2;
/** Da questa versione il preferito legge dalle API: due giri insieme, senza cambiare pagina. */
export const VERSIONE_API_BM = 2;
/** La pagina del portale su cui stare. Il preferito la cambia solo se l'accesso è scaduto, perché il portale lo rinnovi da sé. */
export const PAGINE_BM = "#/subcontractor/gls-it/E3/statistics/";

export type RichiestaBm = { cosa: "oggi" | "giorno"; giorno: string } | { cosa: "giro"; tourId: string };
export type RispostaBm = { tipo: "risposta"; id: number; status: number; body?: unknown; /** i nomi dei campi visti (mai i valori), per capire una risposta che non si legge */ campi?: string[]; /** il portale ha cambiato giorno da solo: quello chiesto non c'è più */ altroGiorno?: string; blocco?: "login"; /** il portale non accetta altre letture per ora */ rifiuto?: boolean; errore?: string };
export type MessaggioBm = { tipo: "ciao"; versione: number } | RispostaBm;

const eGiorno = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
type Ogg = Record<string, unknown>;
const ogg = (x: unknown): x is Ogg => !!x && typeof x === "object" && !Array.isArray(x);
const numero = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);

/** «E30201» → 201. Gli altri depositi non si indovinano. */
export function pdaDaGiro(x: unknown): number | null {
  const m = /^E3(\d{1,6})$/.exec(String(x ?? "").trim());
  const n = m ? Number(m[1]) : 0;
  return n > 0 ? n : null;
}

/** Consegne o ritiri di un giro. */
export type Conta = { tot: number; ok: number; ko: number };
export type GiroInElenco = { pda: number; tourId: string; /** i conti, se l'elenco li porta */ conti: { consegne: Conta; ritiri: Conta } | null };
const VUOTA: Conta = { tot: 0, ok: 0, ko: 0 };

/** `jobStatistics`: [{ type, done, successful, total }]. Null se non è scritto così: allora il giro si apre. */
export function contiDi(x: unknown): { consegne: Conta; ritiri: Conta } | null {
  if (!Array.isArray(x) || !x.length) return null;
  const di = (tipo: string): Conta | null => {
    const s = x.filter(ogg).find((y) => y.type === tipo);
    if (!s) return VUOTA;
    const tot = numero(s.total), fatte = numero(s.done), ok = numero(s.successful);
    return tot === null || fatte === null || ok === null || ok > fatte || fatte > tot ? null : { tot, ok, ko: fatte - ok };
  };
  const consegne = di("DELIVERY"), ritiri = di("PICKUP");
  return consegne && ritiri && x.some((y) => ogg(y) && (y.type === "DELIVERY" || y.type === "PICKUP")) ? { consegne, ritiri } : null;
}

/** I giri di un elenco, dovunque siano nella risposta. Null = la risposta non è un elenco che so leggere; [] = nessun giro. */
export function elencoGiri(body: unknown): GiroInElenco[] | null {
  const trovati = new Map<number, GiroInElenco>();
  let liste = 0;
  const cerca = (x: unknown, giu: number) => {
    if (giu > 6) return;
    if (Array.isArray(x)) { liste++; x.forEach((y) => cerca(y, giu + 1)); return; }
    if (!ogg(x)) return;
    const pda = pdaDaGiro(x.tourNumber ?? x.tourName ?? (ogg(x.tourStatisticEventApi) ? x.tourStatisticEventApi.tourNumber : null)), tourId = x.tourId ?? x.id;
    if (pda !== null && typeof tourId === "string" && ID.test(tourId)) {
      const st = x.jobStatistics ?? Object.values(x).find((v) => contiDi(v) !== null);
      if (!trovati.has(pda)) trovati.set(pda, { pda, tourId, conti: contiDi(st) });
      return;
    }
    Object.values(x).forEach((y) => cerca(y, giu + 1));
  };
  cerca(body, 0);
  if (trovati.size) return [...trovati.values()].sort((a, b) => a.pda - b.pda);
  // un elenco vuoto è un giorno senza giri; un elenco pieno di cose che non riconosco no
  return liste === 1 && ((Array.isArray(body) && !body.length) || (ogg(body) && Object.values(body).some((v) => Array.isArray(v) && !v.length))) ? [] : null;
}
const ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

/** Una riga dentro una fermata: numero come nelle stampe di GLS, consegna o ritiro, riuscita o no (vuoto = senza esito), privato o azienda. */
export type LavoroBm = [numero: string, tipo: "C" | "R", esito: "S" | "N" | "", chi: "P" | "A" | ""];
export type FermataBm = [lat: number, lon: number, cap: string, /** minuti dall'inizio del giorno, ora di Roma */ minuto: number | null, sosta: number | null, lavori: LavoroBm[]];
export type GiroBm = { pda: number; consegne: Conta; ritiri: Conta; primo: number | null; ultimo: number | null; fermate: FermataBm[] };

const ORA = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
/** Un orario del portale (UTC) in minuti di Roma, solo se cade nel giorno del giro. */
function minutoDi(x: unknown, giorno: string): number | null {
  const d = typeof x === "string" ? new Date(x) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  const [g, h] = ORA.format(d).split(" ");
  return g === giorno ? Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)) : null;
}
const q4 = (x: number) => Math.round(x * 1e4) / 1e4;
/** Il punto di un indirizzo, a quattro decimali (circa dieci metri). Fuori dall'Emilia-Romagna e dintorni è un errore: non si usa. */
function punto(a: unknown): { lat: number; lon: number; cap: string } | null {
  if (!ogg(a) || !Array.isArray(a.coordinates)) return null;
  const c = a.coordinates.filter(ogg).find((x) => numero(x.lat) !== null && numero(x.lon) !== null);
  const lat = numero(c?.lat), lon = numero(c?.lon);
  return lat !== null && lon !== null && lat > 43 && lat < 46 && lon > 9 && lon < 13.5 ? { lat: q4(lat), lon: q4(lon), cap: /^\d{5}$/.test(String(a.postalCode ?? "")) ? String(a.postalCode) : "" } : null;
}

/** Il dettaglio di un giro. Null se non è quello del palmare chiesto o se non lo so leggere. */
export function leggiGiro(body: unknown, pda: number, giorno: string): GiroBm | null {
  if (!ogg(body) || pdaDaGiro(body.tourName ?? body.tourNumber) !== pda || !Array.isArray(body.jobs)) return null;
  type Lav = { l: LavoroBm; p: ReturnType<typeof punto>; m: number | null };
  const lavori = new Map<string, Lav>();
  for (const j of body.jobs.filter(ogg)) {
    const tipo = j.type === "DELIVERY" ? "C" : j.type === "PICKUP" ? "R" : null, num = String(j.externalId ?? "").trim(), id = String(j.internalId ?? num);
    if (!tipo || !/^[A-Z0-9]{8,20}$/i.test(num) || lavori.has(id)) continue;
    const esito = j.outcome === "SUCCESS" ? "S" : j.outcome === "UNSUCCESSFUL" ? "N" : "";
    lavori.set(id, { l: [num.toUpperCase(), tipo, esito, j.businessType === "PRIVATE" ? "P" : j.businessType === "BUSINESS" ? "A" : ""], p: punto(j.navigationAddress) ?? punto(j.address), m: esito ? minutoDi(j.latestStatusChangeTimestamp, giorno) : null });
  }
  const conta = (t: "C" | "R"): Conta => { const x = [...lavori.values()].filter((y) => y.l[1] === t); return { tot: x.length, ok: x.filter((y) => y.l[2] === "S").length, ko: x.filter((y) => y.l[2] === "N").length }; };
  const fermate: FermataBm[] = [], messi = new Set<string>();
  const metti = (ids: string[], p0: ReturnType<typeof punto>, m0: number | null, sosta: number | null) => {
    const suoi = ids.filter((i) => lavori.has(i) && !messi.has(i)), p = p0 ?? suoi.map((i) => lavori.get(i)!.p).find(Boolean);
    if (!suoi.length || !p) return; // senza un punto la riga resta nei conti ma non nella mappa
    suoi.forEach((i) => messi.add(i));
    const ore = suoi.flatMap((i) => lavori.get(i)!.m ?? []);
    fermate.push([p.lat, p.lon, p.cap, m0 ?? (ore.length ? Math.min(...ore) : null), sosta, suoi.map((i) => lavori.get(i)!.l)]);
  };
  for (const w of [body.closedWaypoints, body.openWaypoints].flatMap((x) => (Array.isArray(x) ? x.filter(ogg) : []))) {
    const s = numero(w.stopTimeInSeconds);
    metti(Array.isArray(w.jobIds) ? w.jobIds.map(String) : [], punto(w.address), minutoDi(w.closedAtTimestamp, giorno), s !== null && s >= 0 && s < 86_400 ? Math.round(s) : null);
  }
  for (const id of lavori.keys()) metti([id], null, null, null);
  fermate.sort((a, b) => (a[3] ?? 9999) - (b[3] ?? 9999));
  const ore = [...lavori.values()].flatMap((x) => x.m ?? []);
  return { pda, consegne: conta("C"), ritiri: conta("R"), primo: ore.length ? Math.min(...ore) : null, ultimo: ore.length ? Math.max(...ore) : null, fermate };
}

/** Una riga del provvisorio di oggi: palmare, consegne, consegnate, non consegnate, ritiri, ritirati. */
export type RigaLive = [pda: number, consegne: number, consegnate: number, non: number, ritiri: number, ritirati: number];
export const rigaLive = (pda: number, c: Conta, r: Conta): RigaLive => [pda, c.tot, c.ok, c.ko, r.tot, r.ok];
/** I totali di oggi. Una rotta è un giro nostro con qualcosa da fare; `fuori` = i palmari che non sono rotte (gli stessi del mandato). */
export function totaliLive(righe: readonly RigaLive[], fuori: readonly number[]): { rotte: number; affidate: number; consegnate: number } {
  return { rotte: righe.filter((r) => r[1] + r[4] > 0 && !fuori.includes(r[0])).length, affidate: righe.reduce((t, r) => t + r[1], 0), consegnate: righe.reduce((t, r) => t + r[2], 0) };
}

const piu = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Il portale tiene un mese: il 30/12 il 30/11 non c'è già più, il 1° dicembre sì. */
export function primoGiornoBm(oggi: string): string {
  const [a, m, g] = oggi.split("-").map(Number), ultimo = new Date(Date.UTC(a, m - 1, 0)).getUTCDate(), d = new Date(Date.UTC(a, m - 2, Math.min(g, ultimo), 12)).toISOString().slice(0, 10);
  return piu(d, 1);
}
/** Dopo tre letture un giorno resta com'è: un giro che il portale non apre non deve far rileggere quel giorno per sempre. */
export const TENTATIVI_BM = 3;
export type GiornoLetto = { giorno: string; attesi: number; letti: number; tentativi: number };
/** I giorni passati da leggere: prima ieri, poi dal più vecchio, che è il primo a sparire dal portale. Domeniche e feste no. */
export function giorniDaLeggere(oggi: string, letti: readonly GiornoLetto[], festivi: ReadonlySet<string>): string[] {
  const fatti = new Set(letti.filter((x) => x.letti >= x.attesi || x.tentativi >= TENTATIVI_BM).map((x) => x.giorno)), out: string[] = [];
  for (let d = primoGiornoBm(oggi); d < oggi; d = piu(d, 1)) if (new Date(`${d}T12:00:00Z`).getUTCDay() !== 0 && !festivi.has(d) && !fatti.has(d)) out.push(d);
  const u = out.pop();
  return u ? [u, ...out] : [];
}
export const eGiornoBm = eGiorno;
export const eTourId = (x: unknown): x is string => typeof x === "string" && ID.test(x);

/**
 * Il preferito: un `javascript:` da premere sulla pagina di Bettermile. Apre la finestra del sito, risponde solo a lei e legge con
 * `LETTORE_BM`. Se l'accesso è scaduto perché la pagina è rimasta ferma, apre un'altra pagina dei giri e aspetta che il portale lo rinnovi.
 */
export function codiceSegnalibroBm(sito: string, /** app = dentro l'app Android */ modo: "giro" | "app" = "giro"): string {
  const sorgente = `(function(){"use strict";
const SITO=${JSON.stringify(new URL(sito).origin)},P=${JSON.stringify(PAGINE_BM)},V=${VERSIONE_PREFERITO_BM};
if(location.origin!==${JSON.stringify(PORTALE_BM)}){alert(location.origin===SITO?"Il preferito funziona. Ora entra in Bettermile e premilo l\\u00ec.":"Apri prima Bettermile, entra come sempre e poi premi di nuovo il preferito.");return;}
${LETTORE_BM}
const w=window.open(SITO+${JSON.stringify(PAGINA_GIRO_BM + (modo === "app" ? "?app=1" : ""))},"fleetdsp_bm","width=600,height=760");
if(!w){alert("Il browser ha bloccato la finestra di FleetDSP: consenti i popup per questo sito e premi di nuovo il preferito.");return;}
const L=creaLettoreBettermile();let sveglia=null;
async function rinnova(){
 if(leggiAccesso())return;
 location.hash=P+(location.hash===P+"live-status/tours"?"activities/"+new Date().toISOString().slice(0,10).replace(/-/g,""):"live-status/tours");
 for(let i=0;i<40&&!leggiAccesso();i++)await aspetta(250);
}
async function leggi(m){
 sveglia=sveglia||rinnova().then(()=>{sveglia=null;});await sveglia;
 const r=m.cosa==="oggi"?await L.oggi(m.giorno):m.cosa==="giorno"?await L.giorno(m.giorno):m.cosa==="giro"?await L.giro(m.tourId):{status:0,errore:"lettura non permessa"};
 if(r.blocco)return{status:r.status,blocco:"login"};
 if(r.fermo)return{status:r.status,rifiuto:true};
 if(r.body!==undefined)return{status:200,body:r.body};
 return r.status===0&&/non ha risposto/.test(r.errore)?{status:0}:{status:r.status,errore:r.errore};
}
window.addEventListener("message",async ev=>{
 if(ev.origin!==SITO||ev.source!==w)return;const m=ev.data||{};
 if(m.tipo==="ciao"){w.postMessage({tipo:"ciao",versione:V},SITO);return;}
 if(m.tipo==="fine"){L.ferma();return;}
 if(m.tipo!=="chiama")return;
 let r;try{r=await leggi(m);}catch(e){r={status:0,errore:"la pagina ha dato un errore"};}
 w.postMessage(Object.assign({tipo:"risposta",id:m.id},r),SITO);
});
})()`;
  return "javascript:" + encodeURIComponent(sorgente.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s*/g, " "));
}
