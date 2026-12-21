// Giro del portale Amazon fatto dal browser di chi è loggato (niente agente, niente PC acceso).
// Il segnalibro «FleetDSP – Giro portale» gira sulla pagina di logistics.amazon.it e fa SOLO da ponte: riceve dal sito
// le letture da fare (GET, una per volta, con una pausa da utente), le esegue con la sessione del browser e passa la risposta
// alla finestra del sito. Tutta la logica (cosa scaricare, come leggerlo, dove salvarlo) sta qui e nelle pagine del sito.
// Puro: niente rete, niente database.

import { FONTI, LIVE, type Fonte } from "./catalogo";
import type { Chiamata } from "./pianificatore";

export const PORTALE = "https://logistics.amazon.it";
export const PAUSA_MS = 1500;
/** Versione del segnalibro: la finestra del giro la chiede all'inizio. La 3 (16/12/2026) sa passare anche gli ZIP di Harmony;
 *  la 4 (19/12/2026) sul telefono apre il giro in un riquadro sopra la pagina di Amazon, nella stessa scheda. */
export const VERSIONE_SEGNALIBRO = 5;
/** Da questa versione il preferito sa fare tutte le letture (Harmony compreso): sul computer la 3 e la 4 sono uguali,
 *  chi ha la 3 non deve rifare niente. */
export const VERSIONE_COMPLETA = 3;
/** Sotto questa versione il giro non parte. Tra questa e quella completa il giro si fa lo stesso, senza le letture che il
 *  preferito non sa fare (Harmony), e il sito dice come rifarlo. */
export const VERSIONE_MINIMA = 2;
/** Dove si apre il giro sul telefono: un riquadro del sito dentro la pagina di Amazon (una scheda sola). */
export const PAGINA_TELEFONO = "/giro-portale/telefono";
/** Dove si mette il preferito sul telefono, passo per passo, con la prova (titolare 20/12/2026: «non so come mettere il preferito»). */
export const PAGINA_INSTALLA = "/portale-amazon/telefono";
/** Nome del preferito sul telefono: è il titolo della pagina dove si salva, una parola sola che si trova scrivendo «giro» nella barra dell'indirizzo. */
export const NOME_PREFERITO_TELEFONO = "girofleet";
/**
 * App Android «FleetDSP Giro» (titolare 20/12/2026: «fai l'app Android»): dentro l'app la pagina di Amazon e la finestra del
 * sito stanno nella stessa schermata, tutte e due in primo piano, quindi il giro si fa come dal computer (finestra a parte,
 * accesso normale al sito, niente riquadro né biglietto). Il codice `modo` "app" è quello che l'app porta dentro di sé.
 */
export const PAGINA_APP = "/giro-portale?app=1";
/** Il messaggio che il preferito manda quando viene premuto su una pagina del sito: la pagina di installazione lo aspetta e dice «funziona». */
export const PROVA_PREFERITO = "fleetdsp-preferito";
/** Il riquadro del giro sul telefono riconosce un telefono così (la stessa regola è scritta nel preferito). */
export const E_TELEFONO = "/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent))";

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
export type MessaggioSito = { tipo: "ciao" } | { tipo: "chiama"; id: number; percorso: string; parametri: Record<string, string>; formato?: "json" | "pdf" | "zip"; pausaMs: number } | { tipo: "fine" } | { tipo: "chiudi" };
export type MessaggioPortale = { tipo: "ciao"; versione: number; telefono?: boolean; /** versione dell'app Android che ha eseguito il codice (dalla 2; la 1 non la dice) */ app?: number } | { tipo: "risposta"; id: number; status: number; body?: unknown; pdf?: ArrayBuffer; zip?: ArrayBuffer; errore?: string; blocco?: "login" | "captcha" | "403" };

/**
 * Codice del segnalibro (da mettere come indirizzo di un preferito). `sito` = origine del sito (es. https://fleetdsp.example).
 * Fa solo GET sui percorsi permessi, una alla volta, sullo stesso dominio del portale e con la sessione del browser;
 * al primo captcha, 403 o pagina di login si ferma e lo dice. Non legge e non manda cookie o password. I PDF (fatture) li passa
 * e gli ZIP di Harmony li passa alla finestra del sito così come sono: li legge la finestra, il preferito non li apre.
 *
 * Sul telefono (titolare 19/12/2026: «è un peccato che nel 2026 non possa far fare il giro da telefonino») due schede non
 * possono lavorare insieme: quella in secondo piano viene messa in pausa dal browser. Lì il preferito non apre una finestra:
 * mette il sito in un riquadro sopra la pagina di Amazon, nella stessa scheda, e chiede al telefono di tenere lo schermo
 * acceso. Il resto è uguale: stesse letture, stessi messaggi, stesse origini controllate. La barra in alto, con «Chiudi»,
 * la disegna il preferito: se il riquadro non si apre resta un modo per uscire, e dopo 20 secondi lo dice.
 */
