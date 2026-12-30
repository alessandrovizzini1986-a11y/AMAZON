import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ancoraApp, appDaAggiornare, statoDaRegistro, versioneAppDaSaluto } from "@/domain/appAndroid";
import { codiceSegnalibroQ8 } from "@/domain/q8/giro";
import { codiceSegnalibro } from "@/lib/portale-sync/giro";

/**
 * L'app Android «FleetDSP Giro» (android/giro): le regole di sicurezza che non devono cambiare per sbaglio.
 * Il codice del giro sta dentro l'app; l'app non dà alle pagine nessun accesso al telefono e non chiede permessi oltre a Internet.
 */
const java = readFileSync("android/giro/src/it/fleetdsp/giro/MainActivity.java", "utf8");
const manifest = readFileSync("android/giro/AndroidManifest.xml", "utf8");
const genera = readFileSync("scripts/android-genera.mts", "utf8");

describe("app Android del giro", () => {
  it("chiede solo il permesso Internet, non si fa copiare nei backup e non parla in chiaro", () => {
    // le altre due righe tolgono un permesso che aggiungerebbe una libreria
    expect(manifest.match(/<uses-permission [^>]*>/g)!.filter((r) => !r.includes('tools:node="remove"'))).toEqual(['<uses-permission android:name="android.permission.INTERNET" />']);
    expect(manifest).not.toMatch(/SMS/);
    expect(manifest).toContain("android.permission.INTERNET");
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).toContain('android:usesCleartextTraffic="false"');
  });
  it("non dà alle pagine un ponte verso il telefono, né i file, né la posizione", () => {
    expect(java).not.toContain("addJavascriptInterface");
    expect(java).toContain("setAllowFileAccess(false)");
    expect(java).toContain("setAllowContentAccess(false)");
    expect(java).toContain("setGeolocationEnabled(false)");
    expect(java).not.toMatch(/onReceivedSslError|setWebContentsDebuggingEnabled|getCookie\(/);
  });
  it("esegue solo il codice che porta dentro di sé, mai codice scaricato", () => {
    // i tre giri vengono dai file dell'app, letti all'avvio; il quarto scrive il codice dell'SMS nella sua casella
    expect(java.match(/evaluateJavascript\(/g)).toHaveLength(4);
    expect(java).toContain("if (faseBm) bm.evaluateJavascript(codiceBm, null); else if (faseQ8) q8.evaluateJavascript(codiceQ8, null); else amazon.evaluateJavascript(codice, null);");
    expect(java).toContain('codiceQ8 = leggi("giroQ8.js")');
    expect(genera).toContain('codiceSegnalibroQ8(sito.origin, "app")');
    expect(java).toContain('codiceBm = leggi("giroBm.js")');
    expect(genera).toContain('codiceSegnalibroBm(sito.origin, "app")');
    expect(java).toContain('codice = leggi("giro.js")');
    expect(java).not.toMatch(/HttpURLConnection|openConnection|loadUrl\("javascript:/);
    expect(genera).toContain('codiceSegnalibro(sito.origin, "app", versioneApp)');
  });
  it("è guidata: pulsante spento fuori dal portale, conferma a giro in corso, e non si chiude se cade il motore delle pagine", () => {
    // il giro lo fa partire solo l'app, e solo dentro il portale; a giro aperto non si sceglie altro
    expect(java).toContain("p != portale() || !dentro()) return;");
    expect(java).toContain("vai.setEnabled(sito == null);");
    expect(java).toContain("if (statoSito != SITO_GIRO) { chiudiDaPersona(); return; }");
    expect(java.match(/onRenderProcessGone/g)!.length).toBeGreaterThanOrEqual(3);
    // l'esito lo dice il sito con l'ancora dell'indirizzo, e nell'app resta
    expect(java).toContain('"fine".equals(ancora)');
    expect(readFileSync("src/app/giro-portale/GiroClient.tsx", "utf8")).toContain('window.history.replaceState(null, "", `#${come}`)');
  });
  it("non cambia il nome del browser, dice la sua versione nel saluto e conosce «niente di nuovo»", () => {
    expect(java).not.toContain("setUserAgentString");
    expect(genera).toContain('codiceSegnalibro(sito.origin, "app", versioneApp)');
    expect(readFileSync("android/giro/build.sh", "utf8")).toContain('scripts/android-genera.mts "$ORIGINE" "$B" "$VERSIONE"');
    const codice = (v: number) => decodeURIComponent(codiceSegnalibro("https://fleet.example.it", "app", v));
    expect(codice(2)).toContain('telefono:TEL,app:2}');
    // la versione 1 e il preferito normale non la dicono
    expect(codice(1)).not.toContain(",app:");
    expect(decodeURIComponent(codiceSegnalibro("https://fleet.example.it", "giro", 2))).not.toContain(",app:");
    expect(java).toContain('"niente".equals(ancora)');
    expect(java).toContain("Niente di nuovo dall'ultimo giro");
  });
  it("la finestra del sito resta sul sito, e il giro parte solo sulla pagina del portale", () => {
    expect(java).toContain("Costanti.HOST_SITO.equals(u.getHost())");
    expect(java).toContain("Costanti.HOST_PORTALE.equals(u.getHost())");
    expect(java).toContain("if (sito != null || !dentro()) { aggiornaGuida(); return; }");
  });
});

describe("app Android e Q8", () => {
  it("il codice dell'SMS: solo con il consenso, solo su www.q8.it, solo sei cifre, e non finisce da nessun'altra parte", () => {
    expect(java).toContain("startSmsUserConsent(null)");
    expect(java).toContain("if (!suHost(q8.getUrl(), Uri.parse(Costanti.ACCESSO_Q8).getHost()))");
    expect(java).toContain('cifre.matches("[0-9]{6}")');
    expect(java).toContain("getElementById('otp-code');if(!e||!e.offsetParent)return 'no'");
    expect(java).not.toMatch(/\.submit\(|\.click\(|Log\.|SharedPreferences/);
    // sul telefono resta scritta solo l'ora dell'ultimo giro finito di ogni portale
    expect(java.match(/putString\([^;]*;/g)).toEqual(['putString("fatto" + p, adesso()).apply();']);
    expect(java).toContain('"com.google.android.gms".equals(chi.getPackageName())');
  });
  it("i giri li sceglie la persona, ogni volta; uno già fatto oggi si può rifare (titolare 30/12/2026)", () => {
    expect(java).toContain("final boolean[] si = { true, true, true };");
    expect(java).toContain("esito[ORDINE[i]] = si[i] ? DA_FARE : ESCLUSO;");
    // l'ora dell'ultima volta si mostra e basta: si legge in un posto solo, l'elenco
    expect(java.match(/getString\(/g)).toHaveLength(1);
  });
  it("prima gli accessi (Q8 per ultimo), poi Q8, Amazon, Bettermile; se uno si ferma gli altri partono", () => {
    expect(java).toContain("ORDINE = { PORTALE_Q8, AMAZON, BETTERMILE };");
    expect(java).toContain("if (esito[AMAZON] == DA_FARE && !accesso[AMAZON]) return AMAZON;\n        if (esito[BETTERMILE] == DA_FARE && !accesso[BETTERMILE]) return BETTERMILE;\n        for (int p : ORDINE) if (esito[p] == DA_FARE) return p;");
    expect(java).toContain("if (poi >= 0) vaiAvanti(fine ? 4000 : 10000);");
    expect(java).toContain("if (stato >= 500) { nonRisponde(); return; }");
  });
  it("il giro di Q8 parte solo dentro il portale, e la finestra sa di essere nell'app", () => {
    expect(java).toContain("if (stato != 401 && stato != 403) return;");
    expect(decodeURIComponent(codiceSegnalibroQ8("https://fleet.example.it", "app"))).toContain('"/giro-q8?app=1"');
    expect(decodeURIComponent(codiceSegnalibroQ8("https://fleet.example.it"))).not.toContain("app=1");
    expect(readFileSync("src/middleware.ts", "utf8")).toContain('"/login?dopo=giro-q8-app"');
  });
});

describe("app Android e Bettermile", () => {
  it("ogni portale si può saltare anche dopo la scelta", () => {
    expect(java).toContain("esito[portale()] = ESCLUSO;\n                vaiAlProssimo();");
    expect(java).toContain('salta.setText("Salta " + nomePortale(p));');
  });
  it("capisce di essere dentro da chi va la richiesta, mai dal token né dalla risposta", () => {
    expect(java).toContain("return null; // la richiesta va avanti da sola");
    expect(java).not.toMatch(/getRequestHeaders|Authorization/);
    expect(readFileSync("src/middleware.ts", "utf8")).toContain('"/login?dopo=giro-gls-app"');
  });
});

describe("app Android: memoria (chiusa da sola il 30/12/2026)", () => {
  it("un portale aperto per volta, e alla riapertura dice perché si era chiusa", () => {
    expect(java).toContain("        tieniSolo(portale);\n");
    for (const w of ["amazon", "q8", "bm"]) expect(java).toContain(`corpo.removeView(${w}); ${w}.destroy(); ${w} = null;`);
    expect(java).toContain("getHistoricalProcessExitReasons(null, 0, 10)");
  });
});

describe("app Android: il diario da mandare quando qualcosa si pianta (titolare 30/12/2026)", () => {
  const diario = readFileSync("android/giro/src/it/fleetdsp/giro/Diario.java", "utf8");
  it("non legge pagine, cookie o codici, e degli indirizzi scrive solo sito e percorso", () => {
    expect(diario).not.toMatch(/getCookie|evaluateJavascript|getQuery|EXTRA_SMS_MESSAGE|HttpURLConnection|openConnection/);
    expect(java.match(/Diario\.scrivi\([^;]*getUrl\(\)/g)).toBeNull();
    for (const r of java.match(/Diario\.scrivi\([^;]*indirizzo[^;]*;/g)!) expect(r).toContain("Diario.dove(indirizzo)");
    expect(java).not.toMatch(/Diario\.scrivi\([^;]*(cifre|dati\.get|consenso)/);
  });
  it("il testo degli errori si scrive solo per la finestra del sito, mai per i portali", () => {
    expect(java).toContain('if (delSito && (errore || s.startsWith("[giro]")))');
    expect(java).toContain('console(m, nomePortale(portale()), false)');
  });
  it("il pulsante c'è anche a giro in corso, e il file parte solo se lo manda la persona", () => {
    expect(java).toContain('bottone("Problema?")'); expect(java).toContain("Intent.createChooser(i,"); expect(java).not.toContain("problema.setEnabled");
  });
});

describe("app Android e sito: versioni", () => {
  it("la versione 1 non dice la versione; dalla 2 sta nel saluto", () => {
    expect(versioneAppDaSaluto(undefined)).toBe(1);
    expect(versioneAppDaSaluto(2)).toBe(2);
    expect(versioneAppDaSaluto("17")).toBe(17);
    expect(versioneAppDaSaluto("x")).toBe(1);
    expect(versioneAppDaSaluto(-3)).toBe(1);
  });
  it("«niente» si manda solo a un'app che lo capisce: alla 1 arriva «fine», mai un'ancora che non conosce", () => {
    expect(ancoraApp(true, true, 2)).toBe("niente");
    expect(ancoraApp(true, true, 1)).toBe("fine");
    expect(ancoraApp(true, false, 2)).toBe("fine");
    expect(ancoraApp(false, true, 2)).toBe("fermato");
  });
  it("l'app è da aggiornare solo se nel sito ce n'è una più nuova", () => {
    expect(appDaAggiornare(1, 2)).toBe(true);
    expect(appDaAggiornare(2, 2)).toBe(false);
    expect(appDaAggiornare(1, null)).toBe(false);
  });
  it("con un'app nuova nel sito i passi si riaprono, e si dice che è un aggiornamento", () => {
    const g = (action: string, giorno: number, versione: number) => ({ action: `app.android.${action}`, createdAt: new Date(Date.UTC(2026, 11, giorno, 10)), versione });
    const prima = [g("giro", 20, 1), g("aperta", 20, 1), g("scaricata", 20, 1)];
    // versione 1 nel sito: tutto fatto, nessun aggiornamento
    const s1 = statoDaRegistro(prima, 1);
    expect([!!s1.scaricata, !!s1.aperta, !!s1.giro, s1.aggiornamento]).toEqual([true, true, true, false]);
    // arriva la 2: i passi tornano da fare, ed è un aggiornamento
    const s2 = statoDaRegistro(prima, 2);
    expect([!!s2.scaricata, !!s2.aperta, !!s2.giro, s2.aggiornamento]).toEqual([false, false, false, true]);
    // scaricata e aperta la 2: l'avviso sparisce
    const s3 = statoDaRegistro([g("aperta", 21, 2), g("scaricata", 21, 2), ...prima], 2);
    expect([!!s3.scaricata, !!s3.aperta, !!s3.giro, s3.aggiornamento]).toEqual([true, true, false, false]);
    // l'app nuova si è collegata senza passare dallo scaricamento del sito: la persona ce l'ha, niente avviso
    expect(statoDaRegistro([g("aperta", 21, 2), ...prima], 2).aggiornamento).toBe(false);
    // chi installa per la prima volta la 2 non vede «aggiornamento»
    expect(statoDaRegistro([], 2).aggiornamento).toBe(false);
  });
});
