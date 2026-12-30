/**
 * Scarico di ogni giorno dei rifornimenti dal portale delle carte Q8 (titolare 29/12/2026: «voglio che in automatico
 * scarichi ogni giorno i rifornimenti effettuati»). Come il giro di Amazon: un preferito premuto sulla pagina del portale,
 * dove si è già entrati, fa da ponte. Legge solo gli indirizzi qui sotto, tutti in lettura, e passa le risposte alla
 * finestra del sito (`/giro-q8`), che elabora il file con le stesse funzioni di «Carburante Q8 del mese» e lo salva.
 * Password e codici restano nel browser. Gli indirizzi vengono dalla ricognizione del portale del 29/12/2026: sono
 * chiamate interne delle sue pagine, Q8 le può cambiare senza avvisare.
 */
export const PORTALE_Q8 = "https://clienti-cartissimaq8.q8.it";
export const PAGINA_GIRO_Q8 = "/giro-q8";
export const NOME_PREFERITO_Q8 = "FleetDSP – Gasolio Q8";
export const VERSIONE_PREFERITO_Q8 = 3;

export const Q8 = {
  ricerca: "/private/transazioni/datatables",
  avvio: "/private/transazioni/export",
  stato: "/private/transazioni/export/status/",
  file: "/private/transazioni/export/download/",
  /** elenco delle carte attive, in Excel */
  carte: "/private/carte/export/xls",
  /** lo stesso elenco in CSV (punto e virgola): riserva, se l'Excel non arriva */
  carteCsv: "/private/carte/export/csv",
} as const;
/**
 * La pagina «Le tue carte». L'export delle carte, come quello dei rifornimenti, dà l'ultima ricerca della sessione: senza una
 * ricerca il file arriva vuoto, zero byte (visto dal titolare il 30/12/2026). I parametri di quella ricerca non li conosciamo:
 * il preferito 3 apre questa pagina in un riquadro nascosto, dentro il portale, e la ricerca la fa lei come sempre. Non sta in
 * PERCORSI_Q8 apposta: lì vale l'inizio dell'indirizzo, e sotto «/private/carte» ci sono anche i PIN.
 */
export const PAGINA_CARTE_Q8 = "/private/carte";
/** I soli indirizzi che il preferito legge (tutti GET). */
export const PERCORSI_Q8 = [Q8.ricerca, Q8.avvio, Q8.carte, Q8.carteCsv] as const;

export type RichiestaQ8 = { percorso: string; parametri?: Record<string, string>; formato?: "json" | "file" | "pagina" };
export type RispostaQ8 = { tipo: "risposta"; id: number; status: number; body?: unknown; file?: ArrayBuffer; /** un file che non è un Excel (dal preferito 2): i suoi byte e il tipo dichiarato dal portale */ altro?: ArrayBuffer; contenuto?: string; blocco?: "login" | "captcha"; errore?: string };
export type MessaggioQ8 = { tipo: "ciao"; versione: number } | RispostaQ8;

export type Periodo = { anno: number; mese: number; dal: string; al: string; /** il mese è finito: il file è di tutto il mese */ intero: boolean };

const due = (n: number) => String(n).padStart(2, "0");
/** Nei primi giorni del mese si rilegge anche il mese prima, per chiuderlo: Q8 contabilizza gli ultimi rifornimenti dopo. */
export const GIORNI_MESE_PRIMA = 5;

/** I mesi da scaricare oggi (`oggi` = AAAA-MM-GG di Roma): il mese in corso dal 1° a oggi e, nei primi giorni, il mese prima intero. */
export function periodiDaScaricare(oggi: string): Periodo[] {
  const [a, m, g] = oggi.split("-").map(Number);
  const out: Periodo[] = [];
  if (g <= GIORNI_MESE_PRIMA) {
    const pa = m === 1 ? a - 1 : a, pm = m === 1 ? 12 : m - 1, ultimo = new Date(Date.UTC(pa, pm, 0)).getUTCDate();
    out.push({ anno: pa, mese: pm, dal: `01/${due(pm)}/${pa}`, al: `${due(ultimo)}/${due(pm)}/${pa}`, intero: true });
  }
  out.push({ anno: a, mese: m, dal: `01/${due(m)}/${a}`, al: `${due(g)}/${due(m)}/${a}`, intero: false });
  return out;
}

