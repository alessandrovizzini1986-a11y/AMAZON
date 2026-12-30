/**
 * Prepara i due file che l'app Android «FleetDSP Giro» porta dentro di sé (vedi android/giro/LEGGIMI.md):
 *  - assets/giro.js, assets/giroQ8.js e assets/giroBm.js: il codice dei tre giri, lo stesso dei preferiti, nella versione per l'app;
 *  - gen/…/Costanti.java: il sito e il portale con cui l'app può parlare.
 * Uso: npx tsx scripts/android-genera.mts <origine del sito, es. https://…> <cartella di build> <versione dell'app, numero intero>
 * La versione finisce nel saluto che il codice manda al sito: così il sito sa cosa quell'app capisce (per esempio «niente di nuovo»).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { codiceSegnalibroBm, DATI_BM, PAGINE_BM, PORTALE_BM } from "../src/domain/gls/bettermile";
import { codiceSegnalibroQ8, PORTALE_Q8, VERSIONE_PREFERITO_Q8 } from "../src/domain/q8/giro";
import { codiceSegnalibro, PORTALE, VERSIONE_SEGNALIBRO } from "../src/lib/portale-sync/giro";

const [origine, cartella, v] = process.argv.slice(2);
const versioneApp = Number(v);
if (!origine || !cartella || !Number.isInteger(versioneApp) || versioneApp < 1) { console.error("Uso: npx tsx scripts/android-genera.mts <origine del sito> <cartella di build> <versione dell'app>"); process.exit(1); }
const sito = new URL(origine);
if (sito.protocol !== "https:") { console.error("L'origine del sito deve essere https."); process.exit(1); }

const codice = decodeURIComponent(codiceSegnalibro(sito.origin, "app", versioneApp).slice("javascript:".length));
mkdirSync(join(cartella, "assets"), { recursive: true });
writeFileSync(join(cartella, "assets", "giro.js"), codice);
writeFileSync(join(cartella, "assets", "giroQ8.js"), decodeURIComponent(codiceSegnalibroQ8(sito.origin, "app").slice("javascript:".length)));
writeFileSync(join(cartella, "assets", "giroBm.js"), decodeURIComponent(codiceSegnalibroBm(sito.origin, "app").slice("javascript:".length)));

const dir = join(cartella, "gen", "it", "fleetdsp", "giro");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "Costanti.java"), `package it.fleetdsp.giro;

/** Scritto da scripts/android-genera.mts: non modificare a mano. */
final class Costanti {
    static final String HOST_SITO = ${JSON.stringify(sito.host)};
    static final String HOST_PORTALE = ${JSON.stringify(new URL(PORTALE).host)};
    static final String PORTALE = ${JSON.stringify(`${PORTALE}/performance`)};
    static final String HOST_Q8 = ${JSON.stringify(new URL(PORTALE_Q8).host)};
    static final String Q8 = ${JSON.stringify(`${PORTALE_Q8}/private/dashboard`)};
    static final String ACCESSO_Q8 = "https://www.q8.it/";
    static final String BM = ${JSON.stringify(`${PORTALE_BM}/${PAGINE_BM}live-status/tours`)};
    static final String HOST_DATI_BM = ${JSON.stringify(new URL(DATI_BM).host)};
    static final int VERSIONE_CODICE = ${VERSIONE_SEGNALIBRO};
    private Costanti() {}
}
`);
console.log(`app versione ${versioneApp}, codice del giro versione ${VERSIONE_SEGNALIBRO}, di Q8 ${VERSIONE_PREFERITO_Q8}, ${codice.length} caratteri; sito ${sito.host}`);
