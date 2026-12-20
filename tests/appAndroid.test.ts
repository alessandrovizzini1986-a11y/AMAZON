import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * L'app Android «FleetDSP Giro» (android/giro): le regole di sicurezza che non devono cambiare per sbaglio.
 * Il codice del giro sta dentro l'app; l'app non dà alle pagine nessun accesso al telefono e non chiede permessi oltre a Internet.
 */
const java = readFileSync("android/giro/src/it/fleetdsp/giro/MainActivity.java", "utf8");
const manifest = readFileSync("android/giro/AndroidManifest.xml", "utf8");
const genera = readFileSync("scripts/android-genera.mts", "utf8");

describe("app Android del giro", () => {
  it("chiede solo il permesso Internet, non si fa copiare nei backup e non parla in chiaro", () => {
    expect(manifest.match(/uses-permission/g)).toHaveLength(1);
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
    // l'unico evaluateJavascript è quello del file assets/giro.js, letto all'avvio
    expect(java.match(/evaluateJavascript\(/g)).toHaveLength(1);
    expect(java).toContain("amazon.evaluateJavascript(codice, null)");
    expect(java).toContain('codice = leggi("giro.js")');
    expect(java).not.toMatch(/HttpURLConnection|openConnection|loadUrl\("javascript:/);
    expect(genera).toContain('codiceSegnalibro(sito.origin, "app")');
  });
  it("è guidata: pulsante spento fuori dal portale, conferma a giro in corso, e non si chiude se cade il motore delle pagine", () => {
    expect(java).toContain("boolean puo = dentro && sito == null;");
    expect(java).toContain("if (statoSito != SITO_GIRO) { chiudiSito(); return; }");
    expect(java.match(/onRenderProcessGone/g)!.length).toBeGreaterThanOrEqual(3);
    // l'esito lo dice il sito con l'ancora dell'indirizzo, e nell'app resta
    expect(java).toContain('"fine".equals(ancora)');
    expect(readFileSync("src/app/giro-portale/GiroClient.tsx", "utf8")).toContain('window.history.replaceState(null, "", `#${come}`)');
  });
  it("la finestra del sito resta sul sito, e il giro parte solo sulla pagina del portale", () => {
    expect(java).toContain("Costanti.HOST_SITO.equals(u.getHost())");
    expect(java).toContain("Costanti.HOST_PORTALE.equals(u.getHost())");
    expect(java).toContain("if (sito != null || !dentroAmazon()) { aggiornaGuida(); return; }");
    expect(java).toContain("vai.setEnabled(puo)");
  });
});