/** I parametri della ricerca: quelli che la tabella del portale manda, con le date. L'export che segue usa questa ricerca. */
export const parametriRicerca = (p: Periodo): Record<string, string> => ({
  draw: "1", start: "0", length: "10",
  "order[0][column]": "0", "order[0][dir]": "desc",
  "columns[0][data]": "dataTransazione", "columns[0][name]": "", "columns[0][searchable]": "true", "columns[0][orderable]": "true",
  "search[value]": "", "search[regex]": "false",
  searchType: "T", searchValue: "", codiceSub: "", dataInizio: p.dal, dataFine: p.al, puntoVendita: "", stato: "",
});

/** Quante righe ha trovato la ricerca, dal JSON del portale; null se la risposta non è quella attesa. */
export function righeDellaRicerca(body: unknown): { righe: number[]; errore: string | null } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const n = [b.recordsFiltered, b.recordsTotal].map(Number).filter((x) => Number.isInteger(x) && x >= 0);
  if (!n.length) return null;
  return { righe: [...new Set(n)], errore: typeof b.error === "string" && b.error.trim() ? b.error.trim().slice(0, 200) : null };
}

/** Sotto questa quota dei rifornimenti già salvati per il mese il file non si salva: sarebbe un mese più povero di prima. */
export const QUOTA_MINIMA = 0.9;

/**
 * Il file scaricato si può salvare? Salvare un mese toglie dal sito i rifornimenti che nel file non ci sono, quindi un file
 * del periodo sbagliato farebbe danni: l'export di Q8 non prende le date, usa l'ultima ricerca fatta nella sessione.
 * Null = sì; altrimenti il motivo, in parole.
 */
export function controllaFile(x: { periodo: Periodo; attese: number[]; anno: number; mese: number; righeExport: number; tenute: number; giorni: string[]; tenutePrima: number | null }): string | null {
  const { periodo: p } = x, mese = `${p.anno}-${due(p.mese)}`;
  if (x.anno !== p.anno || x.mese !== p.mese) return `il file è di ${due(x.mese)}/${x.anno}, ne aspettavo uno di ${due(p.mese)}/${p.anno}`;
  if (!x.attese.includes(x.righeExport)) return `la ricerca sul portale dava ${x.attese.join(" o ")} righe, il file ne ha ${x.righeExport}`;
  const fuori = x.giorni.filter((g) => !g.startsWith(mese)).length;
  if (fuori) return `nel file ci sono ${fuori} rifornimenti di un altro mese`;
  const fine = `${p.anno}-${due(p.mese)}-${p.al.slice(0, 2)}`;
  if (x.giorni.some((g) => g > fine)) return "nel file ci sono rifornimenti dopo l'ultimo giorno chiesto";
  if (x.tenutePrima !== null && x.tenute < x.tenutePrima * QUOTA_MINIMA) return `il file ha ${x.tenute} rifornimenti nostri, nel sito per questo mese ce ne sono già ${x.tenutePrima}`;
  return null;
}

/**
 * Il preferito: un indirizzo `javascript:` da premere sulla pagina del portale Q8. Apre la finestra del sito e risponde
 * solo a lei; legge solo `PERCORSI_Q8`, con GET, una richiesta alla volta e con una pausa. Se il portale ha fatto uscire
 * l'utente o chiede una verifica si ferma e lo dice.
 */
