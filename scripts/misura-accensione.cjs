/**
 * Misura gli errori di accensione delle pagine («Minified React error #418») sul telefono (Playwright).
 * Uso: node scripts/misura-accensione.cjs <base-url> <email> <password> [caricamenti per pagina, 60] [pagina…]
 *      LENTO=4 davanti al comando rallenta il processore di 4 volte (telefono lento): è lì che l'errore si vede di più.
 *
 * Apre ogni pagina da tre telefoni simulati insieme (aprendone una alla volta l'errore non si vede quasi mai) e conta i
 * `pageerror`. Per ogni pagina dice anche quante tabelle lunghe ha trovato, quante sono state accorciate e hanno il
 * pulsante «Mostra tutte» (devono essere tutte), e se la pagina scorre di lato. Esce con codice 1 se qualcosa non va.
 * Va usato su un sito in versione di produzione (`next build` e `next start`), mai sui dati veri: i caricamenti sono
 * centinaia. Da rifare a ogni cambio di versione di Next o di React (vedi src/components/accesa.ts).
 */
const { chromium, devices } = require("playwright-core");
const fs = require("fs");
const PAGINE = ["/vehicles/riconsegne", "/caricamenti", "/costi/consuntivo", "/fatture-amazon/forecast", "/controlli", "/panoramica", "/presenze/configurazione", "/users"];
const exe = ["/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", "/opt/pw-browsers/chromium"].find((p) => fs.existsSync(p));
const CONTESTI = 3;
/** Le tabelle che il sito deve accorciare: stessa regola di domain/tabelleCorte (oltre 20 righe, un corpo solo, non dentro un'altra tabella). */
const lunghe = () => [...document.querySelectorAll("main table")].filter((t) => !t.hasAttribute("data-tabella-intera") && !t.parentElement.closest("table") && t.tBodies.length === 1 && t.tBodies[0].rows.length > 20);

(async () => {
  const [base, email, pw, quantiScritto, ...scelte] = process.argv.slice(2);
  if (!base || !email || !pw) { console.error("Uso: node scripts/misura-accensione.cjs <base-url> <email> <password> [caricamenti] [pagina…]"); process.exit(2); }
  const quanti = Number(quantiScritto) || 60, lento = Number(process.env.LENTO) || 0;
  const b = await chromium.launch(exe ? { executablePath: exe } : {});
  // un accesso solo, poi gli stessi cookie per tutti i telefoni
  const primo = await b.newContext({ ...devices["iPhone 13"] });
  const risposta = await primo.request.post(base + "/login/accedi", { data: { email, password: pw }, headers: { origin: base } });
  if (!risposta.ok()) { console.error("Accesso non riuscito:", risposta.status()); process.exit(2); }
  const cookie = await primo.storageState();
  await primo.close();
  let male = 0;
  for (const pagina of scelte.length ? scelte : PAGINE) {
    const errori = [], m = { caricamenti: 0, lunghe: 0, accorciate: 0, diLato: 0, nonAperte: 0 };
    const telefono = async (volte) => {
      const ctx = await b.newContext({ ...devices["iPhone 13"], storageState: cookie });
      for (let i = 0; i < volte; i++) {
        const p = await ctx.newPage();
        if (lento) await (await ctx.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: lento });
        p.on("pageerror", (e) => errori.push(String(e.message).slice(0, 60)));
        const r = await p.goto(base + pagina, { waitUntil: "load", timeout: 90000 });
        if (!r || r.status() !== 200 || !new URL(p.url()).pathname.startsWith(pagina.split("?")[0])) m.nonAperte++;
        // si aspetta che le tabelle lunghe siano accorciate (al massimo 8 secondi), poi ancora un attimo per gli errori in coda
        await p.waitForFunction(`(() => { const t = (${lunghe})(); return t.length > 0 && t.every((x) => x.hasAttribute("data-corta") && x.querySelector(":scope > caption[data-corta-comando] button")); })()`, null, { timeout: 8000 }).catch(() => {});
        await p.waitForTimeout(400);
        const v = await p.evaluate(`(() => { const t = (${lunghe})(); return { lunghe: t.length, accorciate: t.filter((x) => x.hasAttribute("data-corta") && x.querySelector(":scope > caption[data-corta-comando] button")).length, diLato: document.documentElement.scrollWidth > window.innerWidth + 1 }; })()`);
        m.caricamenti++; m.lunghe += v.lunghe; m.accorciate += v.accorciate; if (v.diLato) m.diLato++;
        await p.close();
      }
      await ctx.close();
    };
    await Promise.all(Array.from({ length: CONTESTI }, () => telefono(Math.ceil(quanti / CONTESTI))));
    const ok = errori.length === 0 && m.accorciate === m.lunghe && m.diLato === 0 && m.nonAperte === 0;
    if (!ok) male++;
    console.log(`${ok ? "ok " : "NO "} ${pagina}: ${errori.length} errori su ${m.caricamenti} caricamenti · tabelle lunghe ${m.lunghe}, accorciate ${m.accorciate}${m.lunghe === 0 ? " (nessuna tabella lunga: la pagina non misura niente)" : ""}${m.diLato ? ` · scorre di lato in ${m.diLato}` : ""}${m.nonAperte ? ` · non aperta in ${m.nonAperte}` : ""}${errori.length ? ` · ${[...new Set(errori)].join(" | ")}` : ""}`);
  }
  await b.close();
  process.exit(male ? 1 : 0);
})();
