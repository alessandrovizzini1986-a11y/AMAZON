/**
 * Il lettore di Bettermile: chiede i dati alle API del portale, una richiesta per giro, senza cambiare pagina (titolare 30/12/2026:
 * «deve scaricare tramite api»). Scritto e provato sul portale vero dalla chat in Chrome (prompt in docs/gls/PROMPT_script_bettermile.md).
 * È testo, non codice del sito: finisce dentro il preferito e dentro l'app Android, e gira solo nella pagina di Bettermile.
 *
 * Regole da non toccare: solo GET e solo quei tre indirizzi; il token si rilegge dal cookie a ogni richiesta e va solo
 * nell'intestazione, mai fuori di qui; il token di rinnovo non si guarda; due richieste insieme, 320 ms tra una e l'altra; ci si
 * ferma con 401, 403, 429 o tre errori di fila; esce solo quello che è scritto in FORMA. Niente commenti con due barre: nel
 * preferito gli a capo spariscono.
 */
export const LETTORE_BM = String.raw`var PAGINA = "https://backoffice.bettermile.com";
var API = "https://bobby.gls-ecl.com/api/";
var FORNITORE = 1310;
var INSIEME = 2;               /* richieste contemporanee */
var PAUSA_MS = 320;            /* tra una partenza e l'altra (minimo chiesto: 300) */
var ATTESA_MS = 30000;         /* oltre: nessuna risposta */
var RIPROVA_MS = 5000;         /* prima dell'unico nuovo tentativo */
var ERRORI_DI_FILA = 3;        /* poi ci si ferma */

/* ---------- Controlli sui valori: un testo libero non passa mai ---------- */
var RE_GIORNO = /^\d{4}-\d{2}-\d{2}$/;
var RE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function numero(v) { return typeof v === "number" && isFinite(v) ? v : null; }
function sigla(v) { return typeof v === "string" && /^[A-Z][A-Z0-9_]{0,39}$/.test(v) ? v : null; }
function codice(v) { return typeof v === "string" && /^[A-Za-z0-9-]{1,40}$/.test(v) && /\d/.test(v) ? v : null; }
function cap(v) { return typeof v === "string" && /^\d{4,5}$/.test(v) ? v : null; }
function giornoVal(v) { return typeof v === "string" && RE_GIORNO.test(v.slice(0, 10)) ? v.slice(0, 10) : null; }
function istante(v) { return typeof v === "string" && /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})?$/.test(v) ? v : null; }

/* ---------- Elenco chiuso di quello che passa ----------
   { campo: controllo }  = valore;  { campo: {...} } = contenitore;  [ {...} ] = elenco.
   Un campo che non e' scritto qui non esce. */
var CONTEGGI = { done: numero, successful: numero, total: numero };
var INDIRIZZO = { postalCode: cap, coordinates: [{ type: sigla, lat: numero, lon: numero }] };
var FERMATA = {
  id: codice, type: sigla, status: sigla, jobIds: [codice],
  address: INDIRIZZO, stopTimeInSeconds: numero, closedAtTimestamp: istante
};
var FORMA = {
  /* Elenco dei giri in diretta. La posizione del furgone e l'autista non passano. */
  oggi: [{
    tourId: codice,
    tourStatisticEventApi: {
      tourNumber: codice,
      waypointStatisticApi: CONTEGGI, parcelStatisticApi: CONTEGGI,
      pickupStatisticApi: CONTEGGI, collectionStatisticApi: CONTEGGI
    }
  }],
  /* Elenco dei giri di un giorno. */
  giorno: [{ tourNumber: codice, tourId: codice }],
  /* Un giro con le sue fermate. */
  giro: {
    tourName: codice,
    jobStatistics: [{ type: sigla, done: numero, successful: numero, total: numero }],
    closedWaypoints: [FERMATA],
    openWaypoints: [FERMATA],
    jobs: [{
      internalId: codice, externalId: codice, type: sigla, businessType: sigla,
      address: INDIRIZZO, outcome: sigla, status: sigla, latestStatusChangeTimestamp: istante
    }]
  }
};

function filtra(v, forma) {
  if (typeof forma === "function") { return forma(v); }
  if (Array.isArray(forma)) {
    if (!Array.isArray(v)) { return []; }
    return v.map(function (x) { return filtra(x, forma[0]); });
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) { return null; }
  var esce = {};
  Object.keys(forma).forEach(function (k) {
    if (Object.prototype.hasOwnProperty.call(v, k)) { esce[k] = filtra(v[k], forma[k]); }
  });
  return esce;
}

/* ---------- Accesso ----------
   La pagina tiene l'accesso nei cookie, con nomi che finiscono per ".idToken".
   Restituisce null se manca o se e' scaduto (o scade entro 10 secondi). */
function leggiAccesso() {
  var migliore = null, fine = 0;
  document.cookie.split("; ").forEach(function (c) {
    var i = c.indexOf("="), nome = c.slice(0, i), valore = c.slice(i + 1);
    if (nome.indexOf("CognitoIdentityServiceProvider") < 0 || !/\.idToken$/.test(nome)) { return; }
    try {
      var parte = valore.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      var scade = JSON.parse(atob(parte)).exp;
      if (scade > fine) { fine = scade; migliore = valore; }
    } catch (e) { /* cookie non leggibile: come se non ci fosse */ }
  });
  return fine * 1000 > Date.now() + 10000 ? migliore : null;
}

function aspetta(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

/* ================= 1. IL LETTORE ================= */
function creaLettoreBettermile() {
  var fermo = null;            /* null = si lavora; altrimenti la risposta da dare a tutti */
  var inCorso = [];            /* AbortController delle richieste partite */
  var attive = 0, coda = [], prossima = 0, erroriDiFila = 0, richieste = 0;

  function blocca(risposta) {
    if (!fermo) {
      fermo = risposta;
      inCorso.slice().forEach(function (c) { c.abort(); });
      coda.splice(0).forEach(function (via) { via(); });
    }
    return fermo;
  }

  /* Turno: mai piu' di INSIEME richieste, mai due partenze a meno di PAUSA_MS. */
  function turno() {
    return new Promise(function (ok) {
      if (attive < INSIEME) { attive += 1; ok(); }
      else { coda.push(function () { attive += 1; ok(); }); }
    }).then(distanza);
  }
  function distanza() {
    var ora = Date.now(), parte = Math.max(ora, prossima);
    prossima = parte + PAUSA_MS;
    return aspetta(parte - ora);
  }
  function lascia() {
    attive -= 1;
    if (coda.length && attive < INSIEME) { coda.shift()(); }
  }

  /* Una richiesta sola. { status, testo } oppure { status: 0 } se non risponde. */
  function chiedi(indirizzo) {
    var accesso = leggiAccesso();
    if (!accesso) { blocca({ status: 401, blocco: "login" }); return Promise.resolve(null); }
    var c = new AbortController();
    var orologio = setTimeout(function () { c.abort(); }, ATTESA_MS);
    inCorso.push(c);
    richieste += 1;
    return fetch(indirizzo, {
      method: "GET", credentials: "omit", cache: "no-store", redirect: "error", signal: c.signal,
      headers: { Accept: "application/json", Authorization: "Bearer " + accesso }
    }).then(function (r) {
      return r.text().then(function (t) { return { status: r.status, testo: t }; });
    }).catch(function () { return { status: 0, testo: "" }; }).then(function (r) {
      clearTimeout(orologio);
      inCorso.splice(inCorso.indexOf(c), 1);
      return r;
    });
  }

  function errore(status, testo) {
    erroriDiFila += 1;
    if (erroriDiFila >= ERRORI_DI_FILA) {
      blocca({ status: status, errore: "Mi sono fermato: " + ERRORI_DI_FILA + " errori di fila.", fermo: true });
    }
    return { status: status, errore: testo };
  }

  function leggi(percorso, forma, sistema) {
    var indirizzo = API + percorso;
    if (fermo) { return Promise.resolve(fermo); }
    if (location.origin !== PAGINA) {
      return Promise.resolve({ status: 0, errore: "Non sono nella pagina di Bettermile." });
    }
    return turno().then(function () {
      if (fermo) { return null; }
      return chiedi(indirizzo).then(function (r) {
        var daRifare = r && (r.status === 0 || r.status >= 500) && !fermo;
        if (!daRifare) { return r; }
        return aspetta(RIPROVA_MS).then(distanza).then(function () { return fermo ? null : chiedi(indirizzo); });
      });
    }).then(function (r) {
      if (fermo || !r) { return fermo; }
      if (r.status === 401) { return blocca({ status: 401, blocco: "login" }); }
      if (r.status === 403) { return blocca({ status: 403, errore: "Bettermile ha rifiutato la lettura.", fermo: true }); }
      if (r.status === 429) { return blocca({ status: 429, errore: "Bettermile dice che le richieste sono troppe.", fermo: true }); }
      if (r.status === 0) { return errore(0, "Bettermile non ha risposto."); }
      if (r.status !== 200) { return errore(r.status, "Bettermile ha risposto con un errore."); }
      var dati;
      try { dati = JSON.parse(r.testo); } catch (e) {
        /* Una pagina al posto dei dati: accesso o captcha. */
        if (/^\s*</.test(r.testo)) { return blocca({ status: 200, blocco: "login" }); }
        return errore(200, "La risposta non si legge.");
      }
      if (Array.isArray(forma) !== Array.isArray(dati) || !dati || typeof dati !== "object") {
        return errore(200, "La risposta ha una forma diversa da quella attesa.");
      }
      var corpo = sistema(filtra(dati, forma), dati);
      if (corpo === null) { return errore(200, "Il giorno della risposta non e' quello chiesto."); }
      erroriDiFila = 0;
      return { status: 200, body: corpo };
    }).then(function (esito) { lascia(); return esito; }, function () {
      lascia(); return errore(0, "Errore nella lettura.");
    });
  }

  function giornoSbagliato(g) {
    return typeof g === "string" && RE_GIORNO.test(g) ? null
      : Promise.resolve({ status: 0, errore: "Il giorno va scritto AAAA-MM-GG." });
  }

  return {
    /* Giri in diretta. Bettermile dice i conteggi, non le fermate. */
    oggi: function (giorno) {
      return giornoSbagliato(giorno) || leggi(
        "tours?date=" + giorno + "&subcontractorId=" + FORNITORE, FORMA.oggi,
        function (corpo) { return corpo; });
    },
    /* Elenco dei giri di un giorno: numero e id. "date" e' il giorno scritto nella risposta. */
    giorno: function (giorno) {
      return giornoSbagliato(giorno) || leggi(
        "activities?date=" + giorno + "&subcontractorId=" + FORNITORE, FORMA.giorno,
        function (corpo, dati) {
          var giusto = true;
          corpo.forEach(function (g, i) {
            if (!g) { return; }
            g.date = giornoVal(dati[i].deliveryDate);
            if (g.date && g.date !== giorno) { giusto = false; }
          });
          return giusto ? corpo : null;
        });
    },
    /* Un giro con le fermate. "tourId" lo aggiungo io: nella risposta non c'e'. */
    giro: function (tourId) {
      if (typeof tourId !== "string" || !RE_ID.test(tourId)) {
        return Promise.resolve({ status: 0, errore: "Questo non e' l'id di un giro." });
      }
      return leggi("tours/" + tourId, FORMA.giro, function (corpo) { corpo.tourId = tourId; return corpo; });
    },
    ferma: function () { blocca({ status: 0, errore: "Fermato.", fermo: true }); },
    /* In piu': quante richieste sono partite e se il lettore e' fermo. */
    stato: function () { return { richieste: richieste, fermo: !!fermo, motivo: fermo }; }
  };
}`;