export function codiceSegnalibroQ8(sito: string, /** app = dentro l'app Android (android/giro): la finestra lo sa e alla fine lo scrive nell'indirizzo */ modo: "giro" | "app" = "giro"): string {
  const origine = new URL(sito).origin;
  const sorgente = `(()=>{"use strict";
const SITO=${JSON.stringify(origine)},Q8=${JSON.stringify(PORTALE_Q8)},OK=${JSON.stringify(PERCORSI_Q8)},V=${VERSIONE_PREFERITO_Q8},CARTE=${JSON.stringify(PAGINA_CARTE_Q8)};
const CAP=/captcha|robot|verifica di sicurezza|unusual activity/i,FUORI=/accesso non consentito|<form[^>]*login|name="password"/i;
if(location.origin!==Q8){alert(location.origin===SITO?"Il preferito funziona. Ora entra nel portale delle carte Q8 e premilo l\\u00ec.":"Apri prima il portale delle carte Q8, entra come sempre e poi premi di nuovo il preferito.");return;}
const w=window.open(SITO+${JSON.stringify(PAGINA_GIRO_Q8 + (modo === "app" ? "?app=1" : ""))},"fleetdsp_q8","width=600,height=760");
if(!w){alert("Il browser ha bloccato la finestra di FleetDSP: consenti i popup per questo sito e premi di nuovo il preferito.");return;}
const pausa=ms=>new Promise(r=>setTimeout(r,ms));let fermo=false;
const cercaCarte=()=>new Promise(ok=>{
 const f=document.createElement("iframe");f.style.cssText="position:fixed;left:-5000px;top:0;width:1200px;height:800px;border:0";let n=0;
 const t=setInterval(()=>{n++;let e=[];try{e=f.contentWindow.performance.getEntriesByType("resource").filter(x=>x.name.includes(CARTE+"/datatables")&&x.responseEnd>0);}catch(z){}
  if(e.length||n>60){clearInterval(t);f.remove();ok(e.length?{status:200,body:{cercate:true}}:{status:200,errore:"la pagina delle carte non si \u00e8 aperta"});}},500);
 f.src=CARTE;document.body.appendChild(f);});
async function leggi(p,par,fmt){
 if(fmt==="pagina")return cercaCarte();
 if(!OK.some(x=>p.startsWith(x)))return{status:0,errore:"lettura non permessa: "+p};
 const u=new URL(p,location.origin);for(const[k,v]of Object.entries(par||{}))u.searchParams.set(k,v);
 for(let t=1;t<=3;t++){
  let r;try{r=await fetch(u,{credentials:"include",headers:fmt==="file"?{accept:"*/*"}:{accept:"application/json, text/javascript, */*","x-requested-with":"XMLHttpRequest"}});}catch(e){await pausa(3000*t);continue;}
  const ct=r.headers.get("content-type")||"";
  if(r.status===401||r.status===403||r.redirected&&new URL(r.url).origin!==location.origin)return{status:r.status,blocco:"login"};
  if(r.status===429||r.status>=500){await pausa(4000*t*t);continue;}
  if(fmt==="file"&&r.ok){const b=await r.arrayBuffer(),h=new Uint8Array(b.slice(0,2));
   if(h[0]===0x50&&h[1]===0x4b)return b.byteLength>3e7?{status:200,errore:"file troppo grande"}:{status:200,file:b};
   const y=new TextDecoder().decode(b.slice(0,5000));if(CAP.test(y))return{status:200,blocco:"captcha"};
   if(FUORI.test(y))return{status:200,blocco:"login"};
   return b.byteLength>3e7?{status:200,errore:"file troppo grande"}:{status:200,altro:b,contenuto:ct,errore:"il portale non ha dato un file Excel"};}
  const x=await r.text();
  if(CAP.test(x.slice(0,5000))&&!ct.includes("json"))return{status:r.status,blocco:"captcha"};
  if(!r.ok)return{status:r.status,errore:"il portale ha risposto "+r.status};
  try{return{status:200,body:JSON.parse(x)};}catch(e){return ct.includes("html")||FUORI.test(x.slice(0,5000))?{status:200,blocco:"login"}:{status:200,errore:"risposta non attesa dal portale"};}
 }
 return{status:0,errore:"il portale non risponde"};
}
window.addEventListener("message",async ev=>{
 if(ev.origin!==SITO||ev.source!==w)return;const m=ev.data||{};
 if(m.tipo==="ciao"){w.postMessage({tipo:"ciao",versione:V},SITO);return;}
 if(m.tipo==="fine"){fermo=true;return;}
 if(m.tipo!=="chiama"||fermo)return;
 await pausa(1200);
 const r=await leggi(String(m.percorso),m.parametri,m.formato);if(r.blocco)fermo=true;
 w.postMessage(Object.assign({tipo:"risposta",id:m.id},r),SITO,r.file?[r.file]:r.altro?[r.altro]:[]);
});
})()`;
  return "javascript:" + encodeURIComponent(sorgente.replace(/\n/g, ""));
}
