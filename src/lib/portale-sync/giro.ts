// Giro del portale Amazon fatto dal browser di chi è loggato (niente agente, niente PC acceso).
// Il segnalibro «FleetDSP – Giro portale» gira sulla pagina di logistics.amazon.it e fa SOLO da ponte: riceve dal sito
// le letture da fare (GET, una per volta, con una pausa da utente), le esegue con la sessione del browser e passa la risposta
// alla finestra del sito. Tutta la logica (cosa scaricare, come leggerlo, dove salvarlo) sta qui e nelle pagine del sito.
// Puro: niente rete, niente database.

import { FONTI, LIVE, type Fonte } from "./catalogo";
import type { Chiamata } from "./pianificatore";

export const PORTALE = "https://logistics.amazon.it";
export const PAUSA_MS = 1500;

/** Fonti che il giro dal browser sa già leggere e salvare. Harmony, piano mensile, scorecard PDF e fatture arrivano dopo,
 *  quando i loro campi sono stati verificati su un giro vero (docs del kit, Fase 0). */
export const FONTI_GIRO_ID = [
  "rotte_giorno", "driver_giorno", "stazione_giorno", "qualita_stazione_settimana", "qualita_driver_settimana",
  "driver_settimana", "stazione_settimana", "sicurezza_stazione_settimana",
] as const;
export const FONTI_GIRO: Fonte[] = FONTI.filter((f) => (FONTI_GIRO_ID as readonly string[]).includes(f.id));

/** Prefissi delle letture che il segnalibro accetta di fare: tutto il resto lo rifiuta. */
export const PERCORSI_PERMESSI = ["/performance/listCompanies", "/performance/listStations", "/performance/api/v1/getData", "/operations/execution/api/route-summaries"];

export type Stazione = { codice: string; serviceAreaId: string };
export type Richiesta = { percorso: string; parametri: Record<string, string> };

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
export type MessaggioSito = { tipo: "chiama"; id: number; percorso: string; parametri: Record<string, string>; pausaMs: number } | { tipo: "fine" };
export type MessaggioPortale = { tipo: "risposta"; id: number; status: number; body?: unknown; errore?: string; blocco?: "login" | "captcha" | "403" };

/**
 * Codice del segnalibro (da mettere come indirizzo di un preferito). `sito` = origine del sito (es. https://fleetdsp.example).
 * Fa solo GET sui percorsi permessi, una alla volta, sullo stesso dominio del portale e con la sessione del browser;
 * al primo captcha, 403 o pagina di login si ferma e lo dice. Non legge e non manda cookie o password.
 */
export function codiceSegnalibro(sito: string): string {
  const origine = new URL(sito).origin;
  const sorgente = `(()=>{"use strict";
const SITO=${JSON.stringify(origine)},OK=${JSON.stringify(PERCORSI_PERMESSI)};
if(!/(^|\\.)logistics\\.amazon\\.it$/.test(location.host)){alert("Apri prima logistics.amazon.it, fai il login e poi premi di nuovo il segnalibro.");return;}
const w=window.open(SITO+"/giro-portale","fleetdsp_giro","width=600,height=760");
if(!w){alert("Il browser ha bloccato la finestra di FleetDSP: consenti i popup per questo sito e premi di nuovo il segnalibro.");return;}
const pausa=ms=>new Promise(r=>setTimeout(r,ms));let fermo=false;
async function leggi(p,par){
 if(!OK.some(x=>p.startsWith(x)))return{status:0,errore:"lettura non permessa: "+p};
 const u=new URL(p,location.origin);for(const[k,v]of Object.entries(par||{}))u.searchParams.set(k,v);
 for(let t=1;t<=3;t++){
  let r;try{r=await fetch(u,{credentials:"include",headers:{accept:"application/json"}});}catch(e){await pausa(3000*t);continue;}
  const ct=r.headers.get("content-type")||"";const x=await r.text();
  if(/captcha|robot check|unusual activity|attivit. insolita/i.test(x.slice(0,5000)))return{status:r.status,blocco:"captcha"};
  if(r.status===403)return{status:403,blocco:"403"};
  if(r.status===401||r.redirected&&/signin|\\/ap\\//.test(r.url)||r.ok&&!ct.includes("json"))return{status:r.status,blocco:"login"};
  if(r.status===429||r.status>=500){await pausa(4000*t*t);continue;}
  if(!r.ok)return{status:r.status,errore:x.slice(0,200)};
  try{return{status:200,body:JSON.parse(x)};}catch(e){return{status:200,blocco:"login"};}
 }
 return{status:0,errore:"il portale non risponde"};
}
window.addEventListener("message",async ev=>{
 if(ev.origin!==SITO||ev.source!==w)return;const m=ev.data||{};
 if(m.tipo==="fine"){fermo=true;return;}
 if(m.tipo!=="chiama"||fermo)return;
 await pausa(Math.max(1000,Number(m.pausaMs)||${PAUSA_MS}));
 const r=await leggi(String(m.percorso),m.parametri);if(r.blocco)fermo=true;
 w.postMessage(Object.assign({tipo:"risposta",id:m.id},r),SITO);
});
})()`;
  return "javascript:" + encodeURIComponent(sorgente.replace(/\n/g, ""));
}
