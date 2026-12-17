// Giro del portale Amazon fatto dal browser di chi è loggato (niente agente, niente PC acceso).
// Il segnalibro «FleetDSP – Giro portale» gira sulla pagina di logistics.amazon.it e fa SOLO da ponte: riceve dal sito
// le letture da fare (GET, una per volta, con una pausa da utente), le esegue con la sessione del browser e passa la risposta
// alla finestra del sito. Tutta la logica (cosa scaricare, come leggerlo, dove salvarlo) sta qui e nelle pagine del sito.
// Puro: niente rete, niente database.

import { FONTI, LIVE, type Fonte } from "./catalogo";
import type { Chiamata } from "./pianificatore";

export const PORTALE = "https://logistics.amazon.it";
export const PAUSA_MS = 1500;
/** Versione del segnalibro: la finestra del giro la chiede all'inizio. La 3 (16/12/2026) sa passare anche gli ZIP di Harmony. */
export const VERSIONE_SEGNALIBRO = 3;
/** Sotto questa versione il giro non parte. Tra questa e l'ultima il giro si fa lo stesso, senza le letture che il preferito non
 *  sa fare (Harmony), e il sito dice come rifarlo. */
export const VERSIONE_MINIMA = 2;

/** Fonti che il giro dal browser sa già leggere e salvare. Harmony, piano mensile, scorecard PDF e fatture arrivano dopo,
 *  quando i loro campi sono stati verificati su un giro vero (docs del kit, Fase 0). */
// Dal 17/12/2026 il giro non legge più «driver_settimana» e «stazione_settimana» (titolare: «smetti di scaricare i dati
// settimanali che nessuna pagina usa»): gli stessi pacchi ci sono già giorno per giorno. Le righe già salvate restano.
export const FONTI_GIRO_ID = [
  "rotte_giorno", "driver_giorno", "stazione_giorno", "qualita_stazione_settimana", "qualita_driver_settimana",
  "sicurezza_stazione_settimana",
] as const;
export const FONTI_GIRO: Fonte[] = FONTI.filter((f) => (FONTI_GIRO_ID as readonly string[]).includes(f.id));

/** Prefissi delle letture che il segnalibro accetta di fare (solo GET): tutto il resto lo rifiuta. Ci sono già anche Harmony e
 *  il piano mensile, che il giro leggerà più avanti: così il preferito unico non va rifatto quando arrivano. */
export const PERCORSI_PERMESSI = [
  "/performance/listCompanies", "/performance/listStations", "/performance/api/v1/getData", "/operations/execution/api/route-summaries",
  "/flexpayments/invoices/getAllRegionOfCurrentDSP", "/flexpayments/invoices/getDSPInvoiceViewTableByRegionAndStatus", "/flexpayments/invoices/getInvoiceDocument",
  "/harmony/api/", "/scheduling/home/api/",
];

/** Fatture del portale (stessi indirizzi del preferito «scarica fatture» v3 in uso da novembre 2026). */
export const FATTURE = {
  regioni: (): Richiesta => ({ percorso: "/flexpayments/invoices/getAllRegionOfCurrentDSP", parametri: {} }),
  elenco: (regionId: string, approvalStatus: string, status: string): Richiesta => ({ percorso: "/flexpayments/invoices/getDSPInvoiceViewTableByRegionAndStatus", parametri: { approvalStatus, batchType: "EMPTY", regionId, status } }),
  pdf: (draftInvoiceNumber: string): Richiesta => ({ percorso: "/flexpayments/invoices/getInvoiceDocument", parametri: { draftInvoiceNumber }, formato: "pdf" }),
};

export type Stazione = { codice: string; serviceAreaId: string };
export type Richiesta = { percorso: string; parametri: Record<string, string>; formato?: "json" | "pdf" | "zip" };

/** Harmony (verificato con una prova sul portale il 16/12/2026): lo stato dei fogli della settimana, da cui si prende il codice
 *  dell'azienda, e lo ZIP dell'«Esportazione settimanale», lo stesso del pulsante. `localDate` sceglie la settimana. */
export const HARMONY = {
  settimana: (serviceAreaId: string, domenica: string): Richiesta => ({ percorso: "/harmony/api/v2/work-summaries", parametri: { serviceAreaId, sunday: domenica } }),
  zip: (serviceAreaId: string, providerId: string, localDate: string): Richiesta => ({ percorso: "/harmony/api/v2/worksheets/dspWeeklyReport.zip", parametri: { localDate, providerId, serviceAreaId, demoInProd: "false", demoInProdOverride: "", end: "1" }, formato: "zip" }),
};

const sostituisci = (par: Record<string, string>, v: Record<string, string>) =>
  Object.fromEntries(Object.entries(par).map(([k, x]) => [k, x.replace(/\{(\w+)\}/g, (_, n: string) => v[n] ?? "")]));

/** La lettura sul portale per una chiamata del pianificatore. */
export function richiesta(c: Chiamata, dsp: string, stazioni: Stazione[]): Richiesta {
  const f = FONTI.find((x) => x.id === c.fonte);
  if (!f) throw new Error(`fonte sconosciuta: ${c.fonte}`);
  const st = stazioni.find((s) => s.codice === c.stazione);
  return { percorso: f.endpoint, parametri: sostituisci(f.parametri, { dsp, stazione: c.stazione, da: c.da, a: c.a, serviceAreaId: st?.serviceAreaId ?? "", storico: "true" }) };
}