/** `modo` "file" = giro di recupero: la finestra del sito non salva, alla fine scarica un file da controllare e caricare dopo.
 *  `modo` "app" = il codice che l'app Android esegue sulla pagina di Amazon: come dal computer, anche se il browser è quello di un telefono. */
export function codiceSegnalibro(sito: string, modo: "giro" | "file" | "app" = "giro", versioneApp = 0): string {
  const origine = new URL(sito).origin;
  const sorgente = `(()=>{"use strict";
const SITO=${JSON.stringify(origine)},OK=${JSON.stringify(PERCORSI_PERMESSI)},V=${VERSIONE_SEGNALIBRO};
const CAP=/captcha|robot check|unusual activity|attivit. insolita/i;
if(!/(^|\\.)logistics\\.amazon\\.it$/.test(location.host)){
 if(location.origin===SITO){window.postMessage({tipo:${JSON.stringify(PROVA_PREFERITO)},versione:V},SITO);setTimeout(()=>{if(document.documentElement.getAttribute("data-preferito")!=="ok")alert("Il preferito funziona. Ora apri logistics.amazon.it, entra come sempre e premilo l\u00ec.")},400);return;}
 alert("Apri prima logistics.amazon.it, fai il login e poi premi di nuovo il preferito.");return;}
const TEL=${modo === "giro" ? E_TELEFONO : "false"};
let w,box=null,sveglio=null,visto=false;
const tieni=()=>{try{navigator.wakeLock&&navigator.wakeLock.request("screen").then(x=>{sveglio=x}).catch(()=>{})}catch(e){}};
const chiudi=()=>{fermo=true;if(sveglio){try{sveglio.release()}catch(e){}sveglio=null}if(box){box.remove();box=null}};
if(TEL){
 if(document.getElementById("fleetdsp-giro")){return;}
 box=document.createElement("div");box.id="fleetdsp-giro";box.style.cssText="position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;background:#fff;display:flex;flex-direction:column;font-family:Arial,sans-serif";
 const barra=document.createElement("div");barra.style.cssText="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#0f2a5f;color:#fff;font-size:15px;font-weight:bold";
 const tit=document.createElement("span");tit.textContent="FleetDSP \u2013 Giro portale";
 const x=document.createElement("button");x.type="button";x.textContent="Chiudi";x.style.cssText="background:#fff;color:#0f2a5f;border:0;border-radius:6px;padding:8px 14px;font-size:14px;font-weight:bold";x.onclick=chiudi;
 barra.appendChild(tit);barra.appendChild(x);
 const fr=document.createElement("iframe");fr.src=SITO+${JSON.stringify(PAGINA_TELEFONO)};fr.allow="screen-wake-lock";fr.style.cssText="flex:1;width:100%;border:0";
 box.appendChild(barra);box.appendChild(fr);document.body.appendChild(box);w=fr.contentWindow;
 tieni();document.addEventListener("visibilitychange",()=>{if(!document.hidden&&box)tieni()});
 setTimeout(()=>{if(visto||!box)return;const p=document.createElement("p");p.style.cssText="margin:0;padding:16px;font-size:15px;line-height:1.4;color:#111;background:#fff3cd";p.textContent="Il riquadro del sito non si \u00e8 aperto su questa pagina di Amazon. Premi Chiudi e riprova; se succede ancora, fai il giro dal computer e avvisa il titolare.";box.insertBefore(p,fr)},20000);
}else{
 w=window.open(SITO+${JSON.stringify(modo === "file" ? "/giro-portale?modo=file" : modo === "app" ? PAGINA_APP : "/giro-portale")},${JSON.stringify(modo === "file" ? "fleetdsp_recupero" : "fleetdsp_giro")},"width=600,height=760");
 if(!w){alert("Il browser ha bloccato la finestra di FleetDSP: consenti i popup per questo sito e premi di nuovo il preferito.");return;}
}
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
 if(ev.origin!==SITO||ev.source!==w)return;const m=ev.data||{};visto=true;
 if(m.tipo==="ciao"){w.postMessage({tipo:"ciao",versione:V,telefono:TEL${modo === "app" && Number.isInteger(versioneApp) && versioneApp >= 2 ? `,app:${versioneApp}` : ""}},SITO);return;}
 if(m.tipo==="chiudi"){chiudi();return;}
 if(m.tipo==="fine"){fermo=true;if(sveglio){try{sveglio.release()}catch(e){}sveglio=null}return;}
 if(m.tipo!=="chiama"||fermo)return;
 await pausa(Math.max(1000,Number(m.pausaMs)||${PAUSA_MS}));
 const r=await leggi(String(m.percorso),m.parametri,m.formato);if(r.blocco)fermo=true;
 w.postMessage(Object.assign({tipo:"risposta",id:m.id},r),SITO,r.pdf?[r.pdf]:r.zip?[r.zip]:[]);
});
})()`;
  return "javascript:" + encodeURIComponent(sorgente.replace(/\n/g, ""));
}