/** La lettura delle rotte di OGGI (dato parziale) per una station. */
export const richiestaOggi = (oggi: string, st: Stazione): Richiesta => ({ percorso: LIVE.endpoint, parametri: sostituisci(LIVE.parametri, { oggi, serviceAreaId: st.serviceAreaId }) });

/** Messaggi tra la finestra del sito e il segnalibro (postMessage, origini controllate da tutte e due le parti). */
export type MessaggioSito = { tipo: "ciao" } | { tipo: "chiama"; id: number; percorso: string; parametri: Record<string, string>; formato?: "json" | "pdf" | "zip"; pausaMs: number } | { tipo: "fine" };
export type MessaggioPortale = { tipo: "ciao"; versione: number } | { tipo: "risposta"; id: number; status: number; body?: unknown; pdf?: ArrayBuffer; zip?: ArrayBuffer; errore?: string; blocco?: "login" | "captcha" | "403" };

/**
 * Codice del segnalibro (da mettere come indirizzo di un preferito). `sito` = origine del sito (es. https://fleetdsp.example).
 * Fa solo GET sui percorsi permessi, una alla volta, sullo stesso dominio del portale e con la sessione del browser;
 * al primo captcha, 403 o pagina di login si ferma e lo dice. Non legge e non manda cookie o password. I PDF (fatture) li passa
 * e gli ZIP di Harmony li passa alla finestra del sito così come sono: li legge la finestra, il preferito non li apre.
 */
/** `modo` "file" = giro di recupero: la finestra del sito non salva, alla fine scarica un file da controllare e caricare dopo. */
export function codiceSegnalibro(sito: string, modo: "giro" | "file" = "giro"): string {
  const origine = new URL(sito).origin;
  const sorgente = `(()=>{"use strict";
const SITO=${JSON.stringify(origine)},OK=${JSON.stringify(PERCORSI_PERMESSI)},V=${VERSIONE_SEGNALIBRO};
const CAP=/captcha|robot check|unusual activity|attivit. insolita/i;
if(!/(^|\\.)logistics\\.amazon\\.it$/.test(location.host)){alert("Apri prima logistics.amazon.it, fai il login e poi premi di nuovo il preferito.");return;}
const w=window.open(SITO+${JSON.stringify(modo === "file" ? "/giro-portale?modo=file" : "/giro-portale")},${JSON.stringify(modo === "file" ? "fleetdsp_recupero" : "fleetdsp_giro")},"width=600,height=760");
if(!w){alert("Il browser ha bloccato la finestra di FleetDSP: consenti i popup per questo sito e premi di nuovo il preferito.");return;}
const pausa=ms=>new Promise(r=>setTimeout(r,ms));let fermo=false;
async function leggi(p,par,fmt){
 if(!OK.some(x=>p.startsWith(x)))return{status:0,errore:"lettura non permessa: "+p};
 const u=new URL(p,location.origin);for(const[k,v]of Object.entries(par||{}))u.searchParams.set(k,v);
 const pdf=fmt==="pdf",zip=fmt==="zip";
 for(let t=1;t<=3;t++){
  let r;try{r=await fetch(u,{credentials:"include",headers:{accept:pdf?"application/pdf":zip?"application/zip,application/octet-stream,*/*":"application/json"}});}catch(e){await pausa(3000*t);continue;}
  const ct=r.headers.get("content-type")||"";
  if(r.status===401||r.redirected&&/signin|\\/ap\\//.test(r.url))return{status:r.status,blocco:"login"};
  if((pdf||zip)&&r.ok){const b=await r.arrayBuffer(),h=String.fromCharCode.apply(null,Array.from(new Uint8Array(b.slice(0,5))));
   if(pdf&&h==="%PDF-")return b.byteLength>2e7?{status:200,errore:"PDF troppo grande"}:{status:200,pdf:b};
   if(zip&&h.slice(0,2)==="PK")return b.byteLength>2e7?{status:200,errore:"ZIP troppo grande"}:{status:200,zip:b};
   const y=new TextDecoder().decode(b.slice(0,5000));if(CAP.test(y))return{status:r.status,blocco:"captcha"};
   return ct.includes("html")?{status:r.status,blocco:"login"}:{status:r.status,errore:"il portale non ha dato un "+(pdf?"PDF":"ZIP")};}
  const x=await r.text();
  if(CAP.test(x.slice(0,5000)))return{status:r.status,blocco:"captcha"};
  if(r.status===403)return{status:403,blocco:"403"};
  if(r.status===429||r.status>=500){await pausa(4000*t*t);continue;}
  if(!r.ok)return{status:r.status,errore:x.slice(0,200)};
  if(!ct.includes("json"))return{status:r.status,blocco:"login"};
  try{return{status:200,body:JSON.parse(x)};}catch(e){return{status:200,blocco:"login"};}
 }
 return{status:0,errore:"il portale non risponde"};
}
window.addEventListener("message",async ev=>{
 if(ev.origin!==SITO||ev.source!==w)return;const m=ev.data||{};
 if(m.tipo==="ciao"){w.postMessage({tipo:"ciao",versione:V},SITO);return;}
 if(m.tipo==="fine"){fermo=true;return;}
 if(m.tipo!=="chiama"||fermo)return;
 await pausa(Math.max(1000,Number(m.pausaMs)||${PAUSA_MS}));
 const r=await leggi(String(m.percorso),m.parametri,m.formato);if(r.blocco)fermo=true;
 w.postMessage(Object.assign({tipo:"risposta",id:m.id},r),SITO,r.pdf?[r.pdf]:r.zip?[r.zip]:[]);
});
})()`;
  return "javascript:" + encodeURIComponent(sorgente.replace(/\n/g, ""));
}
